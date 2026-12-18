package com.calculator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class MetagramLocalWebShellTest {

    @Test
    fun `resolves core shell paths cleanly`() {
        val root = MetagramLocalWebShell.resolveAssetForPath("/")
        assertNotNull(root)
        assertEquals("web_shell/index.html", root?.assetPath)
        assertEquals("text/html", root?.mimeType)

        val css = MetagramLocalWebShell.resolveAssetForPath("/styles.css")
        assertEquals("web_shell/styles.css", css?.assetPath)
        assertEquals("text/css", css?.mimeType)

        val js = MetagramLocalWebShell.resolveAssetForPath("/app.js")
        assertEquals("web_shell/app.js", js?.assetPath)
        assertEquals("application/javascript", js?.mimeType)

        val socketClient = MetagramLocalWebShell.resolveAssetForPath("/socket.io/socket.io.js")
        assertEquals("web_shell/socket.io/socket.io.js", socketClient?.assetPath)

        val icon = MetagramLocalWebShell.resolveAssetForPath("/icons/calculator-192.png")
        assertEquals("web_shell/icons/calculator-192.png", icon?.assetPath)
        assertEquals("image/png", icon?.mimeType)
        assertNull(icon?.encoding)
    }

    @Test
    fun `never intercepts api, uploads, socket polling, admin, or traversal paths`() {
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/api/me"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/api/conversations"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/uploads/photo.png"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/socket.io/"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/admin.html"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/vault-6388391842"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/google-auth.html"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/icons/../secret.png"))
        assertNull(MetagramLocalWebShell.resolveAssetForPath("/icons/sub/icon.png"))
    }
}
