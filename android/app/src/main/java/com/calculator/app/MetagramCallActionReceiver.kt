package com.calculator.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class MetagramCallActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != ACTION_DECLINE_CALL) return

        val conversationId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID).orEmpty()
        val senderId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID).orEmpty()
        val senderName = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME).orEmpty()
        val callType = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE).orEmpty()

        MetagramNotificationHelper.dismissIncomingCallNotification(context, conversationId)

        val notifyActivityIntent = Intent(ACTION_SYNC_INCOMING_CALL).apply {
            setPackage(context.packageName)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID, conversationId)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID, senderId)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME, senderName)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE, callType)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION, "decline")
        }
        context.sendBroadcast(notifyActivityIntent)

        val pendingResult = goAsync()
        MetagramPushTokenManager.rejectIncomingCallInBackground(
            context = context,
            conversationId = conversationId,
            targetUserId = senderId
        ) {
            pendingResult.finish()
        }
    }

    companion object {
        const val ACTION_DECLINE_CALL = "com.calculator.app.ACTION_DECLINE_CALL"
        const val ACTION_SYNC_INCOMING_CALL = "com.calculator.app.ACTION_SYNC_INCOMING_CALL"
        const val ACTION_DISMISS_INCOMING_CALL_UI = "com.calculator.app.ACTION_DISMISS_INCOMING_CALL_UI"
    }
}
