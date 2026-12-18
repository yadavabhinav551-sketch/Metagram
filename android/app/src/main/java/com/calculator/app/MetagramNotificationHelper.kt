package com.calculator.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.ContextCompat
import org.json.JSONObject

object MetagramNotificationHelper {
    private const val TAG = "MetagramNotifyHelper"
    const val CHANNEL_MESSAGES = "metagram_messages_v2"
    const val CHANNEL_GROUPS = "metagram_groups_v2"
    const val CHANNEL_CALLS = "metagram_calls_v3"
    const val CHANNEL_DOWNLOADS = "metagram_downloads"
    const val CHANNEL_GENERAL = "metagram_general_v2"
    const val CHANNEL_BACKGROUND_SYNC = "metagram_background_sync"
    const val NOTIFICATION_ID_FOREGROUND_SYNC = 9002

    internal val LEGACY_CHANNEL_IDS = listOf(
        "metagram_messages",
        "metagram_groups",
        "metagram_calls",
        "metagram_calls_v2",
        "metagram_general"
    )

    const val EXTRA_DEEP_LINK_URL = "extra_deep_link_url"
    const val EXTRA_CALL_CONVERSATION_ID = "extra_call_conversation_id"
    const val EXTRA_CALL_SENDER_ID = "extra_call_sender_id"
    const val EXTRA_CALL_SENDER_NAME = "extra_call_sender_name"
    const val EXTRA_CALL_SENDER_AVATAR = "extra_call_sender_avatar"
    const val EXTRA_CALL_TYPE = "extra_call_type"
    const val EXTRA_CALL_ACTION = "extra_call_action"

    @Volatile
    private var channelsInitialized = false

    private const val GROUP_MESSAGES = "com.calculator.app.GROUP_MESSAGES"
    private const val SUMMARY_MESSAGES_ID = 9001
    private const val DEDUP_WINDOW_MS = 5 * 60 * 1000L
    private const val INCOMING_CALL_DEDUP_WINDOW_MS = 25_000L
    private const val MAX_DEDUP_KEYS = 120
    private val recentNotificationKeys = LinkedHashMap<String, Long>(128, 0.75f, true)
    private val activeIncomingCallDedup = LinkedHashMap<String, Long>(16, 0.75f, true)

