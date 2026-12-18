package com.calculator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MetagramPushPayloadTest {

    @Test
    fun `parses direct message payload and builds conversation deep link`() {
        val payload = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "message",
                "conversationId" to "conv-123",
                "messageId" to "msg-456",
                "senderId" to "user-1",
                "senderName" to "Abhi",
                "title" to "Abhi",
                "body" to "Hello there",
                "timestamp" to "1797133247000"
            )
        )

        assertEquals(MetagramPushType.MESSAGE, payload.type)
        assertEquals("conv-123", payload.conversationId)
        assertEquals("Abhi", payload.title)
        assertEquals("Hello there", payload.body)
        assertEquals(1797133247000L, payload.timestampMillis)
        assertEquals(
            "https://metagram-wfbe.onrender.com/?conversationId=conv-123",
            payload.buildConversationUrl()
        )
    }

    @Test
    fun `parses map payload with pushType fallback`() {
        val payload = MetagramPushPayload.fromMap(
            mapOf(
                "pushType" to "group",
                "conversationId" to "grp-1",
                "messageId" to "m-9",
                "senderId" to "u-5",
                "senderName" to "Riya",
                "groupName" to "Friends",
                "title" to "Riya · Friends",
                "body" to "Hey everyone",
                "timestamp" to "1797133248000"
            )
        )

        assertEquals(MetagramPushType.GROUP, payload.type)
        assertEquals("grp-1", payload.conversationId)
        assertEquals("Friends", payload.groupName)
        assertEquals("Riya · Friends", payload.title)
        assertEquals("Hey everyone", payload.body)
    }

    @Test
    fun `parses incoming video call payload and encodes call action deep link`() {
        val payload = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "call_incoming",
                "conversationId" to "conv 1",
                "senderId" to "user_2",
                "senderName" to "Abhi Yadav",
                "callType" to "video"
            )
        )

        assertEquals(MetagramPushType.CALL_INCOMING, payload.type)
        assertTrue(payload.isVideoCall)
        val url = payload.buildIncomingCallUrl("accept")
        assertTrue(url.startsWith("https://metagram-wfbe.onrender.com/?"))
        assertTrue(url.contains("conversationId=conv+1"))
        assertTrue(url.contains("incomingCall=1"))
        assertTrue(url.contains("fromUserId=user_2"))
        assertTrue(url.contains("fromName=Abhi+Yadav"))
        assertTrue(url.contains("callType=video"))
        assertTrue(url.contains("callAction=accept"))
    }

    @Test
    fun `missed call outcome covers missed no_answer and cancelled`() {
        assertTrue(MetagramPushPayload.fromMap(mapOf("type" to "call_ended", "callStatus" to "missed")).isMissedCallOutcome)
        assertTrue(MetagramPushPayload.fromMap(mapOf("type" to "call_ended", "callStatus" to "no_answer")).isMissedCallOutcome)
        assertTrue(MetagramPushPayload.fromMap(mapOf("type" to "call_ended", "callStatus" to "cancelled")).isMissedCallOutcome)
        assertFalse(MetagramPushPayload.fromMap(mapOf("type" to "call_ended", "callStatus" to "completed")).isMissedCallOutcome)
        assertFalse(MetagramPushPayload.fromMap(mapOf("type" to "call_ended", "callStatus" to "rejected")).isMissedCallOutcome)
    }

    @Test
    fun `foreground duplicate suppression respects active chat and calculator lock`() {
        val message = MetagramPushPayload.fromMap(mapOf("type" to "message", "conversationId" to "c1"))
        val callIncoming = MetagramPushPayload.fromMap(mapOf("type" to "call_incoming", "conversationId" to "c1"))
        val callEnded = MetagramPushPayload.fromMap(mapOf("type" to "call_ended", "conversationId" to "c1", "callStatus" to "missed"))

        assertTrue(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                message,
                isAppForeground = true,
                isInActiveCall = false,
                isCalculatorLocked = false,
                activeConversationId = "c1"
            )
        )
        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                message,
                isAppForeground = true,
                isInActiveCall = false,
                isCalculatorLocked = false,
                activeConversationId = "c2"
            )
        )
        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                message,
                isAppForeground = true,
                isInActiveCall = false,
                isCalculatorLocked = true,
                activeConversationId = "c1"
            )
        )
        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                message,
                isAppForeground = false,
                isInActiveCall = false
            )
        )

        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                callIncoming,
                isAppForeground = true,
                isInActiveCall = false,
                isCalculatorLocked = false
            )
        )
        assertTrue(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                callIncoming,
                isAppForeground = true,
                isInActiveCall = true,
                isCalculatorLocked = false
            )
        )
        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                callIncoming,
                isAppForeground = true,
                isInActiveCall = false,
                isCalculatorLocked = true
            )
        )
        assertTrue(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                callIncoming,
                isAppForeground = true,
                isInActiveCall = true,
                isCalculatorLocked = true
            )
        )
        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                callIncoming,
                isAppForeground = false,
                isInActiveCall = false
            )
        )
        assertFalse(
            MetagramPushPayload.shouldSuppressForegroundNotification(
                callEnded,
                isAppForeground = false,
                isInActiveCall = false
            )
        )
    }

    @Test
    fun `incoming call notification respects disabled settings and allows foreground ringing`() {
        assertFalse(
            MetagramPushPayload.shouldShowIncomingCallNotification(
                notificationsEnabledSetting = false,
                payloadAllowsNotification = true,
                conversationId = "c1"
            )
        )
        assertFalse(
            MetagramPushPayload.shouldShowIncomingCallNotification(
                notificationsEnabledSetting = true,
                payloadAllowsNotification = false,
                conversationId = "c1"
            )
        )
        assertTrue(
            MetagramPushPayload.shouldShowIncomingCallNotification(
                notificationsEnabledSetting = true,
                payloadAllowsNotification = true,
                conversationId = "c1"
            )
        )
        assertFalse(
            MetagramPushPayload.shouldShowIncomingCallNotification(
                notificationsEnabledSetting = true,
                payloadAllowsNotification = true,
                conversationId = "c2",
                isInActiveCall = true,
                activeCallConversationId = "c1"
            )
        )
        assertTrue(
            MetagramPushPayload.shouldShowIncomingCallNotification(
                notificationsEnabledSetting = true,
                payloadAllowsNotification = true,
                conversationId = "c1",
                isInActiveCall = true,
                activeCallConversationId = "c1"
            )
        )
    }

    @Test
    fun `versioned notification channels migrate from legacy channels`() {
        assertEquals("metagram_messages_v2", MetagramNotificationHelper.CHANNEL_MESSAGES)
        assertEquals("metagram_groups_v2", MetagramNotificationHelper.CHANNEL_GROUPS)
        assertEquals("metagram_calls_v2", MetagramNotificationHelper.CHANNEL_CALLS)
        assertEquals("metagram_general_v2", MetagramNotificationHelper.CHANNEL_GENERAL)
        assertTrue(MetagramNotificationHelper.LEGACY_CHANNEL_IDS.contains("metagram_messages"))
        assertTrue(MetagramNotificationHelper.LEGACY_CHANNEL_IDS.contains("metagram_calls"))
    }

    @Test
    fun `resolveNotificationsEnabled respects logout stored pref and cached user json`() {
        assertFalse(
            MetagramPushTokenManager.resolveNotificationsEnabled(
                explicitlyLoggedOut = true,
                hasStoredPreference = true,
                storedPreference = true,
                cachedUserJson = """{"notificationEnabled":true}"""
            )
        )
        assertFalse(
            MetagramPushTokenManager.resolveNotificationsEnabled(
                explicitlyLoggedOut = false,
                hasStoredPreference = true,
                storedPreference = false,
                cachedUserJson = """{"notificationEnabled":true}"""
            )
        )
        assertFalse(
            MetagramPushTokenManager.resolveNotificationsEnabled(
                explicitlyLoggedOut = false,
                hasStoredPreference = false,
                storedPreference = true,
                cachedUserJson = """{"notificationEnabled":false}"""
            )
        )
        assertTrue(
            MetagramPushTokenManager.resolveNotificationsEnabled(
                explicitlyLoggedOut = false,
                hasStoredPreference = false,
                storedPreference = true,
                cachedUserJson = """{"notificationEnabled":true}"""
            )
        )
        assertTrue(
            MetagramPushTokenManager.resolveNotificationsEnabled(
                explicitlyLoggedOut = false,
                hasStoredPreference = false,
                storedPreference = true,
                cachedUserJson = null
            )
        )
    }
}
