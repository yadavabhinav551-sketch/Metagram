package com.calculator.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.LayoutInflater
import android.view.View
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.atomic.AtomicBoolean

class MetagramAppUpdateManager(
    private val activity: AppCompatActivity,
    private val backgroundExecutor: ExecutorService,
    private val mainHandler: Handler = Handler(Looper.getMainLooper()),
    private val isCalculatorLocked: () -> Boolean,
    private val isOnline: () -> Boolean,
    private val onOverlayVisibilityChanged: (Boolean) -> Unit
) {
    private val playAppUpdateManager: AppUpdateManager by lazy {
        AppUpdateManagerFactory.create(activity.applicationContext)
    }

    private var activeDialog: AlertDialog? = null
    private var progressBar: ProgressBar? = null
    private var progressText: TextView? = null
    private var currentDialogManifest: MetagramAppUpdatePolicy.DirectUpdateManifest? = null
    private var dismissedOptionalVersionCode: Long? = null
    private var lastCheckElapsedMs: Long = 0L
    private var isChecking: Boolean = false
    private var isDownloading: Boolean = false
    private val downloadCancelled = AtomicBoolean(false)

    private var pendingInstallApk: File? = null
    private var pendingInstallManifest: MetagramAppUpdatePolicy.DirectUpdateManifest? = null
    private var receiverRegistered = false

    private val playUpdateLauncher: ActivityResultLauncher<IntentSenderRequest> =
        activity.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { _ ->
            onOverlayVisibilityChanged(false)
        }

    private val unknownSourcesLauncher: ActivityResultLauncher<Intent> =
        activity.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { _ ->
            onOverlayVisibilityChanged(false)
            val apk = pendingInstallApk
            val manifest = pendingInstallManifest
            if (apk == null || manifest == null || !apk.exists()) return@registerForActivityResult
            if (isCalculatorLocked()) return@registerForActivityResult
            if (canInstallFromUnknownSources()) {
                pendingInstallApk = null
                pendingInstallManifest = null
                installVerifiedApk(apk, manifest)
            } else {
                showInstallFailureDialog(
                    manifest,
                    activity.getString(R.string.app_update_unknown_sources_message)
                )
            }
        }

    private val installResultReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != MetagramApkInstallReceiver.ACTION_INSTALL_RESULT) return
            val success = intent.getBooleanExtra(MetagramApkInstallReceiver.EXTRA_SUCCESS, false)
            val message = intent.getStringExtra(MetagramApkInstallReceiver.EXTRA_MESSAGE).orEmpty()
            val manifest = currentDialogManifest ?: pendingInstallManifest
            if (success) {
                dismissCurrentDialog()
                return
            }
            if (!isCalculatorLocked() && !activity.isFinishing && !activity.isDestroyed && manifest != null) {
                showInstallFailureDialog(
                    manifest,
                    message.ifBlank { "Update could not be installed." }
                )
            }
        }
    }

    fun register() {
        if (receiverRegistered) return
        ContextCompat.registerReceiver(
            activity,
            installResultReceiver,
            IntentFilter(MetagramApkInstallReceiver.ACTION_INSTALL_RESULT),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        receiverRegistered = true
    }

    fun unregister() {
        downloadCancelled.set(true)
        dismissCurrentDialog()
        if (!receiverRegistered) return
        try {
            activity.unregisterReceiver(installResultReceiver)
        } catch (_: IllegalArgumentException) {
        } finally {
            receiverRegistered = false
        }
    }

    fun onCalculatorLocked() {
        downloadCancelled.set(true)
        isDownloading = false
        dismissCurrentDialog()
    }

    fun checkForUpdates(force: Boolean = false) {
        if (isCalculatorLocked() || !isOnline()) return
        if (isDownloading) return
        val now = System.currentTimeMillis()
        if (!force && (isChecking || now - lastCheckElapsedMs < MIN_CHECK_INTERVAL_MS)) return

        if (resolveInstalledChannel() == MetagramAppUpdatePolicy.UpdateChannel.PLAY_STORE) {
            lastCheckElapsedMs = now
            checkPlayStoreUpdate()
            return
        }

        lastCheckElapsedMs = now
        isChecking = true
        backgroundExecutor.execute {
            try {
                val manifest = fetchDirectManifest()
                mainHandler.post {
                    isChecking = false
                    if (isCalculatorLocked() || activity.isFinishing || activity.isDestroyed) return@post
                    handleDirectManifest(manifest)
                }
            } catch (_: Exception) {
                mainHandler.post { isChecking = false }
            }
        }
    }

    private fun resolveInstalledChannel(): MetagramAppUpdatePolicy.UpdateChannel {
        val installer = try {
            val pm = activity.packageManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                pm.getInstallSourceInfo(activity.packageName).installingPackageName
            } else {
                @Suppress("DEPRECATION")
                pm.getInstallerPackageName(activity.packageName)
            }
        } catch (_: Exception) {
            null
        }
        return MetagramAppUpdatePolicy.resolveUpdateChannel(installer)
    }

    private fun checkPlayStoreUpdate() {
        try {
            playAppUpdateManager.appUpdateInfo
                .addOnSuccessListener { info ->
                    if (isCalculatorLocked() || activity.isFinishing || activity.isDestroyed) return@addOnSuccessListener
                    if (info.installStatus() == InstallStatus.DOWNLOADED) {
                        playAppUpdateManager.completeUpdate()
                        return@addOnSuccessListener
                    }
                    if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) {
                        val updateType = when {
                            info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE) -> AppUpdateType.IMMEDIATE
                            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> AppUpdateType.FLEXIBLE
                            else -> null
                        } ?: return@addOnSuccessListener
                        onOverlayVisibilityChanged(true)
                        try {
                            playAppUpdateManager.startUpdateFlowForResult(
                                info,
                                playUpdateLauncher,
                                AppUpdateOptions.newBuilder(updateType).build()
                            )
                        } catch (_: Exception) {
                            onOverlayVisibilityChanged(false)
                        }
                    }
                }
        } catch (_: Exception) {
        }
    }

    private fun fetchDirectManifest(): MetagramAppUpdatePolicy.DirectUpdateManifest? {
        val conn = (URL(MetagramAppUpdatePolicy.MANIFEST_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            useCaches = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Cache-Control", "no-store")
        }
        return try {
            val status = conn.responseCode
            if (status !in 200..299) return null
            val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            parseManifestJson(body)
        } finally {
            conn.disconnect()
        }
    }

    private fun parseManifestJson(raw: String): MetagramAppUpdatePolicy.DirectUpdateManifest? {
        return try {
            val json = JSONObject(raw)
            val enabled = json.optBoolean("enabled", false)
            if (!enabled) {
                return MetagramAppUpdatePolicy.DirectUpdateManifest(
                    enabled = false,
                    applicationId = json.optString("applicationId", ""),
                    versionCode = 0L,
                    versionName = "",
                    mode = MetagramAppUpdatePolicy.UpdateMode.OPTIONAL,
                    notes = "",
                    apkFileName = "",
                    apkUrl = "",
                    apkSha256 = "",
                    apkSizeBytes = 0L,
                    signingCertSha256 = "",
                    tagName = null,
                    releasedAt = null,
                    googlePlayEnabled = json.optBoolean("googlePlayEnabled", false)
                )
            }
            MetagramAppUpdatePolicy.DirectUpdateManifest(
                enabled = true,
                applicationId = json.optString("applicationId", "").trim(),
                versionCode = json.optLong("versionCode", 0L),
                versionName = json.optString("versionName", "").trim(),
                mode = MetagramAppUpdatePolicy.UpdateMode.fromWire(json.optString("mode", "optional")),
                notes = json.optString("notes", "").trim(),
                apkFileName = json.optString("apkFileName", "").trim(),
                apkUrl = json.optString("apkUrl", "").trim(),
                apkSha256 = MetagramAppUpdatePolicy.normalizeSha256Hex(json.optString("apkSha256", "")),
                apkSizeBytes = json.optLong("apkSizeBytes", 0L),
                signingCertSha256 = MetagramAppUpdatePolicy.normalizeSha256Hex(
                    json.optString("signingCertSha256", "")
                ),
                tagName = json.optString("tagName", "").trim().ifBlank { null },
                releasedAt = json.optString("releasedAt", "").trim().ifBlank { null },
                googlePlayEnabled = json.optBoolean("googlePlayEnabled", false)
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun handleDirectManifest(manifest: MetagramAppUpdatePolicy.DirectUpdateManifest?) {
        if (manifest != null && !manifest.enabled) {
            dismissCurrentDialog()
            return
        }
        val decision = MetagramAppUpdatePolicy.evaluateDirectUpdate(
            manifest = manifest,
            installedVersionCode = BuildConfig.VERSION_CODE.toLong(),
            installedPackageName = BuildConfig.APPLICATION_ID,
            dismissedOptionalVersionCode = dismissedOptionalVersionCode
        )
        when (decision) {
            MetagramAppUpdatePolicy.DirectUpdateDecision.None -> Unit
            is MetagramAppUpdatePolicy.DirectUpdateDecision.Prompt -> showUpdatePrompt(decision.manifest)
        }
    }

    private fun showUpdatePrompt(manifest: MetagramAppUpdatePolicy.DirectUpdateManifest) {
        if (isCalculatorLocked() || isDownloading || activity.isFinishing || activity.isDestroyed) return
        val existing = currentDialogManifest
        if (activeDialog?.isShowing == true &&
            existing?.versionCode == manifest.versionCode &&
            existing.mode == manifest.mode
        ) {
            return
        }

        dismissCurrentDialog()
        currentDialogManifest = manifest
        val isMandatory = manifest.mode == MetagramAppUpdatePolicy.UpdateMode.MANDATORY
        val title = if (isMandatory) {
            activity.getString(R.string.app_update_mandatory_title, manifest.versionName)
        } else {
            activity.getString(R.string.app_update_optional_title, manifest.versionName)
        }
        val sizeSuffix = if (manifest.apkSizeBytes > 0L) {
            "\n\nSize: ${formatMb(manifest.apkSizeBytes)}"
        } else {
            ""
        }
        val body = (manifest.notes.ifBlank {
            activity.getString(R.string.app_update_default_notes)
        }) + sizeSuffix

        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(title)
            .setMessage(body)
            .setCancelable(!isMandatory)
            .setPositiveButton(R.string.app_update_now) { _, _ ->
                startDirectDownloadAndInstall(manifest)
            }

        if (!isMandatory) {
            builder.setNegativeButton(R.string.app_update_later) { dialog, _ ->
                dismissedOptionalVersionCode = manifest.versionCode
                dialog.dismiss()
            }
            builder.setOnCancelListener {
                dismissedOptionalVersionCode = manifest.versionCode
                activeDialog = null
                currentDialogManifest = null
            }
        }

        val dialog = builder.create()
        dialog.setCanceledOnTouchOutside(!isMandatory)
        activeDialog = dialog
        dialog.show()
    }

    private fun startDirectDownloadAndInstall(manifest: MetagramAppUpdatePolicy.DirectUpdateManifest) {
        if (isCalculatorLocked() || isDownloading) return
        isDownloading = true
        downloadCancelled.set(false)
        showDownloadProgressDialog(manifest)

        backgroundExecutor.execute {
            val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
            val safeFileName = MetagramAppUpdatePolicy.sanitizeApkFileName(
                manifest.apkFileName,
                manifest.versionCode
            )
            val targetApk = File(updatesDir, safeFileName)
            val partApk = File(updatesDir, "$safeFileName.part")

            try {
                updatesDir.listFiles()?.forEach { existing ->
                    if (existing != targetApk && existing != partApk) {
                        existing.delete()
                    }
                }
                if (partApk.exists()) partApk.delete()

                val computedSha = downloadApkWithVerifiedRedirects(
                    initialUrl = manifest.apkUrl,
                    destination = partApk,
                    expectedBytes = manifest.apkSizeBytes
                )

                if (downloadCancelled.get()) {
                    partApk.delete()
                    return@execute
                }

                mainHandler.post {
                    progressBar?.isIndeterminate = true
                    progressText?.setText(R.string.app_update_verifying)
                }

                if (!computedSha.equals(manifest.apkSha256, ignoreCase = true)) {
                    partApk.delete()
                    throw SecurityException("Downloaded APK checksum mismatch.")
                }

                if (targetApk.exists()) targetApk.delete()
                if (!partApk.renameTo(targetApk)) {
                    partApk.copyTo(targetApk, overwrite = true)
                    partApk.delete()
                }

                verifyDownloadedApkArchive(targetApk, manifest)

                mainHandler.post {
                    isDownloading = false
                    if (isCalculatorLocked() || activity.isFinishing || activity.isDestroyed) return@post
                    progressText?.setText(R.string.app_update_installing)
                    proceedToInstall(targetApk, manifest)
                }
            } catch (error: CertMismatchException) {
                partApk.delete()
                targetApk.delete()
                mainHandler.post {
                    isDownloading = false
                    if (isCalculatorLocked() || activity.isFinishing || activity.isDestroyed) return@post
                    showCertificateMismatchDialog(manifest)
                }
            } catch (error: Exception) {
                partApk.delete()
                mainHandler.post {
                    isDownloading = false
                    if (downloadCancelled.get() || isCalculatorLocked() || activity.isFinishing || activity.isDestroyed) {
                        dismissCurrentDialog()
                        return@post
                    }
                    showInstallFailureDialog(
                        manifest,
                        error.localizedMessage ?: "Failed to download or verify update."
                    )
                }
            }
        }
    }

    private fun downloadApkWithVerifiedRedirects(
        initialUrl: String,
        destination: File,
        expectedBytes: Long
    ): String {
        var currentUrl = initialUrl
        var redirects = 0
        var conn: HttpURLConnection? = null

        while (true) {
            if (!MetagramAppUpdatePolicy.isAllowedApkDownloadUrl(currentUrl)) {
                throw SecurityException("Blocked untrusted download host.")
            }
            val nextConn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = DOWNLOAD_READ_TIMEOUT_MS
                setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*")
            }
            val code = nextConn.responseCode
            if (code in setOf(
                    HttpURLConnection.HTTP_MOVED_PERM,
                    HttpURLConnection.HTTP_MOVED_TEMP,
                    HttpURLConnection.HTTP_SEE_OTHER,
                    307,
                    308
                )
            ) {
                val location = nextConn.getHeaderField("Location").orEmpty().trim()
                nextConn.disconnect()
                if (location.isEmpty() || redirects >= MAX_REDIRECTS) {
                    throw IllegalStateException("Too many redirects while downloading update.")
                }
                currentUrl = URI(currentUrl).resolve(location).toString()
                redirects += 1
                continue
            }
            if (code !in 200..299) {
                nextConn.disconnect()
                throw IllegalStateException("Update server returned HTTP $code.")
            }
            conn = nextConn
            break
        }

        val activeConn = conn ?: throw IllegalStateException("Failed to connect for update download.")
        return try {
            val totalBytes = activeConn.contentLengthLong.takeIf { it > 0L } ?: expectedBytes
            val digest = MessageDigest.getInstance("SHA-256")
            val buffer = ByteArray(16 * 1024)
            var downloaded = 0L
            var lastReportedPct = -1

            activeConn.inputStream.use { input ->
                FileOutputStream(destination).use { output ->
                    while (true) {
                        if (downloadCancelled.get()) break
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        digest.update(buffer, 0, read)
                        downloaded += read

                        if (totalBytes > 0L) {
                            val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            if (pct != lastReportedPct) {
                                lastReportedPct = pct
                                mainHandler.post {
                                    progressBar?.isIndeterminate = false
                                    progressBar?.progress = pct
                                    progressText?.text = activity.getString(R.string.app_update_downloading) +
                                        " ($pct%)"
                                }
                            }
                        }
                    }
                    output.fd.sync()
                }
            }

            digest.digest().joinToString("") { "%02x".format(Locale.US, it) }
        } finally {
            activeConn.disconnect()
        }
    }

    private fun verifyDownloadedApkArchive(
        apkFile: File,
        manifest: MetagramAppUpdatePolicy.DirectUpdateManifest
    ) {
        val pm = activity.packageManager
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        val archiveInfo = pm.getPackageArchiveInfo(apkFile.absolutePath, flags)
            ?: throw SecurityException("Unable to inspect downloaded APK package.")

        if (archiveInfo.packageName != BuildConfig.APPLICATION_ID) {
            throw SecurityException("APK package name mismatch (${archiveInfo.packageName}).")
        }
        val archiveVersionCode = PackageInfoCompat.getLongVersionCode(archiveInfo)
        if (archiveVersionCode != manifest.versionCode) {
            throw SecurityException("APK versionCode mismatch ($archiveVersionCode != ${manifest.versionCode}).")
        }

        val archiveCerts = extractCertSha256List(archiveInfo)
        if (MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256 !in archiveCerts) {
            throw SecurityException("Downloaded APK is not signed with the production release key.")
        }

        val installedInfo = try {
            pm.getPackageInfo(activity.packageName, flags)
        } catch (_: Exception) {
            null
        }
        val installedCerts = installedInfo?.let(::extractCertSha256List).orEmpty()
        if (!MetagramAppUpdatePolicy.canUpgradeInstalledPackageWithCert(
                installedCerts,
                MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256
            )
        ) {
            throw CertMismatchException()
        }
    }

    private fun extractCertSha256List(info: PackageInfo): List<String> {
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = info.signingInfo
            if (signingInfo == null) {
                emptyArray()
            } else if (signingInfo.hasMultipleSigners()) {
                signingInfo.apkContentsSigners
            } else {
                signingInfo.signingCertificateHistory
            }
        } else {
            @Suppress("DEPRECATION")
            info.signatures ?: emptyArray()
        }
        return signatures.mapNotNull { sig ->
            try {
                val digest = MessageDigest.getInstance("SHA-256").digest(sig.toByteArray())
                digest.joinToString("") { "%02x".format(Locale.US, it) }
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun proceedToInstall(
        apkFile: File,
        manifest: MetagramAppUpdatePolicy.DirectUpdateManifest
    ) {
        if (!canInstallFromUnknownSources()) {
            pendingInstallApk = apkFile
            pendingInstallManifest = manifest
            showUnknownSourcesPrompt(manifest)
            return
        }
        installVerifiedApk(apkFile, manifest)
    }

    private fun canInstallFromUnknownSources(): Boolean {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            activity.packageManager.canRequestPackageInstalls()
    }

    private fun showUnknownSourcesPrompt(manifest: MetagramAppUpdatePolicy.DirectUpdateManifest) {
        val isMandatory = manifest.mode == MetagramAppUpdatePolicy.UpdateMode.MANDATORY
        dismissCurrentDialog()
        currentDialogManifest = manifest
        val dialog = MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.app_update_unknown_sources_title)
            .setMessage(R.string.app_update_unknown_sources_message)
            .setCancelable(!isMandatory)
            .setPositiveButton(R.string.permission_open_settings) { _, _ ->
                onOverlayVisibilityChanged(true)
                val settingsIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")
                )
                try {
                    unknownSourcesLauncher.launch(settingsIntent)
                } catch (_: Exception) {
                    onOverlayVisibilityChanged(false)
                }
            }
            .apply {
                if (!isMandatory) {
                    setNegativeButton(R.string.app_update_later) { d, _ ->
                        dismissedOptionalVersionCode = manifest.versionCode
                        pendingInstallApk = null
                        pendingInstallManifest = null
                        d.dismiss()
                    }
                }
            }
            .create()
        dialog.setCanceledOnTouchOutside(!isMandatory)
        activeDialog = dialog
        dialog.show()
    }

    private fun installVerifiedApk(
        apkFile: File,
        manifest: MetagramAppUpdatePolicy.DirectUpdateManifest
    ) {
        pendingInstallApk = apkFile
        pendingInstallManifest = manifest
        try {
            val packageInstaller = activity.packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL
            ).apply {
                setAppPackageName(BuildConfig.APPLICATION_ID)
            }
            val sessionId = packageInstaller.createSession(params)
            val session = packageInstaller.openSession(sessionId)
            session.use { activeSession ->
                apkFile.inputStream().use { input ->
                    activeSession.openWrite("metagram_update.apk", 0, apkFile.length()).use { out ->
                        input.copyTo(out)
                        activeSession.fsync(out)
                    }
                }
                val receiverIntent = Intent(activity, MetagramApkInstallReceiver::class.java).apply {
                    setPackage(activity.packageName)
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
                val callbackIntent = PendingIntent.getBroadcast(
                    activity,
                    sessionId,
                    receiverIntent,
                    flags
                )
                activeSession.commit(callbackIntent.intentSender)
            }
        } catch (_: Exception) {
            fallbackFileProviderInstall(apkFile, manifest)
        }
    }

    private fun fallbackFileProviderInstall(
        apkFile: File,
        manifest: MetagramAppUpdatePolicy.DirectUpdateManifest
    ) {
        try {
            val apkUri = FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            onOverlayVisibilityChanged(true)
            activity.startActivity(installIntent)
            dismissCurrentDialog()
        } catch (error: Exception) {
            onOverlayVisibilityChanged(false)
            showInstallFailureDialog(
                manifest,
                error.localizedMessage ?: "Unable to launch package installer."
            )
        }
    }

    private fun showDownloadProgressDialog(manifest: MetagramAppUpdatePolicy.DirectUpdateManifest) {
        val isMandatory = manifest.mode == MetagramAppUpdatePolicy.UpdateMode.MANDATORY
        dismissCurrentDialog()
        currentDialogManifest = manifest
        val view = LayoutInflater.from(activity).inflate(R.layout.dialog_app_update_progress, null)
        val bar = view.findViewById<ProgressBar>(R.id.appUpdateProgressBar)
        val label = view.findViewById<TextView>(R.id.appUpdateProgressText)
        bar.isIndeterminate = manifest.apkSizeBytes <= 0L
        bar.max = 100
        label.setText(R.string.app_update_downloading)
        progressBar = bar
        progressText = label

        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(activity.getString(R.string.app_update_optional_title, manifest.versionName))
            .setView(view)
            .setCancelable(false)

        if (!isMandatory) {
            builder.setNegativeButton(R.string.app_update_cancel) { dialog, _ ->
                downloadCancelled.set(true)
                isDownloading = false
                dismissedOptionalVersionCode = manifest.versionCode
                dialog.dismiss()
            }
        }

        val dialog = builder.create()
        dialog.setCanceledOnTouchOutside(false)
        activeDialog = dialog
        dialog.show()
    }

    private fun showInstallFailureDialog(
        manifest: MetagramAppUpdatePolicy.DirectUpdateManifest,
        errorMessage: String
    ) {
        val isMandatory = manifest.mode == MetagramAppUpdatePolicy.UpdateMode.MANDATORY
        dismissCurrentDialog()
        currentDialogManifest = manifest
        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(
                if (isMandatory) {
                    activity.getString(R.string.app_update_mandatory_title, manifest.versionName)
                } else {
                    activity.getString(R.string.app_update_optional_title, manifest.versionName)
                }
            )
            .setMessage(errorMessage)
            .setCancelable(!isMandatory)
            .setPositiveButton(R.string.app_update_retry) { _, _ ->
                startDirectDownloadAndInstall(manifest)
            }
        if (!isMandatory) {
            builder.setNegativeButton(R.string.app_update_later) { dialog, _ ->
                dismissedOptionalVersionCode = manifest.versionCode
                dialog.dismiss()
            }
        }
        val dialog = builder.create()
        dialog.setCanceledOnTouchOutside(!isMandatory)
        activeDialog = dialog
        dialog.show()
    }

    private fun showCertificateMismatchDialog(manifest: MetagramAppUpdatePolicy.DirectUpdateManifest) {
        val isMandatory = manifest.mode == MetagramAppUpdatePolicy.UpdateMode.MANDATORY
        dismissCurrentDialog()
        currentDialogManifest = manifest
        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.app_update_cert_mismatch_title)
            .setMessage(R.string.app_update_cert_mismatch_message)
            .setCancelable(!isMandatory)
            .setPositiveButton(R.string.permission_not_now) { dialog, _ ->
                if (!isMandatory) dismissedOptionalVersionCode = manifest.versionCode
                dialog.dismiss()
            }
        val dialog = builder.create()
        dialog.setCanceledOnTouchOutside(!isMandatory)
        activeDialog = dialog
        dialog.show()
    }

    private fun dismissCurrentDialog() {
        try {
            activeDialog?.dismiss()
        } catch (_: Exception) {
        } finally {
            activeDialog = null
            progressBar = null
            progressText = null
            currentDialogManifest = null
        }
    }

    private fun formatMb(bytes: Long): String {
        val mb = bytes / (1024.0 * 1024.0)
        return String.format(Locale.US, "%.1f MB", mb)
    }

    private class CertMismatchException : SecurityException("Installed package certificate mismatch.")

    companion object {
        private const val MIN_CHECK_INTERVAL_MS = 15_000L
        private const val CONNECT_TIMEOUT_MS = 10_000
        private const val READ_TIMEOUT_MS = 12_000
        private const val DOWNLOAD_READ_TIMEOUT_MS = 30_000
        private const val MAX_REDIRECTS = 6
    }
}
