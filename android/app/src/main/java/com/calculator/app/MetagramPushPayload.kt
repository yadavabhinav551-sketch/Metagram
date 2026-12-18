package com.calculator.app

import java.net.URLEncoder
import java.nio.charset.StandardCharsets

enum class MetagramPushType(val wireValue: String) {
    MESSAGE("message"),
    GROUP("group"),
    ADMIN("admin"),
    CALL_INCOMING("call_incoming"),
    CALL_ENDED("call_ended"),
    GENERAL("general");

    companion object {
        fun fromWireValue(raw: String?): MetagramPushType {
            val normalized = raw?.trim()?.lowercase().orEmpty()
            return entries.firstOrNull { it.wireValue == normalized } ?: GENERAL
        }
    }
}

data class MetagramPushPayload(
    val type: MetagramPushType,
    val conversationId: String,
    val messageId: String,
    val senderId: String,
    val senderName: String,
    val groupName: String,
    val title: String,
    val body: String,
    val callType: String,
    val callStatus: String,
    val timestampMillis: Long,
    val senderAvatar: String = ""
) {
    val isVideoCall: Boolean
        get() = callType.equals("video", ignoreCase = true)

    val isMissedCallOutcome: Boolean
        get() = callStatus.equals("missed", ignoreCase = true) ||
            callStatus.equals("no_answer", ignoreCase = true) ||
            callStatus.equals("cancelled", ignoreCase = true)

    fun buildConversationUrl(): String {
        if (conversationId.isBlank()) return MetagramUrlPolicy.PRODUCTION_HOME_URL
        return "${MetagramUrlPolicy.PRODUCTION_HOME_URL}?conversationId=${encodeQuery(conversationId)}"
    }

    fun buildIncomingCallUrl(callAction: String = ""): String {
        if (conversationId.isBlank() || senderId.isBlank()) {
            return buildConversationUrl()
        }
        val params = linkedMapOf(
            "conversationId" to conversationId,
            "incomingCall" to "1",
            "fromUserId" to senderId,
            "fromName" to senderName.ifBlank { "User" },
            "callType" to if (isVideoCall) "video" else "voice"
        )
        if (callAction.isNotBlank()) {
            params["callAction"] = callAction
        }
        val query = params.entries.joinToString("&") { (key, value) ->
            "${encodeQuery(key)}=${encodeQuery(value)}"
        }
        return "${MetagramUrlPolicy.PRODUCTION_HOME_URL}?$query"
    }

    companion object {
        fun fromMap(data: Map<String, String>): MetagramPushPayload {
            val rawType = data["type"]?.takeIf { it.isNotBlank() } ?: data["pushType"]
            val type = MetagramPushType.fromWireValue(rawType)
            val senderName = data["senderName"]?.trim().orEmpty().ifBlank { "Metagram" }
            val title = data["title"]?.trim().orEmpty().ifBlank { senderName }
            val body = data["body"]?.trim().orEmpty().ifBlank {
                when (type) {
                    MetagramPushType.CALL_INCOMING -> "Incoming call"
                    MetagramPushType.ADMIN -> "New message from Admin"
                    else -> "You have a new message"
                }
            }
            val timestampMillis = data["timestamp"]?.toLongOrNull() ?: System.currentTimeMillis()
            val senderAvatar = data["senderAvatar"]?.trim().orEmpty()
                .ifBlank { data["avatarUrl"]?.trim().orEmpty() }
            return MetagramPushPayload(
                type = type,
                conversationId = data["conversationId"]?.trim().orEmpty(),
                messageId = data["messageId"]?.trim().orEmpty(),
                senderId = data["senderId"]?.trim().orEmpty(),
                senderName = senderName,
                groupName = data["groupName"]?.trim().orEmpty(),
                title = title,
                body = body,
                callType = if (data["callType"].equals("video", ignoreCase = true)) "video" else "voice",
                callStatus = data["callStatus"]?.trim()?.lowercase().orEmpty(),
                timestampMillis = timestampMillis,
                senderAvatar = senderAvatar
            )
        }

        fun shouldSuppressForegroundNotification(
            payload: MetagramPushPayload,
            isAppForeground: Boolean,
            isInActiveCall: Boolean,
            isCalculatorLocked: Boolean = false,
            activeConversationId: String? = null
        ): Boolean {
            if (!isAppForeground) return false
            if (isCalculatorLocked) {
                return when (payload.type) {
                    MetagramPushType.CALL_INCOMING -> isInActiveCall
                    else -> false
                }
            }
            return when (payload.type) {
                MetagramPushType.MESSAGE,
                MetagramPushType.GROUP,
                MetagramPushType.ADMIN -> !activeConversationId.isNullOrBlank() && activeConversationId == payload.conversationId
                MetagramPushType.CALL_INCOMING -> isInActiveCall
                MetagramPushType.CALL_ENDED -> !isInActiveCall && payload.isMissedCallOutcome.not()
                MetagramPushType.GENERAL -> false
            }
        }

        fun shouldShowIncomingCallNotification(
            notificationsEnabledSetting: Boolean,
            payloadAllowsNotification: Boolean,
            conversationId: String,
            isInActiveCall: Boolean = false,
            activeCallConversationId: String? = null
        ): Boolean {
            if (!notificationsEnabledSetting || !payloadAllowsNotification) return false
            if (conversationId.isBlank()) return false
            if (isInActiveCall && !activeCallConversationId.isNullOrBlank() && activeCallConversationId != conversationId) {
                return false
            }
            return true
        }

        private fun encodeQuery(value: String): String {
            return URLEncoder.encode(value, StandardCharsets.UTF_8.name())
        }
    }
}