    @Synchronized
    private fun markSeenIfFresh(key: String, now: Long = System.currentTimeMillis()): Boolean {
        val iterator = recentNotificationKeys.entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            if (now - entry.value > DEDUP_WINDOW_MS) {
                iterator.remove()
            }
        }
        if (recentNotificationKeys.containsKey(key)) {
            return false
        }
        recentNotificationKeys[key] = now
        while (recentNotificationKeys.size > MAX_DEDUP_KEYS) {
            val oldest = recentNotificationKeys.entries.firstOrNull()?.key ?: break
            recentNotificationKeys.remove(oldest)
        }
        return true
    }

    @Synchronized
    private fun markIncomingCallIfFresh(
        conversationId: String,
        senderId: String,
        now: Long = System.currentTimeMillis()
    ): Boolean {
        val iterator = activeIncomingCallDedup.entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            if (now - entry.value > INCOMING_CALL_DEDUP_WINDOW_MS) {
                iterator.remove()
            }
        }
        val key = "$conversationId:$senderId"
        if (activeIncomingCallDedup.containsKey(key)) {
            return false
        }
        activeIncomingCallDedup[key] = now
        return true
    }

    @Synchronized
    private fun clearIncomingCallDedup(conversationId: String?) {
        if (conversationId.isNullOrBlank()) {
            activeIncomingCallDedup.clear()
            return
        }
        val prefix = "$conversationId:"
        val iterator = activeIncomingCallDedup.entries.iterator()
        while (iterator.hasNext()) {
            if (iterator.next().key.startsWith(prefix)) {
                iterator.remove()
            }
        }
    }

    @Synchronized
    fun clearDedupCache() {
        recentNotificationKeys.clear()
        activeIncomingCallDedup.clear()
    }

    fun payloadFromJson(json: JSONObject): MetagramPushPayload {
        val map = linkedMapOf<String, String>()
        val keys = json.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            if (!json.isNull(key)) {
                map[key] = json.optString(key, "")
            }
        }
        return MetagramPushPayload.fromMap(map)
    }

    fun ensureNotificationChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (channelsInitialized &&
            manager.getNotificationChannel(CHANNEL_MESSAGES) != null &&
            manager.getNotificationChannel(CHANNEL_CALLS) != null
        ) {
            return
        }

        for (legacyId in LEGACY_CHANNEL_IDS) {
            if (manager.getNotificationChannel(legacyId) != null) {
                manager.deleteNotificationChannel(legacyId)
            }
        }

        val notificationSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val notificationAttributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val channels = listOf(
            NotificationChannel(
                CHANNEL_MESSAGES,
                context.getString(R.string.channel_messages_name),
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = context.getString(R.string.channel_messages_desc)
                enableVibration(true)
                setSound(notificationSoundUri, notificationAttributes)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                CHANNEL_GROUPS,
                context.getString(R.string.channel_groups_name),
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = context.getString(R.string.channel_groups_desc)
                enableVibration(true)
                setSound(notificationSoundUri, notificationAttributes)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                CHANNEL_CALLS,
                context.getString(R.string.channel_calls_name),
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = context.getString(R.string.channel_calls_desc)
                // Audio + vibration are driven immediately by MetagramIncomingRingtoneController
                // so incoming calls ring consistently across foreground, background, and lockscreen.
                enableVibration(false)
                setSound(null, null)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                CHANNEL_DOWNLOADS,
                context.getString(R.string.channel_downloads_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = context.getString(R.string.channel_downloads_desc)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                CHANNEL_GENERAL,
                context.getString(R.string.channel_general_name),
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = context.getString(R.string.channel_general_desc)
                enableVibration(true)
                setSound(notificationSoundUri, notificationAttributes)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                CHANNEL_BACKGROUND_SYNC,
                context.getString(R.string.channel_background_sync_name),
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                description = context.getString(R.string.channel_background_sync_desc)
                setShowBadge(false)
                enableVibration(false)
                setSound(null, null)
                lockscreenVisibility = Notification.VISIBILITY_SECRET
            }
        )
        manager.createNotificationChannels(channels)
        channelsInitialized = true
    }

    fun canUseFullScreenIntent(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return true
        return runCatching { manager.canUseFullScreenIntent() }.getOrDefault(true)
    }

    fun buildBackgroundSyncNotification(context: Context): Notification {
        ensureNotificationChannels(context)
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID_FOREGROUND_SYNC,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(context, CHANNEL_BACKGROUND_SYNC)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.background_sync_title))
            .setContentText(context.getString(R.string.background_sync_body))
            .setOngoing(true)
            .setSilent(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_SECRET)
            .setContentIntent(pendingIntent)
            .build()
    }

    fun hasNotificationPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun areSystemNotificationsEnabled(context: Context): Boolean {
        return runCatching { NotificationManagerCompat.from(context).areNotificationsEnabled() }.getOrDefault(true)
    }

    fun isCallChannelBlocked(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
        val channel = manager.getNotificationChannel(CHANNEL_CALLS) ?: return false
        return channel.importance == NotificationManager.IMPORTANCE_NONE
    }

    internal fun buildMessageDedupKey(payload: MetagramPushPayload): String {
        return if (payload.messageId.isNotBlank()) {
            "msg:${payload.messageId}"
        } else {
            "msg:${payload.conversationId}:${payload.senderId}:${payload.timestampMillis}"
        }
    }

    internal fun tryAcquireMessageDedup(payload: MetagramPushPayload, now: Long = System.currentTimeMillis()): Boolean {
        return markSeenIfFresh(buildMessageDedupKey(payload), now)
    }

    internal fun tryAcquireIncomingCallDedup(
        conversationId: String,
        senderId: String,
        now: Long = System.currentTimeMillis()
    ): Boolean {
        return markIncomingCallIfFresh(conversationId, senderId, now)
    }

    fun buildConversationDeepLinkIntent(context: Context, conversationId: String?): PendingIntent {
        val targetUrl = if (!conversationId.isNullOrBlank()) {
            Uri.parse(MetagramUrlPolicy.PRODUCTION_HOME_URL)
                .buildUpon()
                .appendQueryParameter("conversationId", conversationId)
                .build()
                .toString()
        } else {
            MetagramUrlPolicy.PRODUCTION_HOME_URL
        }
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse(targetUrl)
            putExtra(EXTRA_DEEP_LINK_URL, targetUrl)
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val requestCode = (conversationId ?: "home").hashCode()
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildIncomingCallActivityIntent(
        context: Context,
        payload: MetagramPushPayload
    ): PendingIntent {
        val intent = IncomingCallActivity.createLaunchIntent(context, payload)
        val requestCode = ("incoming_ui_${payload.conversationId}").hashCode()
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildCallActivityIntent(
        context: Context,
        payload: MetagramPushPayload,
        callAction: String
    ): PendingIntent {
        val targetUrl = payload.buildIncomingCallUrl(callAction)
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse(targetUrl)
            putExtra(EXTRA_DEEP_LINK_URL, targetUrl)
            putExtra(EXTRA_CALL_CONVERSATION_ID, payload.conversationId)
            putExtra(EXTRA_CALL_SENDER_ID, payload.senderId)
            putExtra(EXTRA_CALL_SENDER_NAME, payload.senderName)
            putExtra(EXTRA_CALL_SENDER_AVATAR, payload.senderAvatar)
            putExtra(EXTRA_CALL_TYPE, payload.callType)
            if (callAction.isNotBlank()) {
                putExtra(EXTRA_CALL_ACTION, callAction)
            }
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val requestCode = ("call_${payload.conversationId}_$callAction").hashCode()
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildDeclineCallPendingIntent(
        context: Context,
        payload: MetagramPushPayload
    ): PendingIntent {
        val intent = Intent(context, MetagramCallActionReceiver::class.java).apply {
            action = MetagramCallActionReceiver.ACTION_DECLINE_CALL
            putExtra(EXTRA_CALL_CONVERSATION_ID, payload.conversationId)
            putExtra(EXTRA_CALL_SENDER_ID, payload.senderId)
            putExtra(EXTRA_CALL_SENDER_NAME, payload.senderName)
            putExtra(EXTRA_CALL_TYPE, payload.callType)
        }
        val requestCode = ("decline_${payload.conversationId}").hashCode()
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun showDownloadNotification(
        context: Context,
        notificationId: Int,
        title: String,
        contentText: String,
        contentIntent: PendingIntent? = null
    ) {
        if (!hasNotificationPermission(context)) return
        ensureNotificationChannels(context)

        val publicFallback = NotificationCompat.Builder(context, CHANNEL_DOWNLOADS)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText(context.getString(R.string.notification_lockscreen_private))
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

        val builder = NotificationCompat.Builder(context, CHANNEL_DOWNLOADS)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.metagram_emerald))
            .setContentTitle(title)
            .setContentText(contentText)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicFallback)
            .setPriority(NotificationCompat.PRIORITY_LOW)

        if (contentIntent != null) {
            builder.setContentIntent(contentIntent)
        }

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        } catch (_: SecurityException) {
        }
    }

    fun showIncomingMessageNotification(
        context: Context,
        payload: MetagramPushPayload
    ) {
        if (!MetagramPushTokenManager.isNotificationsEnabled(context)) return
        if (!hasNotificationPermission(context)) return
        val receivedAtMs = System.currentTimeMillis()
        if (!tryAcquireMessageDedup(payload, receivedAtMs)) return
        ensureNotificationChannels(context)

        val channelId = when (payload.type) {
            MetagramPushType.GROUP -> CHANNEL_GROUPS
            MetagramPushType.GENERAL -> CHANNEL_GENERAL
            else -> CHANNEL_MESSAGES
        }

        val publicFallback = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText(context.getString(R.string.notification_lockscreen_private))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        val notificationId = messageNotificationId(payload.conversationId)
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.metagram_emerald))
            .setContentTitle(payload.title)
            .setContentText(payload.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(payload.body))
            .setWhen(payload.timestampMillis)
            .setShowWhen(true)
            .setOnlyAlertOnce(false)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setGroup(GROUP_MESSAGES)
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicFallback)
            .setContentIntent(buildConversationDeepLinkIntent(context, payload.conversationId))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .apply {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
                    setDefaults(NotificationCompat.DEFAULT_VIBRATE)
                }
            }
            .build()

        val summaryNotification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.metagram_emerald))
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText(payload.body)
            .setGroup(GROUP_MESSAGES)
            .setGroupSummary(true)
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setSilent(true)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicFallback)
            .setContentIntent(buildConversationDeepLinkIntent(context, null))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        try {
            val manager = NotificationManagerCompat.from(context)
            manager.notify(notificationId, notification)
            manager.notify(SUMMARY_MESSAGES_ID, summaryNotification)
            val displayedAtMs = System.currentTimeMillis()
            val delayMs = if (payload.timestampMillis > 0L) displayedAtMs - payload.timestampMillis else 0L
            Log.i(
                TAG,
                "Message notification posted (type=${payload.type.wireValue}, conv=${payload.conversationId}, msgId=${payload.messageId}, totalDelayMs=$delayMs)"
            )
        } catch (_: SecurityException) {
        }
    }

    fun showIncomingCallNotification(
        context: Context,
        payload: MetagramPushPayload
    ) {
        if (!MetagramPushTokenManager.isNotificationsEnabled(context)) return
        if (!hasNotificationPermission(context)) return
        if (payload.conversationId.isBlank()) return
        val receivedAtMs = System.currentTimeMillis()
        if (!tryAcquireIncomingCallDedup(payload.conversationId, payload.senderId, receivedAtMs)) return
        ensureNotificationChannels(context)

        val resolvedAvatar = MetagramPushTokenManager.resolveCallerAvatarUrl(
            context = context,
            senderId = payload.senderId,
            conversationId = payload.conversationId,
            payloadAvatar = payload.senderAvatar
        )
        val enrichedPayload = if (resolvedAvatar.isNotBlank()) {
            payload.copy(senderAvatar = resolvedAvatar)
        } else {
            payload
        }

        val caller = Person.Builder()
            .setName(enrichedPayload.senderName)
            .setImportant(true)
            .build()

        val answerPendingIntent = buildCallActivityIntent(context, enrichedPayload, callAction = "accept")
        val declinePendingIntent = buildDeclineCallPendingIntent(context, enrichedPayload)
        val incomingUiPendingIntent = buildIncomingCallActivityIntent(context, enrichedPayload)

        val callSubtitle = if (enrichedPayload.isVideoCall) {
            context.getString(R.string.call_incoming_video)
        } else {
            context.getString(R.string.call_incoming_voice)
        }

        val publicFallback = NotificationCompat.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText(callSubtitle)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .build()

        val callStyle = NotificationCompat.CallStyle.forIncomingCall(
            caller,
            declinePendingIntent,
            answerPendingIntent
        ).setIsVideo(enrichedPayload.isVideoCall)

        val notification = NotificationCompat.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.metagram_emerald))
            .setContentTitle(enrichedPayload.senderName)
            .setContentText(callSubtitle)
            .setStyle(callStyle)
            .addPerson(caller)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .setAutoCancel(false)
            .setTimeoutAfter(45_000L)
            .setWhen(enrichedPayload.timestampMillis)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicFallback)
            .setContentIntent(incomingUiPendingIntent)
            .setFullScreenIntent(incomingUiPendingIntent, true)
            .setSilent(true)
            .build()
        notification.flags = notification.flags or Notification.FLAG_INSISTENT

        try {
            NotificationManagerCompat.from(context).notify(
                callNotificationId(enrichedPayload.conversationId),
                notification
            )
            MetagramIncomingRingtoneController.startRinging(
                context = context,
                conversationId = enrichedPayload.conversationId,
                serverTimestampMs = enrichedPayload.timestampMillis,
                receivedTimestampMs = receivedAtMs
            )
            if (MetagramAppState.isForeground &&
                MetagramAppState.isCalculatorLocked &&
                IncomingCallActivity.visibleConversationId != enrichedPayload.conversationId
            ) {
                runCatching {
                    context.startActivity(IncomingCallActivity.createLaunchIntent(context, enrichedPayload))
                }
            }
            val displayedAtMs = System.currentTimeMillis()
            val delayMs = if (enrichedPayload.timestampMillis > 0L) displayedAtMs - enrichedPayload.timestampMillis else 0L
            Log.i(
                TAG,
                "Incoming call notification posted (conv=${enrichedPayload.conversationId}, callType=${enrichedPayload.callType}, canFullScreen=${canUseFullScreenIntent(context)}, totalDelayMs=$delayMs)"
            )
        } catch (_: SecurityException) {
        }
    }

    fun dismissIncomingCallNotification(context: Context, conversationId: String?) {
        if (conversationId.isNullOrBlank()) return
        clearIncomingCallDedup(conversationId)
        MetagramIncomingRingtoneController.stopRinging(context, conversationId)
        NotificationManagerCompat.from(context).cancel(callNotificationId(conversationId))
        runCatching {
            val dismissIntent = Intent(MetagramCallActionReceiver.ACTION_DISMISS_INCOMING_CALL_UI).apply {
                setPackage(context.packageName)
                putExtra(EXTRA_CALL_CONVERSATION_ID, conversationId)
            }
            context.sendBroadcast(dismissIntent)
        }
    }

    fun showMissedCallNotification(context: Context, payload: MetagramPushPayload) {
        dismissIncomingCallNotification(context, payload.conversationId)
        if (!MetagramPushTokenManager.isNotificationsEnabled(context)) return
        if (!hasNotificationPermission(context)) return
        val dedupBucket = payload.timestampMillis / 15_000L
        val dedupKey = "call_missed:${payload.conversationId}:$dedupBucket"
        if (!markSeenIfFresh(dedupKey)) return
        ensureNotificationChannels(context)

        val text = if (payload.isVideoCall) {
            context.getString(R.string.call_missed_video, payload.senderName)
        } else {
            context.getString(R.string.call_missed_voice, payload.senderName)
        }

        val publicFallback = NotificationCompat.Builder(context, CHANNEL_MESSAGES)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText(context.getString(R.string.call_missed_title))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()

        val notification = NotificationCompat.Builder(context, CHANNEL_MESSAGES)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.metagram_emerald))
            .setContentTitle(context.getString(R.string.call_missed_title))
            .setContentText(text)
            .setWhen(payload.timestampMillis)
            .setShowWhen(true)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicFallback)
            .setContentIntent(buildConversationDeepLinkIntent(context, payload.conversationId))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .apply {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
                    setDefaults(NotificationCompat.DEFAULT_VIBRATE)
                }
            }
            .build()

        try {
            NotificationManagerCompat.from(context).notify(
                missedCallNotificationId(payload.conversationId),
                notification
            )
        } catch (_: SecurityException) {
        }
    }

    fun dismissConversationNotifications(context: Context, conversationId: String?) {
        if (conversationId.isNullOrBlank()) return
        val manager = NotificationManagerCompat.from(context)
        manager.cancel(messageNotificationId(conversationId))
        manager.cancel(missedCallNotificationId(conversationId))
    }

    fun cancelAllChatAndCallNotifications(context: Context) {
        clearIncomingCallDedup(null)
        MetagramIncomingRingtoneController.stopAll(context)
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && manager != null) {
            manager.activeNotifications
                .filter { it.id != NOTIFICATION_ID_FOREGROUND_SYNC }
                .forEach { manager.cancel(it.id) }
        } else {
            NotificationManagerCompat.from(context).cancelAll()
        }
    }

    private fun messageNotificationId(conversationId: String): Int {
        val raw = if (conversationId.isBlank()) "default_msg" else "msg_$conversationId"
        return 10_000 + (raw.hashCode() and 0x0FFF_FFFF)
    }

    private fun callNotificationId(conversationId: String): Int {
        val raw = if (conversationId.isBlank()) "default_call" else "call_$conversationId"
        return 20_000 + (raw.hashCode() and 0x0FFF_FFFF)
    }

    private fun missedCallNotificationId(conversationId: String): Int {
        val raw = if (conversationId.isBlank()) "default_missed" else "missed_$conversationId"
        return 30_000 + (raw.hashCode() and 0x0FFF_FFFF)
    }
}
