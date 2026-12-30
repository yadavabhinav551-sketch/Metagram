package com.calculator.app

import android.Manifest
import android.app.DownloadManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.webkit.CookieManager
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

class MetagramDownloadHelper(
    private val context: Context,
    private val onDownloadFeedback: (message: String, openIntent: Intent?) -> Unit
) {
    private val downloadManager =
        context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    private val activeDownloads = mutableMapOf<Long, DownloadMeta>()
    private var receiverRegistered = false

    private data class DownloadMeta(
        val fileName: String,
        val mimeType: String?
    )

    private val completeReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val downloadId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (downloadId == -1L) return
            val meta = activeDownloads.remove(downloadId) ?: return
            handleDownloadCompleted(downloadId, meta)
        }
    }

    fun register() {
        if (receiverRegistered) return
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        ContextCompat.registerReceiver(
            context,
            completeReceiver,
            filter,
            ContextCompat.RECEIVER_EXPORTED
        )
        receiverRegistered = true
    }

    fun unregister() {
        if (!receiverRegistered) return
        try {
            context.unregisterReceiver(completeReceiver)
        } catch (_: IllegalArgumentException) {
        } finally {
            receiverRegistered = false
        }
    }

    fun enqueueDownload(
        url: String,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?
    ) {
        if (url.startsWith("data:image/", ignoreCase = true)) {
            if (handleDataUrlDownload(url, contentDisposition, mimeType)) {
                return
            }
        }

        val uri = Uri.parse(url)
        if (!MetagramUrlPolicy.isAllowedProductionUri(uri)) {
            onDownloadFeedback("Blocked download from untrusted source.", null)
            return
        }

        val guessedName = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val safeName = sanitizeFileName(guessedName)
        val resolvedMimeType = resolveMimeType(safeName, mimeType)

        try {
            val request = DownloadManager.Request(uri).apply {
                if (!resolvedMimeType.isNullOrBlank()) {
                    setMimeType(resolvedMimeType)
                }
                val cookies = CookieManager.getInstance().getCookie(url)
                if (!cookies.isNullOrBlank()) {
                    addRequestHeader("Cookie", cookies)
                }
                if (!userAgent.isNullOrBlank()) {
                    addRequestHeader("User-Agent", userAgent)
                }
                setTitle(safeName)
                setDescription(context.getString(R.string.app_name))
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)

                val canUsePublicDownloads = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ||
                    ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.WRITE_EXTERNAL_STORAGE
                    ) == PackageManager.PERMISSION_GRANTED

                if (canUsePublicDownloads) {
                    setDestinationInExternalPublicDir(
                        Environment.DIRECTORY_DOWNLOADS,
                        "Metagram/$safeName"
                    )
                } else {
                    setDestinationInExternalFilesDir(
                        context,
                        Environment.DIRECTORY_DOWNLOADS,
                        safeName
                    )
                }
            }

            val downloadId = downloadManager.enqueue(request)
            activeDownloads[downloadId] = DownloadMeta(safeName, resolvedMimeType)
            onDownloadFeedback(context.getString(R.string.download_started, safeName), null)
        } catch (_: Exception) {
            onDownloadFeedback(context.getString(R.string.download_failed, safeName), null)
        }
    }

    private fun handleDownloadCompleted(downloadId: Long, meta: DownloadMeta) {
        val query = DownloadManager.Query().setFilterById(downloadId)
        downloadManager.query(query)?.use { cursor ->
            if (!cursor.moveToFirst()) return
            val statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS)
            val status = if (statusIndex >= 0) cursor.getInt(statusIndex) else DownloadManager.STATUS_FAILED

            if (status == DownloadManager.STATUS_SUCCESSFUL) {
                val downloadedUri = downloadManager.getUriForDownloadedFile(downloadId)
                val mime = downloadManager.getMimeTypeForDownloadedFile(downloadId) ?: meta.mimeType ?: "*/*"
                val viewIntent = downloadedUri?.let { uri ->
                    Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(uri, mime)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                }
                val pendingIntent = viewIntent?.let {
                    PendingIntent.getActivity(
                        context,
                        downloadId.toInt(),
                        it,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                }
                MetagramNotificationHelper.showDownloadNotification(
                    context = context,
                    notificationId = (downloadId and 0x7FFFFFFF).toInt(),
                    title = context.getString(R.string.download_complete, meta.fileName),
                    contentText = context.getString(R.string.download_open),
                    contentIntent = pendingIntent
                )
                onDownloadFeedback(
                    context.getString(R.string.download_complete, meta.fileName),
                    viewIntent
                )
            } else {
                val reasonIndex = cursor.getColumnIndex(DownloadManager.COLUMN_REASON)
                val reasonCode = if (reasonIndex >= 0) cursor.getInt(reasonIndex) else -1
                val detailMessage = mapDownloadFailureReason(reasonCode)
                MetagramNotificationHelper.showDownloadNotification(
                    context = context,
                    notificationId = (downloadId and 0x7FFFFFFF).toInt(),
                    title = context.getString(R.string.download_failed, meta.fileName),
                    contentText = detailMessage,
                    contentIntent = null
                )
                onDownloadFeedback(
                    "${context.getString(R.string.download_failed, meta.fileName)} ($detailMessage)",
                    null
                )
            }
        }
    }

    private fun mapDownloadFailureReason(reasonCode: Int): String {
        return when (reasonCode) {
            DownloadManager.ERROR_INSUFFICIENT_SPACE -> "Not enough storage space"
            DownloadManager.ERROR_CANNOT_RESUME -> "Download interrupted and could not resume"
            DownloadManager.ERROR_DEVICE_NOT_FOUND -> "Storage device unavailable"
            DownloadManager.ERROR_FILE_ALREADY_EXISTS -> "Destination file already exists"
            DownloadManager.ERROR_TOO_MANY_REDIRECTS -> "Too many network redirects"
            DownloadManager.ERROR_HTTP_DATA_ERROR -> "Network connection error"
            DownloadManager.ERROR_UNHANDLED_HTTP_CODE -> "Server rejected download"
            in 400..599 -> "Server error ($reasonCode)"
            else -> "Check your connection and try again"
        }
    }

    fun openDownloadedIntent(intent: Intent, fileLabel: String = "file") {
        try {
            context.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            onDownloadFeedback(context.getString(R.string.download_no_app, fileLabel), null)
        }
    }

    private fun handleDataUrlDownload(
        url: String,
        contentDisposition: String?,
        mimeType: String?
    ): Boolean {
        if (!url.startsWith("data:image/", ignoreCase = true)) return false
        val commaIndex = url.indexOf(',')
        if (commaIndex <= 5) return false

        try {
            val header = url.substring(5, commaIndex)
            val payload = url.substring(commaIndex + 1)
            val headerParts = header.split(';')
            val headerMime = headerParts.firstOrNull()?.takeIf { it.contains('/') } ?: "image/png"
            val isBase64 = headerParts.any { it.equals("base64", ignoreCase = true) }

            val imageBytes = if (isBase64) {
                Base64.decode(payload, Base64.DEFAULT)
            } else {
                Uri.decode(payload).toByteArray(Charsets.UTF_8)
            }
            if (imageBytes.isEmpty()) return false

            val guessedName = URLUtil.guessFileName(url, contentDisposition, mimeType ?: headerMime)
            val ext = when (headerMime.lowercase()) {
                "image/png" -> ".png"
                "image/jpeg", "image/jpg" -> ".jpg"
                "image/webp" -> ".webp"
                "image/gif" -> ".gif"
                else -> ".png"
            }
            val safeName = if (guessedName.isNullOrBlank() || guessedName == "downloadfile.bin" || guessedName.endsWith(".bin")) {
                "Metagram-QR${ext}"
            } else {
                sanitizeFileName(guessedName)
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val contentValues = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                    put(MediaStore.MediaColumns.MIME_TYPE, headerMime)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Metagram")
                }
                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, contentValues)
                if (uri != null) {
                    resolver.openOutputStream(uri)?.use { stream ->
                        stream.write(imageBytes)
                        stream.flush()
                    }
                    onDownloadFeedback(context.getString(R.string.download_complete, safeName), null)
                    return true
                }
            }

            val downloadsDir = File(
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                "Metagram"
            )
            if (!downloadsDir.exists()) downloadsDir.mkdirs()
            val targetFile = File(downloadsDir, safeName)
            FileOutputStream(targetFile).use { stream ->
                stream.write(imageBytes)
                stream.flush()
            }
            onDownloadFeedback(context.getString(R.string.download_complete, safeName), null)
            return true
        } catch (e: Exception) {
            Log.e("MetagramDownloadHelper", "Failed to save data URL image download", e)
            onDownloadFeedback("Failed to save image download.", null)
            return true
        }
    }

    fun saveDataUrlDownload(
        rawFileName: String,
        declaredMimeType: String?,
        dataUrl: String
    ) {
        val commaIndex = dataUrl.indexOf(',')
        if (!dataUrl.startsWith("data:") || commaIndex <= 5) {
            onDownloadFeedback("Unsupported download format.", null)
            return
        }
        val header = dataUrl.substring(5, commaIndex)
        val payload = dataUrl.substring(commaIndex + 1)
        val headerParts = header.split(';')
        val headerMime = headerParts.firstOrNull()?.takeIf { it.contains('/') }
        val effectiveMime = resolveMimeType(rawFileName, declaredMimeType ?: headerMime) ?: "application/octet-stream"
        val isBase64 = headerParts.any { it.equals("base64", ignoreCase = true) }

        val bytes = try {
            if (isBase64) {
                Base64.decode(payload, Base64.DEFAULT)
            } else {
                Uri.decode(payload).toByteArray(Charsets.UTF_8)
            }
        } catch (_: Exception) {
            onDownloadFeedback("Could not decode downloaded file.", null)
            return
        }

        val cleanedBaseName = sanitizeFileName(rawFileName)
        val safeName = if (cleanedBaseName.contains('.')) {
            cleanedBaseName
        } else {
            val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(effectiveMime)
            if (!ext.isNullOrBlank()) "$cleanedBaseName.$ext" else cleanedBaseName
        }

        try {
            val savedUri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, effectiveMime)
                    put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Metagram")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                    resolver.openOutputStream(uri)?.use { it.write(bytes) }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                }
                uri
            } else {
                val canUsePublic = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE
                ) == PackageManager.PERMISSION_GRANTED
                val baseDir = if (canUsePublic) {
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                } else {
                    context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.cacheDir
                }
                val targetDir = File(baseDir, "Metagram").apply { mkdirs() }
                val outFile = File(targetDir, safeName)
                outFile.writeBytes(bytes)
                FileProvider.getUriForFile(context, "${BuildConfig.APPLICATION_ID}.fileprovider", outFile)
            }

            if (savedUri == null) {
                onDownloadFeedback(context.getString(R.string.download_failed, safeName), null)
                return
            }

            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(savedUri, effectiveMime)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val notifId = (System.currentTimeMillis() and 0x7FFFFFFF).toInt()
            val pendingIntent = PendingIntent.getActivity(
                context,
                notifId,
                viewIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            MetagramNotificationHelper.showDownloadNotification(
                context = context,
                notificationId = notifId,
                title = context.getString(R.string.download_complete, safeName),
                contentText = context.getString(R.string.download_open),
                contentIntent = pendingIntent
            )
            onDownloadFeedback(
                context.getString(R.string.download_complete, safeName),
                viewIntent
            )
        } catch (_: Exception) {
            onDownloadFeedback(context.getString(R.string.download_failed, safeName), null)
        }
    }

    private fun sanitizeFileName(rawName: String): String {
        val cleaned = rawName
            .replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_")
            .trim()
        return if (cleaned.isEmpty() || cleaned == "." || cleaned == "..") {
            "metagram_file_${System.currentTimeMillis()}"
        } else {
            cleaned
        }
    }

    private fun resolveMimeType(fileName: String, declaredMime: String?): String? {
        if (!declaredMime.isNullOrBlank() && declaredMime != "application/octet-stream") {
            return declaredMime
        }
        val ext = fileName.substringAfterLast('.', "").lowercase()
        return if (ext.isNotEmpty()) {
            MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: declaredMime
        } else {
            declaredMime
        }
    }
}
