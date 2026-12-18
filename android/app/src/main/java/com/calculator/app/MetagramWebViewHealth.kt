package com.calculator.app

object MetagramWebViewHealth {
    data class PageReadinessState(
        val isReady: Boolean,
        val hasRoot: Boolean,
        val hasCss: Boolean,
        val isBooting: Boolean
    )

    fun isInternalErrorOrBlankUrl(url: String?): Boolean {
        val trimmed = url?.trim().orEmpty()
        if (trimmed.isEmpty()) return true
        if (trimmed.equals("about:blank", ignoreCase = true)) return true
        return trimmed.startsWith("chrome-error://", ignoreCase = true)
    }

    fun isCriticalAppAssetPath(host: String?, path: String?): Boolean {
        if (!host.equals(MetagramUrlPolicy.PRODUCTION_HOST, ignoreCase = true)) return false
        val cleanPath = path?.trim().orEmpty()
        return cleanPath == "/styles.css" || cleanPath == "/app.js"
    }

    fun shouldTreatResourceErrorAsFatal(
        isForMainFrame: Boolean,
        host: String?,
        path: String?
    ): Boolean {
        return isForMainFrame || isCriticalAppAssetPath(host, path)
    }

    fun shouldTreatHttpErrorAsFatal(
        isForMainFrame: Boolean,
        host: String?,
        path: String?,
        statusCode: Int
    ): Boolean {
        if (statusCode < 400) return false
        return isForMainFrame || isCriticalAppAssetPath(host, path)
    }

    fun shouldReloadFullCurrentUrl(
        activeWebViewUrl: String?,
        hasMainFrameError: Boolean,
        hasInitialLoadFinished: Boolean
    ): Boolean {
        return isInternalErrorOrBlankUrl(activeWebViewUrl) ||
            hasMainFrameError ||
            !hasInitialLoadFinished
    }

    fun isAdminPath(path: String?): Boolean {
        val cleanPath = path?.trim().orEmpty()
        return cleanPath.startsWith("/vault-", ignoreCase = true)
    }

    fun isAdminUrl(url: String?): Boolean {
        val trimmed = url?.trim().orEmpty()
        if (trimmed.isEmpty()) return false
        val parsed = runCatching { java.net.URI(trimmed) }.getOrNull() ?: return false
        if (!parsed.host.equals(MetagramUrlPolicy.PRODUCTION_HOST, ignoreCase = true)) return false
        return isAdminPath(parsed.path)
    }

    fun isTransientAdminHttpStatus(statusCode: Int): Boolean {
        return statusCode == 408 || statusCode == 429 || statusCode in 500..599
    }

    fun shouldAutoRetryAdminLoad(
        url: String?,
        isOnline: Boolean,
        attempts: Int,
        maxAttempts: Int = 4
    ): Boolean {
        if (!isOnline || attempts >= maxAttempts) return false
        return isAdminUrl(url)
    }

    fun adminRetryDelayMs(attempt: Int): Long {
        return when (attempt.coerceAtLeast(0)) {
            0 -> 1_500L
            1 -> 3_000L
            2 -> 6_000L
            else -> 10_000L
        }
    }

    fun canUseLocalShellFallback(
        url: String?,
        alreadyUsingLocalFallback: Boolean,
        attempts: Int,
        maxAttempts: Int = 2
    ): Boolean {
        if (alreadyUsingLocalFallback || attempts >= maxAttempts) return false
        val trimmed = url?.trim().orEmpty()
        if (trimmed.isEmpty()) return true
        val parsed = runCatching { java.net.URI(trimmed) }.getOrNull() ?: return false
        if (!parsed.scheme.equals("https", ignoreCase = true)) return false
        if (!parsed.host.equals(MetagramUrlPolicy.PRODUCTION_HOST, ignoreCase = true)) return false
        return MetagramLocalWebShell.resolveAssetForPath(parsed.path) != null
    }

    fun isLocalShellFallbackPath(path: String?): Boolean {
        return MetagramLocalWebShell.resolveAssetForPath(path) != null
    }

    fun parseReadinessResult(rawEvaluateResult: String?): PageReadinessState {
        val normalized = rawEvaluateResult?.trim().orEmpty()
        if (normalized.isEmpty() || normalized == "null" || normalized == "undefined") {
            return PageReadinessState(
                isReady = false,
                hasRoot = false,
                hasCss = false,
                isBooting = true
            )
        }
        val unescaped = if (
            normalized.startsWith("\"") &&
            normalized.endsWith("\"") &&
            normalized.length >= 2
        ) {
            normalized.substring(1, normalized.length - 1)
                .replace("\\\"", "\"")
                .replace("\\\\", "\\")
        } else {
            normalized
        }

        fun extractBool(key: String, defaultValue: Boolean): Boolean {
            val match = Regex("\"$key\"\\s*:\\s*(true|false)").find(unescaped) ?: return defaultValue
            return match.groupValues[1] == "true"
        }

        return PageReadinessState(
            isReady = extractBool("ready", false),
            hasRoot = extractBool("hasRoot", false),
            hasCss = extractBool("hasCss", false),
            isBooting = extractBool("booting", true)
        )
    }
}
