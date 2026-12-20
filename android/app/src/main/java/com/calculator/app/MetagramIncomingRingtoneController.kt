package com.calculator.app

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log
import java.util.concurrent.Executors

object MetagramIncomingRingtoneController {
    private const val TAG = "MetagramRingtone"
    private const val MAX_RING_DURATION_MS = 45_000L
    private val VIBRATION_PATTERN = longArrayOf(0L, 600L, 800L)

    private val lock = Any()
    private val mainHandler: Handler by lazy { Handler(Looper.getMainLooper()) }
    private val audioExecutor by lazy {
        Executors.newSingleThreadExecutor { runnable ->
            Thread(runnable, "MetagramRingtoneThread").apply { isDaemon = true }
        }
    }

    @Volatile
    private var activeConversationId: String? = null
    @Volatile
    private var generation: Long = 0L
    @Volatile
    private var lastAppContext: Context? = null

    private var mediaPlayer: MediaPlayer? = null
    private var fallbackRingtone: Ringtone? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private val legacyFocusListener = AudioManager.OnAudioFocusChangeListener {}
    private var activeVibrator: Vibrator? = null
    private var wakeLock: PowerManager.WakeLock? = null

    private val autoStopRunnable = Runnable {
        val currentConv = activeConversationId
        val appCtx = lastAppContext
        if (!currentConv.isNullOrBlank()) {
            Log.i(TAG, "Auto-stopping incoming ringtone after ${MAX_RING_DURATION_MS}ms timeout (conv=$currentConv)")
        }
        stopAllInternal(appCtx)
        if (appCtx != null && !currentConv.isNullOrBlank()) {
            runCatching {
                val dismissIntent = android.content.Intent(MetagramCallActionReceiver.ACTION_DISMISS_INCOMING_CALL_UI).apply {
                    setPackage(appCtx.packageName)
                    putExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID, currentConv)
                }
                appCtx.sendBroadcast(dismissIntent)
            }
        }
    }

    internal fun shouldStartRingtoneForState(
        notificationsEnabled: Boolean,
        hasPermission: Boolean,
        systemNotificationsEnabled: Boolean,
        channelBlocked: Boolean,
        ringerMode: Int,
        conversationId: String
    ): RingtoneDecision {
        if (conversationId.isBlank()) return RingtoneDecision.SUPPRESS
        if (!notificationsEnabled || !hasPermission || !systemNotificationsEnabled || channelBlocked) {
            return RingtoneDecision.SUPPRESS
        }
        return when (ringerMode) {
            AudioManager.RINGER_MODE_SILENT -> RingtoneDecision.SILENT
            AudioManager.RINGER_MODE_VIBRATE -> RingtoneDecision.VIBRATE_ONLY
            else -> RingtoneDecision.RING_AND_VIBRATE
        }
    }

    internal enum class RingtoneDecision {
        SUPPRESS,
        SILENT,
        VIBRATE_ONLY,
        RING_AND_VIBRATE
    }

    fun startRinging(
        context: Context,
        conversationId: String,
        serverTimestampMs: Long = 0L,
        receivedTimestampMs: Long = System.currentTimeMillis()
    ) {
        val appContext = context.applicationContext
        val cleanConvId = conversationId.trim()
        if (cleanConvId.isBlank()) return

        val notificationsEnabled = MetagramPushTokenManager.isNotificationsEnabled(appContext)
        val hasPermission = MetagramNotificationHelper.hasNotificationPermission(appContext)
        val systemEnabled = MetagramNotificationHelper.areSystemNotificationsEnabled(appContext)
        val channelBlocked = MetagramNotificationHelper.isCallChannelBlocked(appContext)
        val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val ringerMode = audioManager?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL

        val decision = shouldStartRingtoneForState(
            notificationsEnabled = notificationsEnabled,
            hasPermission = hasPermission,
            systemNotificationsEnabled = systemEnabled,
            channelBlocked = channelBlocked,
            ringerMode = ringerMode,
            conversationId = cleanConvId
        )
        if (decision == RingtoneDecision.SUPPRESS || decision == RingtoneDecision.SILENT) {
            Log.i(
                TAG,
                "Ringtone suppressed (conv=$cleanConvId, decision=$decision, enabled=$notificationsEnabled, perm=$hasPermission, sys=$systemEnabled, chanBlocked=$channelBlocked, ringer=$ringerMode)"
            )
            return
        }

        val currentGeneration: Long
        synchronized(lock) {
            if (activeConversationId == cleanConvId && (mediaPlayer != null || fallbackRingtone != null || activeVibrator != null)) {
                Log.d(TAG, "Ringtone already active for conversation=$cleanConvId; deduplicating")
                return
            }
            stopLocked(appContext)
            generation += 1L
            currentGeneration = generation
            activeConversationId = cleanConvId
            lastAppContext = appContext
            acquireWakeLockLocked(appContext)
            mainHandler.removeCallbacks(autoStopRunnable)
            mainHandler.postDelayed(autoStopRunnable, MAX_RING_DURATION_MS)
        }

        if (decision == RingtoneDecision.VIBRATE_ONLY || decision == RingtoneDecision.RING_AND_VIBRATE) {
            startVibration(appContext, currentGeneration)
        }

        if (decision != RingtoneDecision.RING_AND_VIBRATE) {
            Log.i(
                TAG,
                "Incoming call vibration started (ringer=VIBRATE, conv=$cleanConvId, dispatchToReceiveMs=${if (serverTimestampMs > 0L) (receivedTimestampMs - serverTimestampMs) else -1L})"
            )
            return
        }

        audioExecutor.execute {
            startRingtoneAudioOnWorker(
                appContext = appContext,
                audioManager = audioManager,
                conversationId = cleanConvId,
                targetGeneration = currentGeneration,
                serverTimestampMs = serverTimestampMs,
                receivedTimestampMs = receivedTimestampMs
            )
        }
    }

    fun stopRinging(context: Context, conversationId: String?) {
        val cleanConvId = conversationId?.trim().orEmpty()
        synchronized(lock) {
            if (cleanConvId.isBlank() || activeConversationId == cleanConvId) {
                stopLocked(context.applicationContext)
            }
        }
    }

    fun stopAll(context: Context? = null) {
        stopAllInternal(context?.applicationContext)
    }

    private fun stopAllInternal(appContext: Context? = null) {
        synchronized(lock) {
            stopLocked(appContext)
        }
    }

    private fun startRingtoneAudioOnWorker(
        appContext: Context,
        audioManager: AudioManager?,
        conversationId: String,
        targetGeneration: Long,
        serverTimestampMs: Long,
        receivedTimestampMs: Long
    ) {
        synchronized(lock) {
            if (generation != targetGeneration || activeConversationId != conversationId) {
                return
            }
        }

        val ringtoneUri = resolveDefaultRingtoneUri()
        if (ringtoneUri == null) {
            Log.w(TAG, "No default ringtone URI resolved on device")
            return
        }

        requestRingtoneAudioFocus(audioManager, targetGeneration)

        val attributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        var startedPlayer: MediaPlayer? = null
        try {
            val player = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                MediaPlayer.create(appContext, ringtoneUri, attributes, audioManager?.generateAudioSessionId() ?: 0)
            } else {
                MediaPlayer.create(appContext, ringtoneUri)
            }?.apply {
                isLooping = true
            }
            if (player == null) {
                throw IllegalStateException("MediaPlayer.create returned null")
            }
            var shouldRelease = false
            synchronized(lock) {
                if (generation != targetGeneration || activeConversationId != conversationId) {
                    shouldRelease = true
                } else {
                    mediaPlayer = player
                    startedPlayer = player
                }
            }
            if (shouldRelease) {
                runCatching { player.release() }
                return
            }
            player.start()
            val ringStartedTs = System.currentTimeMillis()
            val dispatchToReceiveMs = if (serverTimestampMs > 0L) receivedTimestampMs - serverTimestampMs else -1L
            val receiveToRingMs = ringStartedTs - receivedTimestampMs
            val totalDelayMs = if (serverTimestampMs > 0L) ringStartedTs - serverTimestampMs else receiveToRingMs
            Log.i(
                TAG,
                "Default ringtone started instantly (conv=$conversationId, uri=$ringtoneUri, dispatchToReceiveMs=$dispatchToReceiveMs, receiveToRingMs=$receiveToRingMs, totalDelayMs=$totalDelayMs)"
            )
            return
        } catch (t: Throwable) {
            Log.w(TAG, "MediaPlayer.create failed (${t.message}); trying standard MediaPlayer prepare fallback")
            runCatching { startedPlayer?.release() }
            synchronized(lock) {
                if (mediaPlayer == startedPlayer) {
                    mediaPlayer = null
                }
            }
        }

        // Fallback standard MediaPlayer prepare
        try {
            val player = MediaPlayer().apply {
                setAudioAttributes(attributes)
                setDataSource(appContext, ringtoneUri)
                isLooping = true
                prepare()
            }
            var shouldRelease = false
            synchronized(lock) {
                if (generation != targetGeneration || activeConversationId != conversationId) {
                    shouldRelease = true
                } else {
                    mediaPlayer = player
                    startedPlayer = player
                }
            }
            if (shouldRelease) {
                runCatching { player.release() }
                return
            }
            player.start()
            Log.i(TAG, "Standard MediaPlayer fallback started (conv=$conversationId)")
            return
        } catch (t: Throwable) {
            Log.w(TAG, "Standard MediaPlayer fallback failed: ${t.message}")
        }
    }

    private fun resolveDefaultRingtoneUri(): Uri? {
        return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ?: Settings.System.DEFAULT_RINGTONE_URI
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    }

    private fun requestRingtoneAudioFocus(audioManager: AudioManager?, targetGeneration: Long) {
        if (audioManager == null) return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAcceptsDelayedFocusGain(true)
                    .build()
                synchronized(lock) {
                    if (generation != targetGeneration) return
                    audioFocusRequest = request
                }
                audioManager.requestAudioFocus(request)
            } else {
                @Suppress("DEPRECATION")
                audioManager.requestAudioFocus(
                    legacyFocusListener,
                    AudioManager.STREAM_RING,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                )
            }
        } catch (_: Throwable) {
        }
    }

    private fun startVibration(appContext: Context, targetGeneration: Long) {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                manager?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                appContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            } ?: return
            if (!vibrator.hasVibrator()) return

            synchronized(lock) {
                if (generation != targetGeneration) return
                activeVibrator = vibrator
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(VIBRATION_PATTERN, 0))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(VIBRATION_PATTERN, 0)
            }
        } catch (_: Throwable) {
        }
    }

    private fun acquireWakeLockLocked(appContext: Context) {
        try {
            wakeLock?.let { existing ->
                if (existing.isHeld) {
                    existing.release()
                }
            }
            val pm = appContext.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            val created = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Metagram:IncomingCallRing").apply {
                setReferenceCounted(false)
                acquire(MAX_RING_DURATION_MS + 1_000L)
            }
            wakeLock = created
        } catch (_: Throwable) {
        }
    }

    private fun stopLocked(appContext: Context? = null) {
        generation += 1L
        activeConversationId = null
        mainHandler.removeCallbacks(autoStopRunnable)

        mediaPlayer?.let { player ->
            runCatching {
                if (player.isPlaying) {
                    player.stop()
                }
            }
            runCatching { player.release() }
        }
        mediaPlayer = null

        fallbackRingtone?.let { ringtone ->
            runCatching { ringtone.stop() }
        }
        fallbackRingtone = null

        activeVibrator?.let { vibrator ->
            runCatching { vibrator.cancel() }
        }
        activeVibrator = null

        val focusReq = audioFocusRequest
        audioFocusRequest = null
        if (appContext != null) {
            runCatching {
                val am = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusReq != null) {
                    am?.abandonAudioFocusRequest(focusReq)
                } else {
                    @Suppress("DEPRECATION")
                    am?.abandonAudioFocus(legacyFocusListener)
                }
            }
        }

        wakeLock?.let { wl ->
            runCatching {
                if (wl.isHeld) {
                    wl.release()
                }
            }
        }
        wakeLock = null
    }
}
