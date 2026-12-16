package com.calculator.app

import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MetagramUrlPolicyTest {

    @Test
    fun `production constants point strictly to https metagram origin`() {
        assertEquals("metagram-wfbe.onrender.com", MetagramUrlPolicy.PRODUCTION_HOST)
        assertEquals("https://metagram-wfbe.onrender.com", MetagramUrlPolicy.PRODUCTION_ORIGIN)
        assertEquals("https://metagram-wfbe.onrender.com/", MetagramUrlPolicy.PRODUCTION_HOME_URL)
    }

    @Test
    fun `isAllowedProductionUri returns false for null uri`() {
        assertFalse(MetagramUrlPolicy.isAllowedProductionUri(null))
        assertFalse(MetagramUrlPolicy.isAllowedOrigin(null))
        assertNull(MetagramUrlPolicy.sanitizeDeepLinkUri(null))
    }

    @Test
    fun `isBlockedScheme blocks null uri`() {
        assertTrue(MetagramUrlPolicy.isBlockedScheme(null))
    }

    @Test
    fun `isAllowedOAuthHost allows google oauth and metagram hosts only`() {
        assertTrue(MetagramUrlPolicy.isAllowedOAuthHost("accounts.google.com"))
        assertTrue(MetagramUrlPolicy.isAllowedOAuthHost("gds.google.com"))
        assertTrue(MetagramUrlPolicy.isAllowedOAuthHost("www.gstatic.com"))
        assertTrue(MetagramUrlPolicy.isAllowedOAuthHost("metagram-wfbe.onrender.com"))
        assertFalse(MetagramUrlPolicy.isAllowedOAuthHost("evil-google.com"))
        assertFalse(MetagramUrlPolicy.isAllowedOAuthHost("example.com"))
        assertFalse(MetagramUrlPolicy.isAllowedOAuthHost(null))
    }
}
