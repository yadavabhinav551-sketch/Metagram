package com.calculator.app

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.InputStream

object MetagramLocalWebShell {
    private const val SHELL_ASSET_DIR = "web_shell"
    private val ICON_FILENAME_REGEX = Regex("^[a-zA-Z0-9._-]+\\.png$")

    data class LocalShellAsset(
        val assetPath: String,
        val mimeType: String,
        val encoding: String?
    )

    fun resolveAsset(uri: Uri?): LocalShellAsset? {
        if (!MetagramUrlPolicy.isAllowedProductionUri(uri)) return null
        val path = uri?.path?.trim().orEmpty()
        return resolveAssetForPath(path)
    }

    fun resolveAssetForPath(rawPath: String?): LocalShellAsset? {
        val path = rawPath?.trim().orEmpty().ifEmpty { "/" }
        return when (path) {
            "/", "/index.html" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/index.html",
                mimeType = "text/html",
                encoding = "UTF-8"
            )
            "/styles.css" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/styles.css",
                mimeType = "text/css",
                encoding = "UTF-8"
            )
            "/app.js" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/app.js",
                mimeType = "application/javascript",
                encoding = "UTF-8"
            )
            "/socket.io/socket.io.js" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/socket.io/socket.io.js",
                mimeType = "application/javascript",
                encoding = "UTF-8"
            )
            "/manifest.json" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/manifest.json",
                mimeType = "application/manifest+json",
                encoding = "UTF-8"
            )
            "/icon.svg" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/icon.svg",
                mimeType = "image/svg+xml",
                encoding = "UTF-8"
            )
            "/offline.html" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/offline.html",
                mimeType = "text/html",
                encoding = "UTF-8"
            )
            "/service-worker.js" -> LocalShellAsset(
                assetPath = "$SHELL_ASSET_DIR/service-worker.js",
                mimeType = "application/javascript",
                encoding = "UTF-8"
            )
            else -> {
                if (path.startsWith("/icons/")) {
                    val fileName = path.removePrefix("/icons/")
                    if (ICON_FILENAME_REGEX.matches(fileName)) {
                        LocalShellAsset(
                            assetPath = "$SHELL_ASSET_DIR/icons/$fileName",
                            mimeType = "image/png",
                            encoding = null
                        )
                    } else {
                        null
                    }
                } else {
                    null
                }
            }
        }
    }

    fun openAssetResponse(
        assets: AssetManager,
        uri: Uri?,
        method: String? = "GET"
    ): WebResourceResponse? {
        if (!method.equals("GET", ignoreCase = true) && !method.isNullOrBlank()) return null
        val descriptor = resolveAsset(uri) ?: return null
        val stream: InputStream = try {
            assets.open(descriptor.assetPath)
        } catch (_: Exception) {
            return null
        }
        return WebResourceResponse(
            descriptor.mimeType,
            descriptor.encoding,
            200,
            "OK",
            mapOf(
                "Cache-Control" to "no-store",
                "X-Content-Type-Options" to "nosniff"
            ),
            stream
        )
    }
}
