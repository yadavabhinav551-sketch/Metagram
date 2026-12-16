package com.calculator.app

import android.net.Uri

object MetagramUrlPolicy {
    const val PRODUCTION_HOST = "metagram-wfbe.onrender.com"
    const val PRODUCTION_ORIGIN = "https://$PRODUCTION_HOST"
    const val PRODUCTION_HOME_URL = "$PRODUCTION_ORIGIN/"

    private val OAUTH_ALLOWED_EXACT_HOSTS = setOf(
        PRODUCTION_HOST,
        "accounts.google.com",
        "accounts.youtube.com",
        "apis.google.com",
        "ssl.gstatic.com"
    )

    private val OAUTH_ALLOWED_HOST_SUFFIXES = setOf(
        "google.com",
        "gstatic.com",
        "googleusercontent.com"
    )

    private val BLOCKED_SCHEMES = setOf(
        "file",
        "javascript",
        "vbscript",
        "intent",
        "content"
    )

    fun isAllowedProductionUri(uri: Uri?): Boolean {
        if (uri == null) return false
        val scheme = uri.scheme?.lowercase() ?: return false
        val host = uri.host?.lowercase() ?: return false
        return scheme == "https" && host == PRODUCTION_HOST
    }

    fun isAllowedOrigin(origin: Uri?): Boolean {
        return isAllowedProductionUri(origin)
    }

    fun isAllowedOAuthHost(host: String?): Boolean {
        val cleanHost = host?.trim()?.lowercase().orEmpty()
        if (cleanHost.isEmpty()) return false
        if (cleanHost in OAUTH_ALLOWED_EXACT_HOSTS) return true
        return OAUTH_ALLOWED_HOST_SUFFIXES.any { suffix ->
            cleanHost == suffix || cleanHost.endsWith(".$suffix")
        }
    }

    fun isAllowedOAuthPopupUri(uri: Uri?): Boolean {
        if (uri == null) return false
        val raw = uri.toString()
        if (raw == "about:blank") return true
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme != "https") return false
        return isAllowedOAuthHost(uri.host)
    }

    fun isBlockedScheme(uri: Uri?): Boolean {
        val scheme = uri?.scheme?.lowercase() ?: return true
        return scheme in BLOCKED_SCHEMES
    }

    fun isUploadOrDownloadPath(uri: Uri?): Boolean {
        if (!isAllowedProductionUri(uri)) return false
        val path = uri?.path.orEmpty()
        return path.startsWith("/uploads/")
    }

    fun sanitizeDeepLinkUri(uri: Uri?): String? {
        if (!isAllowedProductionUri(uri)) return null
        return uri.toString()
    }
}
