package com.calculator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MetagramWebViewHealthTest {

    @Test
    fun `detects internal error and blank urls`() {
        assertTrue(MetagramWebViewHealth.isInternalErrorOrBlankUrl(null))
        assertTrue(MetagramWebViewHealth.isInternalErrorOrBlankUrl(""))
        assertTrue(MetagramWebViewHealth.isInternalErrorOrBlankUrl("about:blank"))
        assertTrue(MetagramWebViewHealth.isInternalErrorOrBlankUrl("chrome-error://chromewebdata/"))
        assertFalse(MetagramWebViewHealth.isInternalErrorOrBlankUrl("https://metagram-wfbe.onrender.com/"))
    }

    @Test
    fun `treats main frame and critical production assets as fatal errors`() {
        assertTrue(
            MetagramWebViewHealth.shouldTreatResourceErrorAsFatal(
                isForMainFrame = true,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/"
            )
        )
        assertTrue(
            MetagramWebViewHealth.shouldTreatResourceErrorAsFatal(
                isForMainFrame = false,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/styles.css"
            )
        )
        assertTrue(
            MetagramWebViewHealth.shouldTreatResourceErrorAsFatal(
                isForMainFrame = false,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/app.js"
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldTreatResourceErrorAsFatal(
                isForMainFrame = false,
                host = "accounts.google.com",
                path = "/gsi/client"
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldTreatResourceErrorAsFatal(
                isForMainFrame = false,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/favicon.ico"
            )
        )
    }

    @Test
    fun `http errors 400 or higher on main frame or critical assets are fatal`() {
        assertTrue(
            MetagramWebViewHealth.shouldTreatHttpErrorAsFatal(
                isForMainFrame = true,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/",
                statusCode = 500
            )
        )
        assertTrue(
            MetagramWebViewHealth.shouldTreatHttpErrorAsFatal(
                isForMainFrame = false,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/styles.css",
                statusCode = 404
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldTreatHttpErrorAsFatal(
                isForMainFrame = false,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/api/me",
                statusCode = 401
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldTreatHttpErrorAsFatal(
                isForMainFrame = true,
                host = MetagramUrlPolicy.PRODUCTION_HOST,
                path = "/",
                statusCode = 200
            )
        )
    }

    @Test
    fun `retry reloads full url when error occurred or initial load unfinished`() {
        assertTrue(
            MetagramWebViewHealth.shouldReloadFullCurrentUrl(
                activeWebViewUrl = "chrome-error://chromewebdata/",
                hasMainFrameError = false,
                hasInitialLoadFinished = false
            )
        )
        assertTrue(
            MetagramWebViewHealth.shouldReloadFullCurrentUrl(
                activeWebViewUrl = "https://metagram-wfbe.onrender.com/",
                hasMainFrameError = true,
                hasInitialLoadFinished = true
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldReloadFullCurrentUrl(
                activeWebViewUrl = "https://metagram-wfbe.onrender.com/",
                hasMainFrameError = false,
                hasInitialLoadFinished = true
            )
        )
    }

    @Test
    fun `parses quoted json readiness result from evaluateJavascript`() {
        val ready = MetagramWebViewHealth.parseReadinessResult(
            "\"{\\\"ready\\\":true,\\\"hasRoot\\\":true,\\\"hasCss\\\":true,\\\"booting\\\":false}\""
        )
        assertTrue(ready.isReady)
        assertTrue(ready.hasRoot)
        assertTrue(ready.hasCss)
        assertFalse(ready.isBooting)

        val brokenCss = MetagramWebViewHealth.parseReadinessResult(
            "\"{\\\"ready\\\":false,\\\"hasRoot\\\":true,\\\"hasCss\\\":false,\\\"booting\\\":true}\""
        )
        assertFalse(brokenCss.isReady)
        assertTrue(brokenCss.hasRoot)
        assertFalse(brokenCss.hasCss)
        assertTrue(brokenCss.isBooting)
    }

    @Test
    fun `local shell fallback activates only for production shell urls within attempt limit`() {
        assertTrue(
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = "https://metagram-wfbe.onrender.com/",
                alreadyUsingLocalFallback = false,
                attempts = 0,
                maxAttempts = 2
            )
        )
        assertTrue(
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = "https://metagram-wfbe.onrender.com/?conversationId=abc",
                alreadyUsingLocalFallback = false,
                attempts = 1,
                maxAttempts = 2
            )
        )
        assertFalse(
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = "https://metagram-wfbe.onrender.com/",
                alreadyUsingLocalFallback = true,
                attempts = 0,
                maxAttempts = 2
            )
        )
        assertFalse(
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = "https://metagram-wfbe.onrender.com/",
                alreadyUsingLocalFallback = false,
                attempts = 2,
                maxAttempts = 2
            )
        )
        assertFalse(
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = "https://metagram-wfbe.onrender.com/google-auth.html",
                alreadyUsingLocalFallback = false,
                attempts = 0,
                maxAttempts = 2
            )
        )
        assertFalse(
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = "https://evil.example.com/",
                alreadyUsingLocalFallback = false,
                attempts = 0,
                maxAttempts = 2
            )
        )
    }

    @Test
    fun `detects admin vault urls and transient retry policy`() {
        assertTrue(MetagramWebViewHealth.isAdminPath("/vault-6388391842"))
        assertFalse(MetagramWebViewHealth.isAdminPath("/admin"))
        assertTrue(MetagramWebViewHealth.isAdminUrl("https://metagram-wfbe.onrender.com/vault-6388391842"))
        assertFalse(MetagramWebViewHealth.isAdminUrl("https://metagram-wfbe.onrender.com/"))
        assertFalse(MetagramWebViewHealth.isAdminUrl("https://evil.example.com/vault-6388391842"))

        assertTrue(MetagramWebViewHealth.isTransientAdminHttpStatus(408))
        assertTrue(MetagramWebViewHealth.isTransientAdminHttpStatus(429))
        assertTrue(MetagramWebViewHealth.isTransientAdminHttpStatus(502))
        assertTrue(MetagramWebViewHealth.isTransientAdminHttpStatus(503))
        assertFalse(MetagramWebViewHealth.isTransientAdminHttpStatus(401))
        assertFalse(MetagramWebViewHealth.isTransientAdminHttpStatus(403))

        assertTrue(
            MetagramWebViewHealth.shouldAutoRetryAdminLoad(
                url = "https://metagram-wfbe.onrender.com/vault-6388391842",
                isOnline = true,
                attempts = 0,
                maxAttempts = 4
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldAutoRetryAdminLoad(
                url = "https://metagram-wfbe.onrender.com/vault-6388391842",
                isOnline = false,
                attempts = 0,
                maxAttempts = 4
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldAutoRetryAdminLoad(
                url = "https://metagram-wfbe.onrender.com/vault-6388391842",
                isOnline = true,
                attempts = 4,
                maxAttempts = 4
            )
        )
        assertFalse(
            MetagramWebViewHealth.shouldAutoRetryAdminLoad(
                url = "https://metagram-wfbe.onrender.com/",
                isOnline = true,
                attempts = 0,
                maxAttempts = 4
            )
        )

        assertEquals(1_500L, MetagramWebViewHealth.adminRetryDelayMs(0))
        assertEquals(3_000L, MetagramWebViewHealth.adminRetryDelayMs(1))
        assertEquals(6_000L, MetagramWebViewHealth.adminRetryDelayMs(2))
        assertEquals(10_000L, MetagramWebViewHealth.adminRetryDelayMs(3))
    }
}
