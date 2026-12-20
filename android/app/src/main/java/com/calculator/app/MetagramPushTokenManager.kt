package com.calculator.app

import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.Executors

object MetagramPushTokenManager {
    private const val TAG = "MetagramPushTokenMgr"
    private const val PREFS_NAME = "metagram_push_prefs"
    private const val KEY_DEVICE_ID = "device_id"
    private const val KEY_FCM_TOKEN = "fcm_token"
    private const val KEY_AUTH_TOKEN = "auth_token"
    private const val KEY_CACHED_USER_JSON = "cached_user_json"
    private const val KEY_OFFLINE_UNLOCK_CODE = "offline_unlock_code"
    private const val KEY_EXPLICIT_LOGOUT = "explicit_logout"
    private const val KEY_NOTIFICATIONS_ENABLED = "notifications_enabled"
    private const val KEY_SERVER_FCM_ENABLED = "server_fcm_enabled"
    private const val KEY_LAST_NOTIFICATION_EVENT_TS = "last_notification_event_ts"
    private const val KEY_LAST_SYNC_FINGERPRINT = "last_sync_fingerprint"
    private const val KEY_PEER_AVATARS_JSON = "peer_avatars_json"
    private const val MAX_CACHED_PEER_AVATARS = 200

    private val networkExecutor = Executors.newSingleThreadExecutor()

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun isFirebaseConfigured(context: Context): Boolean {
        return try {
            FirebaseApp.getApps(context.applicationContext).isNotEmpty()
        } catch (_: Throwable) {
            false
        }
    }

    fun isServerFcmEnabled(context: Context): Boolean {
        return prefs(context).getBoolean(KEY_SERVER_FCM_ENABLED, false)
    }

