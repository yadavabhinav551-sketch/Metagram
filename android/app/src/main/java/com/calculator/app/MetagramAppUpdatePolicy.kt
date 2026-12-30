package com.calculator.app

import java.net.URI
import java.util.Locale

object MetagramAppUpdatePolicy {
    const val EXPECTED_APP_ID = "com.calculator.app"
    const val PRODUCTION_CERT_SHA256 =
        "807b4f7198e088aa30d3ab22286bcb0b810ba84427035c86f5dc179be34c362d"
    const val PLAY_STORE_INSTALLER = "com.android.vending"
    const val MANIFEST_URL = "${MetagramUrlPolicy.PRODUCTION_ORIGIN}/api/app-update/manifest"

    val ALLOWED_APK_HOSTS = setOf(
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        MetagramUrlPolicy.PRODUCTION_HOST
    )

    private val SHA256_HEX_REGEX = Regex("^[0-9a-f]{64}$")

    enum class UpdateChannel {
        PLAY_STORE,
        DIRECT_APK
    }

    enum class UpdateMode {
        OPTIONAL,
        MANDATORY;

        companion object {
            fun fromWire(value: String?): UpdateMode {
                return if (value?.trim()?.lowercase(Locale.US) == "mandatory") {
                    MANDATORY
                } else {
                    OPTIONAL
                }
            }
        }
    }

    data class DirectUpdateManifest(
        val enabled: Boolean,
        val applicationId: String,
        val versionCode: Long,
        val versionName: String,
        val mode: UpdateMode,
        val notes: String,
        val apkFileName: String,
        val apkUrl: String,
        val apkSha256: String,
        val apkSizeBytes: Long,
        val signingCertSha256: String,
        val tagName: String?,
        val releasedAt: String?,
        val googlePlayEnabled: Boolean
    )

    sealed class DirectUpdateDecision {
        data object None : DirectUpdateDecision()
        data class Prompt(val manifest: DirectUpdateManifest) : DirectUpdateDecision()
    }

    fun normalizeSha256Hex(raw: String?): String {
        return raw.orEmpty()
            .replace(":", "")
            .replace(" ", "")
            .trim()
            .lowercase(Locale.US)
    }

    fun isValidSha256Hex(raw: String?): Boolean {
        return SHA256_HEX_REGEX.matches(normalizeSha256Hex(raw))
    }

    fun resolveUpdateChannel(installerPackageName: String?): UpdateChannel {
        return if (installerPackageName?.trim()?.lowercase(Locale.US) == PLAY_STORE_INSTALLER) {
            UpdateChannel.PLAY_STORE
        } else {
            UpdateChannel.DIRECT_APK
        }
    }

    fun isAllowedApkDownloadUrl(rawUrl: String?): Boolean {
        val clean = rawUrl?.trim().orEmpty()
        if (clean.isEmpty() || clean.any { it.isWhitespace() }) return false
        return try {
            val uri = URI(clean)
            val scheme = uri.scheme?.lowercase(Locale.US) ?: return false
            val host = uri.host?.lowercase(Locale.US) ?: return false
            if (scheme != "https") return false
            if (!uri.userInfo.isNullOrEmpty()) return false
            if (uri.path.orEmpty().contains("..")) return false
            host in ALLOWED_APK_HOSTS
        } catch (_: Exception) {
            false
        }
    }

    fun evaluateDirectUpdate(
        manifest: DirectUpdateManifest?,
        installedVersionCode: Long,
        installedPackageName: String,
        dismissedOptionalVersionCode: Long?
    ): DirectUpdateDecision {
        if (manifest == null || !manifest.enabled) return DirectUpdateDecision.None
        if (manifest.applicationId != installedPackageName) return DirectUpdateDecision.None
        if (manifest.versionCode <= 0L || manifest.versionCode <= installedVersionCode) {
            return DirectUpdateDecision.None
        }
        if (manifest.versionName.isBlank()) return DirectUpdateDecision.None
        if (normalizeSha256Hex(manifest.signingCertSha256) != PRODUCTION_CERT_SHA256) {
            return DirectUpdateDecision.None
        }
        if (!isValidSha256Hex(manifest.apkSha256)) return DirectUpdateDecision.None
        if (!isAllowedApkDownloadUrl(manifest.apkUrl)) return DirectUpdateDecision.None
        if (manifest.mode == UpdateMode.OPTIONAL && dismissedOptionalVersionCode == manifest.versionCode) {
            return DirectUpdateDecision.None
        }
        return DirectUpdateDecision.Prompt(manifest)
    }

    fun canUpgradeInstalledPackageWithCert(
        installedCertSha256s: List<String>,
        archiveCertSha256s: List<String>,
        manifestCertSha256: String?
    ): Boolean {
        val normalizedManifest = normalizeSha256Hex(manifestCertSha256)
        val normalizedArchives = archiveCertSha256s.map(::normalizeSha256Hex).filter(::isValidSha256Hex)
        val normalizedInstalled = installedCertSha256s.map(::normalizeSha256Hex).filter(::isValidSha256Hex)

        if (normalizedArchives.isEmpty()) return false

        if (normalizedManifest.isNotEmpty() && normalizedManifest !in normalizedArchives) {
            return false
        }

        val isProductionSigned = PRODUCTION_CERT_SHA256 in normalizedArchives
        val isInstalledSignedMatch = normalizedInstalled.isNotEmpty() && normalizedInstalled.any { it in normalizedArchives }

        return isProductionSigned || isInstalledSignedMatch
    }

    fun isValidVersionForInstall(
        archiveVersionCode: Long,
        manifestVersionCode: Long,
        installedVersionCode: Long
    ): Boolean {
        return archiveVersionCode > 0L &&
            manifestVersionCode > 0L &&
            archiveVersionCode == manifestVersionCode &&
            archiveVersionCode > installedVersionCode
    }

    fun hasApkZipHeader(headerBytes: ByteArray?): Boolean {
        if (headerBytes == null || headerBytes.size < 4) return false
        return headerBytes[0] == 0x50.toByte() && // 'P'
            headerBytes[1] == 0x4B.toByte() && // 'K'
            headerBytes[2] == 0x03.toByte() &&
            headerBytes[3] == 0x04.toByte()
    }

    fun shouldSkipCheck(
        nowMs: Long,
        lastSuccessfulCheckMs: Long,
        lastAttemptMs: Long,
        successCooldownMs: Long,
        failureCooldownMs: Long,
        force: Boolean,
        hasPendingMandatory: Boolean
    ): Boolean {
        if (force || hasPendingMandatory) return false
        if (lastSuccessfulCheckMs > 0L && nowMs - lastSuccessfulCheckMs < successCooldownMs) {
            return true
        }
        if (lastAttemptMs > 0L && nowMs - lastAttemptMs < failureCooldownMs) {
            return true
        }
        return false
    }

    fun sanitizeApkFileName(rawName: String?, versionCode: Long): String {
        val candidate = rawName.orEmpty()
            .substringAfterLast('/')
            .substringAfterLast('\\')
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
            .trim('.')
        val ensured = if (candidate.endsWith(".apk", ignoreCase = true) && candidate.length > 4) {
            candidate
        } else {
            "Metagram-b$versionCode.apk"
        }
        return ensured
    }
}
