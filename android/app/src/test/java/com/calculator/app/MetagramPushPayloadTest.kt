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
        assertEquals("metagram_calls_v3", MetagramNotificationHelper.CHANNEL_CALLS)
        assertEquals("metagram_general_v2", MetagramNotificationHelper.CHANNEL_GENERAL)
        assertTrue(MetagramNotificationHelper.LEGACY_CHANNEL_IDS.contains("metagram_messages"))
        assertTrue(MetagramNotificationHelper.LEGACY_CHANNEL_IDS.contains("metagram_calls"))
        assertTrue(MetagramNotificationHelper.LEGACY_CHANNEL_IDS.contains("metagram_calls_v2"))
    }

    @Test
    fun `ringtone decision enforces notifications setting permission and ringer mode`() {
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.SUPPRESS,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = false,
                hasPermission = true,
                systemNotificationsEnabled = true,
                channelBlocked = false,
                ringerMode = android.media.AudioManager.RINGER_MODE_NORMAL,
                conversationId = "conv-1"
            )
        )
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.SUPPRESS,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = true,
                hasPermission = false,
                systemNotificationsEnabled = true,
                channelBlocked = false,
                ringerMode = android.media.AudioManager.RINGER_MODE_NORMAL,
                conversationId = "conv-1"
            )
        )
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.SUPPRESS,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = true,
                hasPermission = true,
                systemNotificationsEnabled = false,
                channelBlocked = false,
                ringerMode = android.media.AudioManager.RINGER_MODE_NORMAL,
                conversationId = "conv-1"
            )
        )
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.SUPPRESS,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = true,
                hasPermission = true,
                systemNotificationsEnabled = true,
                channelBlocked = true,
                ringerMode = android.media.AudioManager.RINGER_MODE_NORMAL,
                conversationId = "conv-1"
            )
        )
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.SILENT,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = true,
                hasPermission = true,
                systemNotificationsEnabled = true,
                channelBlocked = false,
                ringerMode = android.media.AudioManager.RINGER_MODE_SILENT,
                conversationId = "conv-1"
            )
        )
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.VIBRATE_ONLY,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = true,
                hasPermission = true,
                systemNotificationsEnabled = true,
                channelBlocked = false,
                ringerMode = android.media.AudioManager.RINGER_MODE_VIBRATE,
                conversationId = "conv-1"
            )
        )
        assertEquals(
            MetagramIncomingRingtoneController.RingtoneDecision.RING_AND_VIBRATE,
            MetagramIncomingRingtoneController.shouldStartRingtoneForState(
                notificationsEnabled = true,
                hasPermission = true,
                systemNotificationsEnabled = true,
                channelBlocked = false,
                ringerMode = android.media.AudioManager.RINGER_MODE_NORMAL,
                conversationId = "conv-1"
            )
        )
    }

    @Test
    fun `notification helper deduplicates repeated message and incoming call alerts`() {
        MetagramNotificationHelper.clearDedupCache()
        val msgPayload = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "message",
                "conversationId" to "conv-dedup",
                "messageId" to "msg-dedup-1",
                "senderId" to "u1"
            )
        )
        val msgPayload2 = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "message",
                "conversationId" to "conv-dedup",
                "messageId" to "msg-dedup-2",
                "senderId" to "u1"
            )
        )
        assertTrue(MetagramNotificationHelper.tryAcquireMessageDedup(msgPayload, now = 1000L))
        assertFalse(MetagramNotificationHelper.tryAcquireMessageDedup(msgPayload, now = 1100L))
        assertTrue(MetagramNotificationHelper.tryAcquireMessageDedup(msgPayload2, now = 1200L))

        assertTrue(MetagramNotificationHelper.tryAcquireIncomingCallDedup("conv-call", "u2", now = 2000L))
        assertFalse(MetagramNotificationHelper.tryAcquireIncomingCallDedup("conv-call", "u2", now = 2500L))
        MetagramNotificationHelper.clearDedupCache()
        assertTrue(MetagramNotificationHelper.tryAcquireIncomingCallDedup("conv-call", "u2", now = 2600L))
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

    @Test
    fun `parses senderAvatar from senderAvatar or avatarUrl and normalizes production avatar urls`() {
        val withSenderAvatar = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "call_incoming",
                "conversationId" to "conv-av-1",
                "senderId" to "u-1",
                "senderName" to "Riya",
                "senderAvatar" to "/uploads/riya.jpg"
            )
        )
        assertEquals("/uploads/riya.jpg", withSenderAvatar.senderAvatar)

        val withAvatarFallback = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "call_incoming",
                "conversationId" to "conv-av-2",
                "senderId" to "u-2",
                "senderName" to "Abhi",
                "avatarUrl" to "https://metagram-wfbe.onrender.com/uploads/abhi.png"
            )
        )
        assertEquals("https://metagram-wfbe.onrender.com/uploads/abhi.png", withAvatarFallback.senderAvatar)

        assertEquals(
            "https://metagram-wfbe.onrender.com/uploads/riya.jpg",
            MetagramPushTokenManager.normalizeAvatarUrl("/uploads/riya.jpg")
        )
        assertEquals(
            "https://metagram-wfbe.onrender.com/uploads/abhi.png",
            MetagramPushTokenManager.normalizeAvatarUrl("https://metagram-wfbe.onrender.com/uploads/abhi.png")
        )
        assertEquals("", MetagramPushTokenManager.normalizeAvatarUrl("http://metagram-wfbe.onrender.com/uploads/insecure.png"))
        assertEquals("", MetagramPushTokenManager.normalizeAvatarUrl("https://evil.example.com/avatar.png"))
        assertEquals("", MetagramPushTokenManager.normalizeAvatarUrl("javascript:alert(1)"))
    }

    @Test
    fun `incoming call UI helper computes caller initials cleanly`() {
        assertEquals("R", IncomingCallActivity.computeCallerInitial("Riya Sharma"))
        assertEquals("A", IncomingCallActivity.computeCallerInitial("  abhi"))
        assertEquals("M", IncomingCallActivity.computeCallerInitial("   "))
        assertEquals("M", IncomingCallActivity.computeCallerInitial(null))
    }
}
