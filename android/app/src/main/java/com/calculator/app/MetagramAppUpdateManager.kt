package com.calculator.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ClipData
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
import android.util.Log
import android.view.LayoutInflater
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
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
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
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
    private val prefs by lazy {
        activity.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    private val playAppUpdateManager: AppUpdateManager by lazy {
        AppUpdateManagerFactory.create(activity.applicationContext)
    }

    private var activeDialog: AlertDialog? = null
    private var progressBar: ProgressBar? = null
    private var progressText: TextView? = null
    private var currentDialogManifest: MetagramAppUpdatePolicy.DirectUpdateManifest? = null
    private var pendingMandatoryManifest: MetagramAppUpdatePolicy.DirectUpdateManifest? = null
    private var lastSuccessfulCheckMs: Long = 0L
    private var lastAttemptMs: Long = 0L
    private var startupRetryScheduled: Boolean = false
    private var isChecking: Boolean = false
    private var isDownloading: Boolean = false
    private val downloadCancelled = AtomicBoolean(false)

    private var pendingInstallApk: File? = null
    private var pendingInstallManifest: MetagramAppUpdatePolicy.DirectUpdateManifest? = null
    private var receiverRegistered = false

    private val startupRetryRunnable = Runnable {
        startupRetryScheduled = false
        if (!isCalculatorLocked() && isOnline() && !activity.isFinishing && !activity.isDestroyed) {
            checkForUpdates(force = true)
        }
    }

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
            val manifest = currentDialogManifest ?: pendingInstallManifest ?: pendingMandatoryManifest
            if (success) {
                pendingMandatoryManifest = null
                pendingInstallApk = null
                pendingInstallManifest = null
                clearDismissedOptionalVersion()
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
        // Clean up any stale dismissed version code once the installed build catches up or surpasses it.
        val dismissed = getDismissedOptionalVersion()
        if (dismissed != null && BuildConfig.VERSION_CODE.toLong() >= dismissed) {
            clearDismissedOptionalVersion()
        }
        ContextCompat.registerReceiver(
            activity,
            installResultReceiver,
            IntentFilter(MetagramApkInstallReceiver.ACTION_INSTALL_RESULT),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        receiverRegistered = true
    }

    fun unregister() {
        mainHandler.removeCallbacks(startupRetryRunnable)
        startupRetryScheduled = false
        downloadCancelled.set(true)
        isDownloading = false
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
        mainHandler.removeCallbacks(startupRetryRunnable)
        startupRetryScheduled = false
        downloadCancelled.set(true)
        isDownloading = false
        dismissCurrentDialog()
    }

    fun getInstalledVersionInfoJson(): String {
        return JSONObject().apply {
            put("applicationId", BuildConfig.APPLICATION_ID)
            put("versionName", BuildConfig.VERSION_NAME)
            put("versionCode", BuildConfig.VERSION_CODE)
        }.toString()
    }

    fun checkForUpdates(
        force: Boolean = false,
        ignoreOptionalDismissal: Boolean = false,
        userInitiated: Boolean = false
    ) {
        if (isCalculatorLocked()) return
        if (!isOnline()) {
            if (userInitiated) {
                mainHandler.post {
                    Toast.makeText(
                        activity,
                        R.string.app_update_check_failed,
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
            return
        }
        if (isDownloading) return

        // If a mandatory update is already known and not currently visible (e.g. user cancelled
        // the system installer or backed out of Settings), show it again right away.
        val knownMandatory = pendingMandatoryManifest
        if (knownMandatory != null && activeDialog?.isShowing != true && !force) {
            showUpdatePrompt(knownMandatory)
        }

        val now = System.currentTimeMillis()
        if (isChecking) return
        if (MetagramAppUpdatePolicy.shouldSkipCheck(
                nowMs = now,
                lastSuccessfulCheckMs = lastSuccessfulCheckMs,
                lastAttemptMs = lastAttemptMs,
                successCooldownMs = MIN_CHECK_INTERVAL_MS,
                failureCooldownMs = FAILURE_RETRY_COOLDOWN_MS,
                force = force || userInitiated,
                hasPendingMandatory = knownMandatory != null
            )
        ) {
            return
        }

        if (resolveInstalledChannel() == MetagramAppUpdatePolicy.UpdateChannel.PLAY_STORE) {
            lastAttemptMs = now
            lastSuccessfulCheckMs = now
            checkPlayStoreUpdate()
            return
        }

        lastAttemptMs = now
        isChecking = true
        backgroundExecutor.execute {
            try {
                val manifest = fetchDirectManifest()
                mainHandler.post {
                    isChecking = false
                    if (manifest != null) {
                        lastSuccessfulCheckMs = System.currentTimeMillis()
                        mainHandler.removeCallbacks(startupRetryRunnable)
                        startupRetryScheduled = false
                    } else if (!userInitiated && !startupRetryScheduled) {
                        scheduleStartupRetry()
                    }
                    if (isCalculatorLocked() || activity.isFinishing || activity.isDestroyed) return@post
                    if (manifest == null) {
                        if (userInitiated) {
                            Toast.makeText(
                                activity,
                                R.string.app_update_check_failed,
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                        return@post
                    }
                    handleDirectManifest(
                        manifest = manifest,
                        ignoreOptionalDismissal = ignoreOptionalDismissal,
                        userInitiated = userInitiated
                    )
                }
            } catch (err: Exception) {
                Log.w(TAG, "Direct update check failed: ${err.message}")
                mainHandler.post {
                    isChecking = false
                    if (userInitiated && !activity.isFinishing && !activity.isDestroyed) {
                        Toast.makeText(
                            activity,
                            R.string.app_update_check_failed,
                            Toast.LENGTH_SHORT
                        ).show()
                    } else if (!startupRetryScheduled) {
                        scheduleStartupRetry()
                    }
                }
            }
        }
    }

    private fun scheduleStartupRetry() {
        if (startupRetryScheduled || isCalculatorLocked()) return
        startupRetryScheduled = true
        mainHandler.postDelayed(startupRetryRunnable, STARTUP_RETRY_DELAY_MS)
    }

    private fun getDismissedOptionalVersion(): Long? {
        val value = prefs.getLong(KEY_DISMISSED_OPTIONAL_VERSION, -1L)
        return if (value > 0L) value else null
    }

    private fun saveDismissedOptionalVersion(versionCode: Long) {
        if (versionCode <= 0L) return
        prefs.edit().putLong(KEY_DISMISSED_OPTIONAL_VERSION, versionCode).apply()
    }

    private fun clearDismissedOptionalVersion() {
        prefs.edit().remove(KEY_DISMISSED_OPTIONAL_VERSION).apply()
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
            if (status !in 200..299) {
                Log.w(TAG, "Manifest endpoint returned HTTP $status")
                return null
            }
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
        } catch (err: Exception) {
            Log.w(TAG, "Failed to parse update manifest: ${err.message}")
            null
        }
    }

    private fun handleDirectManifest(
        manifest: MetagramAppUpdatePolicy.DirectUpdateManifest,
        ignoreOptionalDismissal: Boolean,
        userInitiated: Boolean
    ) {
        if (!manifest.enabled) {
            pendingMandatoryManifest = null
            dismissCurrentDialog()
            if (userInitiated) {
                Toast.makeText(
                    activity,
                    activity.getString(R.string.app_update_up_to_date, BuildConfig.VERSION_NAME),
                    Toast.LENGTH_SHORT
                ).show()
            }
            return
        }

        val dismissedVersion = if (ignoreOptionalDismissal) null else getDismissedOptionalVersion()
        if (manifest.versionCode > BuildConfig.VERSION_CODE.toLong() &&
            dismissedVersion != null &&
            manifest.versionCode > dismissedVersion
        ) {
            clearDismissedOptionalVersion()
        }

        val decision = MetagramAppUpdatePolicy.evaluateDirectUpdate(
            manifest = manifest,
            installedVersionCode = BuildConfig.VERSION_CODE.toLong(),
            installedPackageName = BuildConfig.APPLICATION_ID,
            dismissedOptionalVersionCode = if (ignoreOptionalDismissal) null else getDismissedOptionalVersion()
        )
        when (decision) {
            MetagramAppUpdatePolicy.DirectUpdateDecision.None -> {
                if (manifest.versionCode <= BuildConfig.VERSION_CODE.toLong()) {
                    pendingMandatoryManifest = null
                    clearDismissedOptionalVersion()
                    if (currentDialogManifest != null) dismissCurrentDialog()
                }
                if (userInitiated) {
                    Toast.makeText(
                        activity,
                        activity.getString(R.string.app_update_up_to_date, BuildConfig.VERSION_NAME),
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
            is MetagramAppUpdatePolicy.DirectUpdateDecision.Prompt -> {
                pendingMandatoryManifest = if (decision.manifest.mode == MetagramAppUpdatePolicy.UpdateMode.MANDATORY) {
                    decision.manifest
                } else {
                    null
                }
                showUpdatePrompt(decision.manifest)
            }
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
            activity.getString(R.string.app_update_mandatory_title)
        } else {
            activity.getString(R.string.app_update_optional_title)
        }

        val bodyBuilder = StringBuilder()
        bodyBuilder.append("New version: v${manifest.versionName} (build ${manifest.versionCode})")
        if (isMandatory) {
            bodyBuilder.append("\n\n").append(activity.getString(R.string.app_update_mandatory_notice))
        }
        val notes = manifest.notes.ifBlank {
            activity.getString(R.string.app_update_default_notes)
        }
        bodyBuilder.append("\n\n").append(notes)
        if (manifest.apkSizeBytes > 0L) {
            bodyBuilder.append("\n\nSize: ${formatMb(manifest.apkSizeBytes)}")
        }

        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(title)
            .setMessage(bodyBuilder.toString())
            .setCancelable(!isMandatory)
            .setPositiveButton(R.string.app_update_now) { _, _ ->
                startDirectDownloadAndInstall(manifest)
            }

        if (!isMandatory) {
            builder.setNegativeButton(R.string.app_update_later) { dialog, _ ->
                saveDismissedOptionalVersion(manifest.versionCode)
                dialog.dismiss()
            }
            builder.setOnCancelListener {
                saveDismissedOptionalVersion(manifest.versionCode)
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
                    mainHandler.post { isDownloading = false }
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
                    progressBar?.isIndeterminate = false
                    progressBar?.progress = 100
                    progressText?.setText(R.string.app_update_download_complete)
                    proceedToInstall(targetApk, manifest)
                }
            } catch (_: CertMismatchException) {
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
            val contentLength = activeConn.contentLengthLong
            val totalBytes = contentLength.takeIf { it > 0L } ?: expectedBytes
            val digest = MessageDigest.getInstance("SHA-256")
            val buffer = ByteArray(16 * 1024)
            var downloaded = 0L
            var lastReportedPct = -1
            var lastReportedBytes = 0L

            activeConn.inputStream.use { input ->
                FileOutputStream(destination).use { output ->
                    while (true) {
                        if (downloadCancelled.get()) break
                        val read = input.read(buffer)
                        if (read < 0) break
                        if (read == 0) continue
                        output.write(buffer, 0, read)
                        digest.update(buffer, 0, read)
                        downloaded += read

                        if (totalBytes > 0L) {
                            val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            if (pct != lastReportedPct || downloaded - lastReportedBytes >= 256 * 1024L) {
                                lastReportedPct = pct
                                lastReportedBytes = downloaded
                                val labelText = "${activity.getString(R.string.app_update_downloading)}\n" +
                                    "$pct% complete (${formatMb(downloaded)} / ${formatMb(totalBytes)})"
                                mainHandler.post {
                                    progressBar?.isIndeterminate = false
                                    progressBar?.progress = pct
                                    progressText?.text = labelText
                                }
                            }
                        } else if (downloaded - lastReportedBytes >= 128 * 1024L) {
                            lastReportedBytes = downloaded
                            val labelText = "${activity.getString(R.string.app_update_downloading)}\n" +
                                "${formatMb(downloaded)} downloaded"
                            mainHandler.post {
                                progressBar?.isIndeterminate = true
                                progressText?.text = labelText
                            }
                        }
                    }
                    output.fd.sync()
                }
            }

            if (!downloadCancelled.get()) {
                if (downloaded <= 0L) {
                    throw IOException("Downloaded update file is empty. Please retry.")
                }
                if (contentLength > 0L && downloaded < contentLength) {
                    throw IOException("Download was interrupted before completing. Please retry.")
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
        if (!apkFile.exists() || apkFile.length() < 4L) {
            throw SecurityException("Downloaded file is not a valid APK.")
        }
        val header = ByteArray(4)
        FileInputStream(apkFile).use { input ->
            if (input.read(header) < 4 || !MetagramAppUpdatePolicy.hasApkZipHeader(header)) {
                throw SecurityException("Downloaded file is not a valid APK archive.")
            }
        }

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
        if (!MetagramAppUpdatePolicy.isValidVersionForInstall(
                archiveVersionCode = archiveVersionCode,
                manifestVersionCode = manifest.versionCode,
                installedVersionCode = BuildConfig.VERSION_CODE.toLong()
            )
        ) {
            throw SecurityException("APK version is older or does not match the release manifest.")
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
            } else {
                val list = mutableListOf<android.content.pm.Signature>()
                signingInfo.apkContentsSigners?.let { list.addAll(it) }
                signingInfo.signingCertificateHistory?.let { list.addAll(it) }
                list.toTypedArray()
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
        }.distinct()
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
                        saveDismissedOptionalVersion(manifest.versionCode)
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
                clipData = ClipData.newUri(activity.contentResolver, "APK", apkUri)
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

        val title = if (isMandatory) {
            activity.getString(R.string.app_update_mandatory_title)
        } else {
            activity.getString(R.string.app_update_optional_title)
        }

        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(title)
            .setView(view)
            .setCancelable(false)

        if (!isMandatory) {
            builder.setNegativeButton(R.string.app_update_cancel) { dialog, _ ->
                downloadCancelled.set(true)
                isDownloading = false
                saveDismissedOptionalVersion(manifest.versionCode)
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
                    activity.getString(R.string.app_update_mandatory_title)
                } else {
                    activity.getString(R.string.app_update_optional_title)
                }
            )
            .setMessage(errorMessage)
            .setCancelable(!isMandatory)
            .setPositiveButton(R.string.app_update_retry) { _, _ ->
                startDirectDownloadAndInstall(manifest)
            }
        if (!isMandatory) {
            builder.setNegativeButton(R.string.app_update_later) { dialog, _ ->
                saveDismissedOptionalVersion(manifest.versionCode)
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
                if (!isMandatory) saveDismissedOptionalVersion(manifest.versionCode)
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

    fun shareLatestVerifiedApk() {
        if (isCalculatorLocked()) return
        if (!isOnline()) {
            mainHandler.post {
                Toast.makeText(activity, R.string.app_update_check_failed, Toast.LENGTH_SHORT).show()
            }
            return
        }
        mainHandler.post {
            Toast.makeText(activity, "Preparing latest APK for sharing...", Toast.LENGTH_SHORT).show()
        }
        backgroundExecutor.execute {
            try {
                val manifest = fetchDirectManifest()
                if (manifest == null || !manifest.enabled || manifest.apkUrl.isBlank()) {
                    mainHandler.post {
                        Toast.makeText(activity, "No published APK available to share.", Toast.LENGTH_SHORT).show()
                    }
                    return@execute
                }

                val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val safeFileName = MetagramAppUpdatePolicy.sanitizeApkFileName(
                    manifest.apkFileName,
                    manifest.versionCode
                )
                val targetApk = File(updatesDir, safeFileName)
                val partApk = File(updatesDir, "$safeFileName.part")

                var needsDownload = true
                if (targetApk.exists() && targetApk.length() > 4L) {
                    try {
                        val header = ByteArray(4)
                        FileInputStream(targetApk).use { input ->
                            if (input.read(header) == 4 && MetagramAppUpdatePolicy.hasApkZipHeader(header)) {
                                val computed = calculateFileSha256(targetApk)
                                if (computed.equals(manifest.apkSha256, ignoreCase = true)) {
                                    needsDownload = false
                                }
                            }
                        }
                    } catch (_: Exception) {
                        needsDownload = true
                    }
                }

                if (needsDownload) {
                    if (partApk.exists()) partApk.delete()
                    val computedSha = downloadApkWithVerifiedRedirects(
                        initialUrl = manifest.apkUrl,
                        destination = partApk,
                        expectedBytes = manifest.apkSizeBytes
                    )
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
                }

                val apkUri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    targetApk
                )

                mainHandler.post {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/vnd.android.package-archive"
                        putExtra(Intent.EXTRA_STREAM, apkUri)
                        putExtra(Intent.EXTRA_TEXT, "Download and install the latest Metagram app.")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        activity.startActivity(Intent.createChooser(shareIntent, "Share Metagram APK"))
                    } catch (e: Exception) {
                        Toast.makeText(activity, "Unable to share APK: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
                    }
                }
            } catch (err: Exception) {
                Log.w(TAG, "Failed to prepare APK for sharing: ${err.message}")
                mainHandler.post {
                    Toast.makeText(activity, "Failed to share APK: ${err.localizedMessage ?: "Unknown error"}", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun calculateFileSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buffer = ByteArray(16 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                if (read > 0) digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(Locale.US, it) }
    }

    private class CertMismatchException : SecurityException("Installed package certificate mismatch.")

    companion object {
        private const val TAG = "MetagramAppUpdate"
        private const val PREFS_NAME = "metagram_app_update_prefs"
        private const val KEY_DISMISSED_OPTIONAL_VERSION = "dismissed_optional_version_code"
        private const val MIN_CHECK_INTERVAL_MS = 60_000L
        private const val FAILURE_RETRY_COOLDOWN_MS = 5_000L
        private const val STARTUP_RETRY_DELAY_MS = 3_000L
        private const val CONNECT_TIMEOUT_MS = 10_000
        private const val READ_TIMEOUT_MS = 12_000
        private const val DOWNLOAD_READ_TIMEOUT_MS = 30_000
        private const val MAX_REDIRECTS = 6
    }
}
