package com.calculator.app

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

        val payload = MetagramPushPayload.fromMap(message.data)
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
    }
}