    fun setServerFcmEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_SERVER_FCM_ENABLED, enabled).apply()
    }

    fun isNativeFcmActive(context: Context): Boolean {
        return isFirebaseConfigured(context) && isServerFcmEnabled(context)
    }

    fun isNotificationsEnabled(context: Context): Boolean {
        val sp = prefs(context)
        return resolveNotificationsEnabled(
            explicitlyLoggedOut = sp.getBoolean(KEY_EXPLICIT_LOGOUT, false),
            hasStoredPreference = sp.contains(KEY_NOTIFICATIONS_ENABLED),
            storedPreference = sp.getBoolean(KEY_NOTIFICATIONS_ENABLED, true),
            cachedUserJson = sp.getString(KEY_CACHED_USER_JSON, null)
        )
    }

    internal fun resolveNotificationsEnabled(
        explicitlyLoggedOut: Boolean,
        hasStoredPreference: Boolean,
        storedPreference: Boolean,
        cachedUserJson: String?
    ): Boolean {
        if (explicitlyLoggedOut) return false
        if (hasStoredPreference) return storedPreference
        val rawUser = cachedUserJson?.trim().orEmpty()
        if (rawUser.isNotEmpty() && rawUser != "null" && rawUser != "undefined") {
            val match = Regex(""""notificationEnabled"\s*:\s*(true|false)""", RegexOption.IGNORE_CASE)
                .find(rawUser)
            if (match != null) {
                return match.groupValues[1].equals("true", ignoreCase = true)
            }
        }
        return true
    }

    fun setNotificationsEnabled(context: Context, enabled: Boolean) {
        val appContext = context.applicationContext
        val sp = prefs(appContext)
        val editor = sp.edit().putBoolean(KEY_NOTIFICATIONS_ENABLED, enabled)
        val rawUser = sp.getString(KEY_CACHED_USER_JSON, null)
        if (!rawUser.isNullOrBlank()) {
            try {
                val parsed = JSONObject(rawUser)
                parsed.put("notificationEnabled", enabled)
                editor.putString(KEY_CACHED_USER_JSON, parsed.toString())
            } catch (_: Exception) {
            }
        }
        editor.commit()
        if (!enabled) {
            MetagramNotificationService.stop(appContext)
            MetagramNotificationHelper.cancelAllChatAndCallNotifications(appContext)
        } else {
            refreshRegistrationIfNeeded(appContext)
        }
    }

    fun getLastNotificationEventTimestamp(context: Context): Long {
        return prefs(context).getLong(KEY_LAST_NOTIFICATION_EVENT_TS, 0L)
    }

    fun updateLastNotificationEventTimestamp(context: Context, timestampMs: Long) {
        if (timestampMs <= 0L) return
        val sp = prefs(context)
        val current = sp.getLong(KEY_LAST_NOTIFICATION_EVENT_TS, 0L)
        if (timestampMs > current) {
            sp.edit().putLong(KEY_LAST_NOTIFICATION_EVENT_TS, timestampMs).apply()
        }
    }

    fun hasPrivacyLockEnabledInCachedUser(context: Context): Boolean {
        val raw = getStoredUserJson(context) ?: return true
        return try {
            val user = JSONObject(raw)
            val privacy = user.optJSONObject("privacyMode") ?: return false
            privacy.optBoolean("enabled", false) && privacy.optBoolean("hasCode", false)
        } catch (_: Exception) {
            true
        }
    }

    fun getOrCreateDeviceId(context: Context): String {
        val sp = prefs(context)
        val existing = sp.getString(KEY_DEVICE_ID, null)
        if (!existing.isNullOrBlank()) return existing
        val created = UUID.randomUUID().toString()
        sp.edit().putString(KEY_DEVICE_ID, created).apply()
        return created
    }

    fun getStoredAuthToken(context: Context): String? {
        if (isExplicitlyLoggedOut(context)) return null
        return prefs(context).getString(KEY_AUTH_TOKEN, null)?.takeIf { it.isNotBlank() }
    }

    fun getStoredUserJson(context: Context): String? {
        if (isExplicitlyLoggedOut(context)) return null
        return prefs(context).getString(KEY_CACHED_USER_JSON, null)?.takeIf { it.isNotBlank() }
    }

    fun getStoredOfflineUnlockCode(context: Context): String? {
        if (isExplicitlyLoggedOut(context)) return null
        return prefs(context).getString(KEY_OFFLINE_UNLOCK_CODE, null)?.takeIf { it.matches(Regex("^\\d{6}$")) }
    }

    fun isExplicitlyLoggedOut(context: Context): Boolean {
        return prefs(context).getBoolean(KEY_EXPLICIT_LOGOUT, false)
    }

    fun getSessionSnapshotJson(context: Context): String {
        val sp = prefs(context)
        val loggedOut = sp.getBoolean(KEY_EXPLICIT_LOGOUT, false)
        return JSONObject().apply {
            put("explicitlyLoggedOut", loggedOut)
            put("token", if (loggedOut) "" else sp.getString(KEY_AUTH_TOKEN, "").orEmpty())
            put("cachedUserJson", if (loggedOut) "" else sp.getString(KEY_CACHED_USER_JSON, "").orEmpty())
            put("offlineUnlockCode", if (loggedOut) "" else sp.getString(KEY_OFFLINE_UNLOCK_CODE, "").orEmpty())
        }.toString()
    }

    fun getStoredFcmToken(context: Context): String? {
        return prefs(context).getString(KEY_FCM_TOKEN, null)?.takeIf { it.isNotBlank() }
    }

    fun saveSessionSnapshot(
        context: Context,
        jwtToken: String?,
        cachedUserJson: String? = null,
        offlineUnlockCode: String? = null
    ) {
        val appContext = context.applicationContext
        val cleanJwt = jwtToken?.trim().orEmpty()
        if (cleanJwt.isEmpty()) return

        val sp = prefs(appContext)
        val previousUserId = extractUserId(sp.getString(KEY_CACHED_USER_JSON, null))
        val cleanUser = cachedUserJson?.trim().orEmpty()
        val nextUserId = extractUserId(cleanUser)
        val accountSwitched = !previousUserId.isNullOrBlank() &&
            !nextUserId.isNullOrBlank() &&
            previousUserId != nextUserId

        val editor = sp.edit()
            .putString(KEY_AUTH_TOKEN, cleanJwt)
            .putBoolean(KEY_EXPLICIT_LOGOUT, false)

        if (accountSwitched) {
            editor
                .remove(KEY_LAST_NOTIFICATION_EVENT_TS)
                .remove(KEY_LAST_SYNC_FINGERPRINT)
                .remove(KEY_NOTIFICATIONS_ENABLED)
                .remove(KEY_PEER_AVATARS_JSON)
            MetagramNotificationHelper.cancelAllChatAndCallNotifications(appContext)
            MetagramNotificationHelper.clearDedupCache()
        }

        if (cleanUser.isNotEmpty() && cleanUser != "null" && cleanUser != "undefined") {
            editor.putString(KEY_CACHED_USER_JSON, cleanUser)
            try {
                val parsed = JSONObject(cleanUser)
                if (parsed.has("notificationEnabled") && !sp.contains(KEY_NOTIFICATIONS_ENABLED)) {
                    editor.putBoolean(KEY_NOTIFICATIONS_ENABLED, parsed.optBoolean("notificationEnabled", true))
                }
            } catch (_: Exception) {
            }
        }

        if (offlineUnlockCode != null) {
            val cleanCode = offlineUnlockCode.trim()
            if (cleanCode.matches(Regex("^\\d{6}$"))) {
                editor.putString(KEY_OFFLINE_UNLOCK_CODE, cleanCode)
            } else {
                editor.remove(KEY_OFFLINE_UNLOCK_CODE)
            }
        }

        editor.commit()

        if (!isNotificationsEnabled(appContext)) {
            MetagramNotificationService.stop(appContext)
            MetagramNotificationHelper.cancelAllChatAndCallNotifications(appContext)
        }

        val cachedFcm = sp.getString(KEY_FCM_TOKEN, null)
        if (!cachedFcm.isNullOrBlank()) {
            registerIfNeeded(appContext, cleanJwt, cachedFcm)
        }
        fetchAndSyncCurrentFcmToken(appContext, cleanJwt)
    }

    fun markExplicitLogout(context: Context) {
        val appContext = context.applicationContext
        val sp = prefs(appContext)
        val previousJwt = sp.getString(KEY_AUTH_TOKEN, null)
        val storedFcmToken = sp.getString(KEY_FCM_TOKEN, null)
        val deviceId = getOrCreateDeviceId(appContext)
        sp.edit()
            .remove(KEY_AUTH_TOKEN)
            .remove(KEY_CACHED_USER_JSON)
            .remove(KEY_OFFLINE_UNLOCK_CODE)
            .remove(KEY_LAST_NOTIFICATION_EVENT_TS)
            .remove(KEY_LAST_SYNC_FINGERPRINT)
            .remove(KEY_NOTIFICATIONS_ENABLED)
            .remove(KEY_PEER_AVATARS_JSON)
            .putBoolean(KEY_EXPLICIT_LOGOUT, true)
            .commit()

        MetagramAppState.isInCall = false
        MetagramAppState.activeCallConversationId = null
        MetagramAppState.activeConversationId = null
        MetagramNotificationService.stop(appContext)
        MetagramNotificationHelper.cancelAllChatAndCallNotifications(appContext)
        MetagramNotificationHelper.clearDedupCache()

        if (!previousJwt.isNullOrBlank() && (!storedFcmToken.isNullOrBlank() || deviceId.isNotBlank())) {
            networkExecutor.execute {
                postAuthenticatedJson(
                    endpointPath = "/api/push/fcm/unregister",
                    jwtToken = previousJwt,
                    body = JSONObject().apply {
                        if (!storedFcmToken.isNullOrBlank()) put("token", storedFcmToken)
                        put("deviceId", deviceId)
                    }
                )
            }
        }
    }

    fun refreshRegistrationIfNeeded(context: Context) {
        val appContext = context.applicationContext
        val jwt = getStoredAuthToken(appContext) ?: return
        val cachedFcm = getStoredFcmToken(appContext)
        if (!cachedFcm.isNullOrBlank()) {
            registerIfNeeded(appContext, jwt, cachedFcm)
        }
        fetchAndSyncCurrentFcmToken(appContext, jwt)
    }

    private fun extractUserId(rawUserJson: String?): String? {
        val raw = rawUserJson?.trim().orEmpty()
        if (raw.isEmpty() || raw == "null" || raw == "undefined") return null
        return try {
            JSONObject(raw).optString("id").trim().ifBlank { null }
        } catch (_: Exception) {
            null
        }
    }

    fun syncAuthToken(context: Context, jwtToken: String?) {
        val cleanJwt = jwtToken?.trim().orEmpty()
        if (cleanJwt.isEmpty()) {
            markExplicitLogout(context)
            return
        }
        saveSessionSnapshot(context, cleanJwt)
    }

    fun onNewFcmToken(context: Context, fcmToken: String) {
        val appContext = context.applicationContext
        val cleanFcm = fcmToken.trim()
        if (cleanFcm.isEmpty()) return

        prefs(appContext).edit()
            .putString(KEY_FCM_TOKEN, cleanFcm)
            .remove(KEY_LAST_SYNC_FINGERPRINT)
            .apply()

        val jwt = getStoredAuthToken(appContext) ?: return
        registerIfNeeded(appContext, jwt, cleanFcm)
    }

    private fun fetchAndSyncCurrentFcmToken(context: Context, jwtToken: String) {
        if (!isFirebaseConfigured(context)) return
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (!task.isSuccessful) {
                    Log.w(TAG, "Fetching FCM registration token failed", task.exception)
                    return@addOnCompleteListener
                }
                val token = task.result?.trim().orEmpty()
                if (token.isNotEmpty()) {
                    prefs(context).edit().putString(KEY_FCM_TOKEN, token).apply()
                    registerIfNeeded(context, jwtToken, token)
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "FirebaseMessaging unavailable: ${t.message}")
        }
    }

    private fun registerIfNeeded(context: Context, jwtToken: String, fcmToken: String) {
        val fingerprint = sha256("$jwtToken|$fcmToken")
        val sp = prefs(context)
        if (sp.getString(KEY_LAST_SYNC_FINGERPRINT, null) == fingerprint) {
            return
        }

        val deviceId = getOrCreateDeviceId(context)
        networkExecutor.execute {
            val payload = JSONObject().apply {
                put("token", fcmToken)
                put("deviceId", deviceId)
                put("platform", "android")
                put("appVersion", BuildConfig.VERSION_NAME)
            }
            val success = postAuthenticatedJson(
                endpointPath = "/api/push/fcm/register",
                jwtToken = jwtToken,
                body = payload
            )
            if (success) {
                sp.edit().putString(KEY_LAST_SYNC_FINGERPRINT, fingerprint).apply()
            }
        }
    }

    fun rejectIncomingCallInBackground(
        context: Context,
        conversationId: String,
        targetUserId: String,
        onComplete: () -> Unit
    ) {
        val jwt = getStoredAuthToken(context)
        if (jwt.isNullOrBlank() || conversationId.isBlank() || targetUserId.isBlank()) {
            onComplete()
            return
        }
        networkExecutor.execute {
            try {
                postAuthenticatedJson(
                    endpointPath = "/api/calls/reject",
                    jwtToken = jwt,
                    body = JSONObject().apply {
                        put("conversationId", conversationId)
                        put("targetUserId", targetUserId)
                    }
                )
            } finally {
                onComplete()
            }
        }
    }

    private fun postAuthenticatedJson(
        endpointPath: String,
        jwtToken: String,
        body: JSONObject
    ): Boolean {
        val targetUrl = "${MetagramUrlPolicy.PRODUCTION_ORIGIN}$endpointPath"
        var connection: HttpURLConnection? = null
        return try {
            val url = URL(targetUrl)
            connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                setRequestProperty("Authorization", "Bearer $jwtToken")
            }
            OutputStreamWriter(connection.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(body.toString())
            }
            val code = connection.responseCode
            code in 200..299
        } catch (t: Throwable) {
            Log.w(TAG, "Request to $endpointPath failed: ${t.message}")
            false
        } finally {
            connection?.disconnect()
        }
    }

    fun savePeerAvatars(context: Context, avatarsJson: JSONObject?) {
        if (avatarsJson == null || avatarsJson.length() == 0) return
        val appContext = context.applicationContext
        val sp = prefs(appContext)
        val existing = runCatching {
            val raw = sp.getString(KEY_PEER_AVATARS_JSON, null)
            if (raw.isNullOrBlank()) JSONObject() else JSONObject(raw)
        }.getOrElse { JSONObject() }

        val keys = avatarsJson.keys()
        while (keys.hasNext()) {
            val key = keys.next().trim()
            if (key.isEmpty()) continue
            val normalized = normalizeAvatarUrl(avatarsJson.optString(key, ""))
            if (normalized.isNotBlank()) {
                existing.put(key, normalized)
            }
        }
        while (existing.length() > MAX_CACHED_PEER_AVATARS) {
            val first = existing.keys().takeIf { it.hasNext() }?.next() ?: break
            existing.remove(first)
        }
        sp.edit().putString(KEY_PEER_AVATARS_JSON, existing.toString()).apply()
    }

    fun resolveCallerAvatarUrl(
        context: Context,
        senderId: String,
        conversationId: String,
        payloadAvatar: String = ""
    ): String {
        val direct = normalizeAvatarUrl(payloadAvatar)
        if (direct.isNotBlank()) return direct
        val raw = prefs(context).getString(KEY_PEER_AVATARS_JSON, null) ?: return ""
        val map = runCatching { JSONObject(raw) }.getOrNull() ?: return ""
        if (senderId.isNotBlank()) {
            val byUser = normalizeAvatarUrl(map.optString(senderId, ""))
            if (byUser.isNotBlank()) return byUser
        }
        if (conversationId.isNotBlank()) {
            val byConv = normalizeAvatarUrl(map.optString("conv:$conversationId", ""))
            if (byConv.isNotBlank()) return byConv
        }
        return ""
    }

    internal fun normalizeAvatarUrl(rawUrl: String?): String {
        val clean = rawUrl?.trim().orEmpty()
        if (clean.isEmpty()) return ""
        val resolved = when {
            clean.startsWith("https://", ignoreCase = true) -> clean
            clean.startsWith("/") -> "${MetagramUrlPolicy.PRODUCTION_ORIGIN}$clean"
            else -> return ""
        }
        val uri = runCatching { java.net.URI(resolved) }.getOrNull() ?: return ""
        val scheme = uri.scheme?.lowercase() ?: return ""
        val host = uri.host?.lowercase() ?: return ""
        return if (scheme == "https" && host == MetagramUrlPolicy.PRODUCTION_HOST) resolved else ""
    }

    private fun sha256(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }
}
