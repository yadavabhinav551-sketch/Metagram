package com.calculator.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class MetagramNotificationService : Service() {

    private val running = AtomicBoolean(false)
    private val retryLock = Object()
    private val disconnectExecutor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "MetagramSseDisconnect").apply { isDaemon = true }
    }
    @Volatile
    private var wakeReconnectRequested = false
    @Volatile
    private var workerThread: Thread? = null
    @Volatile
    private var activeConnection: HttpURLConnection? = null
    @Volatile
    private var lastActiveNetworkHandle: Long = 0L
    private var connectivityManager: ConnectivityManager? = null
    private var networkCallbackRegistered = false

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            val handle = network.networkHandle
            val switched = lastActiveNetworkHandle != 0L && lastActiveNetworkHandle != handle
            lastActiveNetworkHandle = handle
            Log.i(TAG, "Network available (handle=$handle, switched=$switched)")
            if (switched || activeConnection == null) {
                requestImmediateReconnect()
            } else {
                wakeRetrySleepOnly()
            }
        }

        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            val hasInternet = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            if (hasInternet) {
                val handle = network.networkHandle
                if (lastActiveNetworkHandle != handle) {
                    lastActiveNetworkHandle = handle
                    requestImmediateReconnect()
                } else {
                    wakeRetrySleepOnly()
                }
            }
        }

        override fun onLost(network: Network) {
            if (lastActiveNetworkHandle == network.networkHandle) {
                lastActiveNetworkHandle = 0L
                Log.i(TAG, "Active network lost; closing stalled SSE socket")
                disconnectActiveConnectionAsync()
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        promoteToForeground()
        registerNetworkCallback()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopGracefully()
            return START_NOT_STICKY
        }

        if (!shouldRun(applicationContext)) {
            stopGracefully()
            return START_NOT_STICKY
        }

        promoteToForeground()
        startStreamLoopIfNeeded()
        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        if (!shouldRun(applicationContext)) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            if (pm != null && !pm.isIgnoringBatteryOptimizations(packageName)) {
                Log.i(TAG, "Skipping FGS alarm restart on task removal (Android 12+ battery optimization active); relying on FCM wakeups")
                return
            }
        }
        try {
            val restartIntent = Intent(applicationContext, MetagramNotificationService::class.java).apply {
                action = ACTION_START
            }
            val pendingIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                PendingIntent.getForegroundService(
                    applicationContext,
                    RESTART_REQUEST_CODE,
                    restartIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            } else {
                PendingIntent.getService(
                    applicationContext,
                    RESTART_REQUEST_CODE,
                    restartIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            }
            val alarmManager = getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            alarmManager.set(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime() + 1_000L,
                pendingIntent
            )
            Log.i(TAG, "Scheduled notification service restart after task removal")
        } catch (t: Throwable) {
            Log.w(TAG, "Unable to schedule restart on task removal: ${t.message}")
        }
    }

    override fun onDestroy() {
        unregisterNetworkCallback()
        running.set(false)
        try {
            activeConnection?.disconnect()
        } catch (_: Throwable) {
        }
        activeConnection = null
        synchronized(retryLock) {
            retryLock.notifyAll()
        }
        workerThread?.interrupt()
        workerThread = null
        disconnectExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun registerNetworkCallback() {
        if (networkCallbackRegistered) return
        try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
            connectivityManager = cm
            lastActiveNetworkHandle = cm.activeNetwork?.networkHandle ?: 0L
            cm.registerDefaultNetworkCallback(networkCallback)
            networkCallbackRegistered = true
        } catch (t: Throwable) {
            Log.w(TAG, "Unable to register SSE network callback: ${t.message}")
        }
    }

    private fun unregisterNetworkCallback() {
        if (!networkCallbackRegistered) return
        try {
            connectivityManager?.unregisterNetworkCallback(networkCallback)
        } catch (_: Throwable) {
        } finally {
            networkCallbackRegistered = false
        }
    }

    private fun wakeRetrySleepOnly() {
        synchronized(retryLock) {
            wakeReconnectRequested = true
            retryLock.notifyAll()
        }
    }

    private fun disconnectActiveConnectionAsync() {
        val conn = activeConnection ?: return
        disconnectExecutor.execute {
            runCatching { conn.disconnect() }
        }
    }

    private fun requestImmediateReconnect() {
        if (!running.get()) return
        synchronized(retryLock) {
            wakeReconnectRequested = true
            retryLock.notifyAll()
        }
        disconnectActiveConnectionAsync()
    }

    private fun promoteToForeground() {
        val notification = MetagramNotificationHelper.buildBackgroundSyncNotification(applicationContext)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    MetagramNotificationHelper.NOTIFICATION_ID_FOREGROUND_SYNC,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                )
            } else {
                startForeground(MetagramNotificationHelper.NOTIFICATION_ID_FOREGROUND_SYNC, notification)
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Unable to enter foreground: ${t.message}")
        }
    }

    private fun stopGracefully() {
        running.set(false)
        try {
            activeConnection?.disconnect()
        } catch (_: Throwable) {
        }
        activeConnection = null
        synchronized(retryLock) {
            retryLock.notifyAll()
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    private fun startStreamLoopIfNeeded() {
        if (running.getAndSet(true)) return
        val thread = Thread({
            var retryDelayMs = INITIAL_RETRY_DELAY_MS
            while (running.get() && shouldRun(applicationContext)) {
                val jwt = MetagramPushTokenManager.getStoredAuthToken(applicationContext)
                if (jwt.isNullOrBlank()) {
                    break
                }

                val outcome = streamNotificationsOnce(jwt)
                if (!running.get() || !shouldRun(applicationContext)) {
                    break
                }
                when (outcome) {
                    StreamOutcome.STOP_NOTIFICATIONS_DISABLED,
                    StreamOutcome.STOP_UNAUTHORIZED,
                    StreamOutcome.STOP_NATIVE_FCM_ACTIVE -> break
                    StreamOutcome.CONNECTED_THEN_ENDED -> retryDelayMs = INITIAL_RETRY_DELAY_MS
                    StreamOutcome.FAILED -> retryDelayMs = (retryDelayMs * 2).coerceAtMost(MAX_RETRY_DELAY_MS)
                }

                val wasWokenForNetwork = synchronized(retryLock) {
                    if (wakeReconnectRequested) {
                        wakeReconnectRequested = false
                        true
                    } else {
                        try {
                            retryLock.wait(retryDelayMs)
                        } catch (_: InterruptedException) {
                            return@synchronized false
                        }
                        val woken = wakeReconnectRequested
                        wakeReconnectRequested = false
                        woken
                    }
                }
                if (wasWokenForNetwork) {
                    retryDelayMs = INITIAL_RETRY_DELAY_MS
                }
            }
            running.set(false)
            if (!shouldRun(applicationContext)) {
                stopGracefully()
            } else {
                stopSelf()
            }
        }, "MetagramNotificationSseThread")
        thread.isDaemon = true
        workerThread = thread
        thread.start()
    }

    private fun streamNotificationsOnce(jwtToken: String): StreamOutcome {
        var connection: HttpURLConnection? = null
        var connected = false
        val connectStartMs = System.currentTimeMillis()
        return try {
            val since = MetagramPushTokenManager.getLastNotificationEventTimestamp(applicationContext)
            val streamUrl = if (since > 0L) {
                "${MetagramUrlPolicy.PRODUCTION_ORIGIN}/api/notifications/stream?since=$since"
            } else {
                "${MetagramUrlPolicy.PRODUCTION_ORIGIN}/api/notifications/stream"
            }
            connection = (URL(streamUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                setRequestProperty("Authorization", "Bearer $jwtToken")
                setRequestProperty("Accept", "text/event-stream")
                setRequestProperty("Cache-Control", "no-cache")
            }
            activeConnection = connection

            val status = connection.responseCode
            if (status == HttpURLConnection.HTTP_NO_CONTENT) {
                MetagramPushTokenManager.setNotificationsEnabled(applicationContext, false)
                return StreamOutcome.STOP_NOTIFICATIONS_DISABLED
            }
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED || status == HttpURLConnection.HTTP_FORBIDDEN) {
                return StreamOutcome.STOP_UNAUTHORIZED
            }
            if (status !in 200..299) {
                return StreamOutcome.FAILED
            }

            connected = true
            Log.i(TAG, "SSE connected in ${System.currentTimeMillis() - connectStartMs}ms (since=$since)")
            BufferedReader(InputStreamReader(connection.inputStream, Charsets.UTF_8)).use { reader ->
                var eventName = "message"
                val dataBuffer = StringBuilder()
                while (running.get() && shouldRun(applicationContext)) {
                    val line = reader.readLine() ?: break
                    if (line.isEmpty()) {
                        if (dataBuffer.isNotEmpty()) {
                            val outcome = handleSseEvent(eventName, dataBuffer.toString())
                            dataBuffer.setLength(0)
                            if (outcome != null) return outcome
                        }
                        eventName = "message"
                        continue
                    }
                    if (line.startsWith(":")) {
                        continue
                    }
                    when {
                        line.startsWith("event:") -> {
                            eventName = line.removePrefix("event:").trim()
                        }
                        line.startsWith("data:") -> {
                            if (dataBuffer.isNotEmpty()) dataBuffer.append('\n')
                            dataBuffer.append(line.removePrefix("data:").trim())
                        }
                    }
                }
            }
            if (connected) StreamOutcome.CONNECTED_THEN_ENDED else StreamOutcome.FAILED
        } catch (t: Throwable) {
            if (running.get()) {
                Log.w(TAG, "Notification stream error: ${t.message}")
            }
            if (connected) StreamOutcome.CONNECTED_THEN_ENDED else StreamOutcome.FAILED
        } finally {
            activeConnection = null
            connection?.disconnect()
        }
    }

    private fun handleSseEvent(eventName: String, rawData: String): StreamOutcome? {
        var eventWakeLock: PowerManager.WakeLock? = null
        return try {
            val json = JSONObject(rawData)
            if (eventName == "ready") {
                val fcmEnabled = json.optBoolean("fcmEnabled", false)
                MetagramPushTokenManager.setServerFcmEnabled(applicationContext, fcmEnabled)
                val serverTime = json.optLong("serverTime", 0L)
                if (serverTime > 0L && MetagramPushTokenManager.getLastNotificationEventTimestamp(applicationContext) == 0L) {
                    MetagramPushTokenManager.updateLastNotificationEventTimestamp(applicationContext, serverTime)
                }
                if (!json.optBoolean("notificationEnabled", true)) {
                    MetagramPushTokenManager.setNotificationsEnabled(applicationContext, false)
                    return StreamOutcome.STOP_NOTIFICATIONS_DISABLED
                }
                if (MetagramPushTokenManager.isNativeFcmActive(applicationContext)) {
                    return StreamOutcome.STOP_NATIVE_FCM_ACTIVE
                }
                return null
            }

            if (eventName != "notification") return null
            if (!MetagramPushTokenManager.isNotificationsEnabled(applicationContext)) {
                return StreamOutcome.STOP_NOTIFICATIONS_DISABLED
            }

            eventWakeLock = acquireBriefDispatchWakeLock()
            val receivedAtMs = System.currentTimeMillis()
            val payload = MetagramNotificationHelper.payloadFromJson(json)
            val dispatchDelayMs = if (payload.timestampMillis > 0L) receivedAtMs - payload.timestampMillis else 0L
            Log.i(
                TAG,
                "SSE event received (type=${payload.type.wireValue}, conv=${payload.conversationId}, serverTs=${payload.timestampMillis}, receivedTs=$receivedAtMs, dispatchDelayMs=$dispatchDelayMs)"
            )
            MetagramPushTokenManager.updateLastNotificationEventTimestamp(
                applicationContext,
                payload.timestampMillis
            )

            if (payload.type == MetagramPushType.CALL_ENDED) {
                MetagramNotificationHelper.dismissIncomingCallNotification(
                    applicationContext,
                    payload.conversationId
                )
                if (MetagramAppState.activeCallConversationId == payload.conversationId &&
                    MetagramAppState.isCalculatorLocked
                ) {
                    MetagramAppState.isInCall = false
                    MetagramAppState.activeCallConversationId = null
                }
            }

            if (MetagramPushPayload.shouldSuppressForegroundNotification(
                    payload = payload,
                    isAppForeground = MetagramAppState.isForeground,
                    isInActiveCall = MetagramAppState.isInCall,
                    isCalculatorLocked = MetagramAppState.isCalculatorLocked,
                    activeConversationId = MetagramAppState.activeConversationId
                )
            ) {
                return null
            }

            when (payload.type) {
                MetagramPushType.CALL_INCOMING -> {
                    MetagramNotificationHelper.showIncomingCallNotification(applicationContext, payload)
                }
                MetagramPushType.CALL_ENDED -> {
                    if (payload.isMissedCallOutcome) {
                        MetagramNotificationHelper.showMissedCallNotification(applicationContext, payload)
                    }
                }
                MetagramPushType.MESSAGE,
                MetagramPushType.GROUP,
                MetagramPushType.ADMIN,
                MetagramPushType.GENERAL -> {
                    MetagramNotificationHelper.showIncomingMessageNotification(applicationContext, payload)
                }
            }
            null
        } catch (t: Throwable) {
            Log.w(TAG, "Failed to handle SSE event '$eventName': ${t.message}")
            null
        } finally {
            runCatching {
                if (eventWakeLock?.isHeld == true) {
                    eventWakeLock.release()
                }
            }
        }
    }

    private fun acquireBriefDispatchWakeLock(): PowerManager.WakeLock? {
        return runCatching {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return null
            pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Metagram:SseDispatch").apply {
                setReferenceCounted(false)
                acquire(EVENT_WAKELOCK_MS)
            }
        }.getOrNull()
    }

    private enum class StreamOutcome {
        CONNECTED_THEN_ENDED,
        FAILED,
        STOP_NOTIFICATIONS_DISABLED,
        STOP_UNAUTHORIZED,
        STOP_NATIVE_FCM_ACTIVE
    }

    companion object {
        private const val TAG = "MetagramNotifySvc"
        private const val ACTION_START = "com.calculator.app.ACTION_START_NOTIFY_SYNC"
        private const val ACTION_STOP = "com.calculator.app.ACTION_STOP_NOTIFY_SYNC"
        private const val RESTART_REQUEST_CODE = 9003
        private const val CONNECT_TIMEOUT_MS = 10_000
        private const val READ_TIMEOUT_MS = 33_000
        private const val INITIAL_RETRY_DELAY_MS = 1_000L
        private const val MAX_RETRY_DELAY_MS = 15_000L
        private const val EVENT_WAKELOCK_MS = 5_000L

        fun shouldRun(context: Context): Boolean {
            val appContext = context.applicationContext
            if (MetagramPushTokenManager.isExplicitlyLoggedOut(appContext)) return false
            if (MetagramPushTokenManager.getStoredAuthToken(appContext).isNullOrBlank()) return false
            if (!MetagramPushTokenManager.isNotificationsEnabled(appContext)) return false
            if (MetagramPushTokenManager.isNativeFcmActive(appContext)) return false
            return true
        }

        fun syncServiceState(context: Context) {
            val appContext = context.applicationContext
            if (!shouldRun(appContext)) {
                stop(appContext)
                return
            }
            val intent = Intent(appContext, MetagramNotificationService::class.java).apply {
                action = ACTION_START
            }
            try {
                ContextCompat.startForegroundService(appContext, intent)
            } catch (t: Throwable) {
                Log.w(TAG, "Unable to start notification sync service: ${t.message}")
            }
        }

        fun stop(context: Context) {
            val appContext = context.applicationContext
            try {
                appContext.stopService(Intent(appContext, MetagramNotificationService::class.java))
            } catch (_: Throwable) {
            }
        }
    }
}
