package com.calculator.app

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

class MetagramNotificationService : Service() {

    private val running = AtomicBoolean(false)
    @Volatile
    private var workerThread: Thread? = null
    @Volatile
    private var activeConnection: HttpURLConnection? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        promoteToForeground()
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

    override fun onDestroy() {
        running.set(false)
        try {
            activeConnection?.disconnect()
        } catch (_: Throwable) {
        }
        activeConnection = null
        workerThread?.interrupt()
        workerThread = null
        super.onDestroy()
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

                try {
                    Thread.sleep(retryDelayMs)
                } catch (_: InterruptedException) {
                    break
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
        return try {
            val since = MetagramPushTokenManager.getLastNotificationEventTimestamp(applicationContext)
            val streamUrl = if (since > 0L) {
                "${MetagramUrlPolicy.PRODUCTION_ORIGIN}/api/notifications/stream?since=$since"
            } else {
                "${MetagramUrlPolicy.PRODUCTION_ORIGIN}/api/notifications/stream"
            }
            connection = (URL(streamUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15_000
                readTimeout = 45_000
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
        return try {
            val json = JSONObject(rawData)
            if (eventName == "ready") {
                val fcmEnabled = json.optBoolean("fcmEnabled", false)
                MetagramPushTokenManager.setServerFcmEnabled(applicationContext, fcmEnabled)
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

            val payload = MetagramNotificationHelper.payloadFromJson(json)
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
        }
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
        private const val INITIAL_RETRY_DELAY_MS = 3_000L
        private const val MAX_RETRY_DELAY_MS = 30_000L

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
