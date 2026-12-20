package com.calculator.app

import android.content.Context
import android.os.PowerManager
import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class MetagramFcmService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        MetagramPushTokenManager.onNewFcmToken(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        if (message.data.isEmpty()) return

        val wakeLock = runCatching {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Metagram:FcmDispatch")?.apply {
                setReferenceCounted(false)
                acquire(5_000L)
            }
        }.getOrNull()

        try {
            val receivedAtMs = System.currentTimeMillis()
            val payload = MetagramPushPayload.fromMap(message.data)
            val dispatchDelayMs = if (payload.timestampMillis > 0L) receivedAtMs - payload.timestampMillis else 0L
            Log.i(
                TAG,
                "FCM push received (type=${payload.type.wireValue}, conv=${payload.conversationId}, serverTs=${payload.timestampMillis}, receivedTs=$receivedAtMs, dispatchDelayMs=$dispatchDelayMs)"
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

            if (!MetagramPushTokenManager.isNotificationsEnabled(applicationContext)) return

            if (MetagramPushPayload.shouldSuppressForegroundNotification(
                    payload = payload,
                    isAppForeground = MetagramAppState.isForeground,
                    isInActiveCall = MetagramAppState.isInCall,
                    isCalculatorLocked = MetagramAppState.isCalculatorLocked,
                    activeConversationId = MetagramAppState.activeConversationId
                )
            ) {
                return
            }

            when (payload.type) {
                MetagramPushType.CALL_INCOMING -> {
                    MetagramIncomingRingtoneController.startRinging(
                        context = applicationContext,
                        conversationId = payload.conversationId,
                        serverTimestampMs = payload.timestampMillis,
                        receivedTimestampMs = receivedAtMs
                    )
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
        } finally {
            runCatching {
                if (wakeLock?.isHeld == true) {
                    wakeLock.release()
                }
            }
        }
    }

    companion object {
        private const val TAG = "MetagramFcmSvc"
    }
}
