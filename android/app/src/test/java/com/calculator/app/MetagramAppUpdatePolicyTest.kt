package com.calculator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MetagramAppUpdatePolicyTest {

    private fun validManifest(
        enabled: Boolean = true,
        applicationId: String = MetagramAppUpdatePolicy.EXPECTED_APP_ID,
        versionCode: Long = 5L,
        versionName: String = "1.0.4",
        mode: MetagramAppUpdatePolicy.UpdateMode = MetagramAppUpdatePolicy.UpdateMode.OPTIONAL,
        apkUrl: String = "https://github.com/yadavabhinav551-sketch/Metagram/releases/download/android-v1.0.4-b5/Metagram-v1.0.4-b5.apk",
        apkSha256: String = "a".repeat(64),
        signingCertSha256: String = MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256
    ): MetagramAppUpdatePolicy.DirectUpdateManifest {
        return MetagramAppUpdatePolicy.DirectUpdateManifest(
            enabled = enabled,
            applicationId = applicationId,
            versionCode = versionCode,
            versionName = versionName,
            mode = mode,
            notes = "Stability fixes",
            apkFileName = "Metagram-v1.0.4-b5.apk",
            apkUrl = apkUrl,
            apkSha256 = apkSha256,
            apkSizeBytes = 12_345_678L,
            signingCertSha256 = signingCertSha256,
            tagName = "android-v1.0.4-b5",
            releasedAt = "2026-12-18T12:00:00Z",
            googlePlayEnabled = false
        )
    }

    @Test
    fun `resolves update channel strictly by installer package`() {
        assertEquals(
            MetagramAppUpdatePolicy.UpdateChannel.PLAY_STORE,
            MetagramAppUpdatePolicy.resolveUpdateChannel("com.android.vending")
        )
        assertEquals(
            MetagramAppUpdatePolicy.UpdateChannel.DIRECT_APK,
            MetagramAppUpdatePolicy.resolveUpdateChannel(null)
        )
        assertEquals(
            MetagramAppUpdatePolicy.UpdateChannel.DIRECT_APK,
            MetagramAppUpdatePolicy.resolveUpdateChannel("com.google.android.packageinstaller")
        )
    }

    @Test
    fun `allows only expected https release download hosts`() {
        assertTrue(
            MetagramAppUpdatePolicy.isAllowedApkDownloadUrl(
                "https://github.com/yadavabhinav551-sketch/Metagram/releases/download/tag/app.apk"
            )
        )
        assertTrue(
            MetagramAppUpdatePolicy.isAllowedApkDownloadUrl(
                "https://objects.githubusercontent.com/github-production-release-asset/12345"
            )
        )
        assertTrue(
            MetagramAppUpdatePolicy.isAllowedApkDownloadUrl(
                "https://release-assets.githubusercontent.com/asset.apk"
            )
        )
        assertFalse(MetagramAppUpdatePolicy.isAllowedApkDownloadUrl("http://github.com/app.apk"))
        assertFalse(MetagramAppUpdatePolicy.isAllowedApkDownloadUrl("https://evil.example.com/app.apk"))
        assertFalse(MetagramAppUpdatePolicy.isAllowedApkDownloadUrl("https://user@github.com/app.apk"))
        assertFalse(MetagramAppUpdatePolicy.isAllowedApkDownloadUrl("https://github.com/a/../b.apk"))
    }

    @Test
    fun `prompts optional update when newer and not dismissed`() {
        val manifest = validManifest(mode = MetagramAppUpdatePolicy.UpdateMode.OPTIONAL)
        val decision = MetagramAppUpdatePolicy.evaluateDirectUpdate(
            manifest = manifest,
            installedVersionCode = 2L,
            installedPackageName = MetagramAppUpdatePolicy.EXPECTED_APP_ID,
            dismissedOptionalVersionCode = null
        )
        assertTrue(decision is MetagramAppUpdatePolicy.DirectUpdateDecision.Prompt)
    }

    @Test
    fun `suppresses dismissed optional update but always prompts mandatory update`() {
        val optionalManifest = validManifest(mode = MetagramAppUpdatePolicy.UpdateMode.OPTIONAL)
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(
                manifest = optionalManifest,
                installedVersionCode = 2L,
                installedPackageName = MetagramAppUpdatePolicy.EXPECTED_APP_ID,
                dismissedOptionalVersionCode = 5L
            )
        )

        val mandatoryManifest = validManifest(mode = MetagramAppUpdatePolicy.UpdateMode.MANDATORY)
        assertTrue(
            MetagramAppUpdatePolicy.evaluateDirectUpdate(
                manifest = mandatoryManifest,
                installedVersionCode = 2L,
                installedPackageName = MetagramAppUpdatePolicy.EXPECTED_APP_ID,
                dismissedOptionalVersionCode = 5L
            ) is MetagramAppUpdatePolicy.DirectUpdateDecision.Prompt
        )
    }

    @Test
    fun `rejects disabled, downgraded, wrong package, bad cert, or untrusted url manifests`() {
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(validManifest(enabled = false), 1L, "com.calculator.app", null)
        )
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(validManifest(versionCode = 5L), 5L, "com.calculator.app", null)
        )
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(validManifest(applicationId = "com.other.app"), 1L, "com.calculator.app", null)
        )
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(validManifest(signingCertSha256 = "f".repeat(64)), 1L, "com.calculator.app", null)
        )
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(validManifest(apkSha256 = "bad"), 1L, "com.calculator.app", null)
        )
        assertEquals(
            MetagramAppUpdatePolicy.DirectUpdateDecision.None,
            MetagramAppUpdatePolicy.evaluateDirectUpdate(validManifest(apkUrl = "https://evil.test/app.apk"), 1L, "com.calculator.app", null)
        )
    }

    @Test
    fun `detects certificate compatibility between installed app and downloaded archive`() {
        assertTrue(
            MetagramAppUpdatePolicy.canUpgradeInstalledPackageWithCert(
                installedCertSha256s = listOf(MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256),
                archiveCertSha256s = listOf(MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256),
                manifestCertSha256 = MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256
            )
        )
        assertFalse(
            MetagramAppUpdatePolicy.canUpgradeInstalledPackageWithCert(
                installedCertSha256s = listOf("d6ed363c" + "0".repeat(56)),
                archiveCertSha256s = listOf("f".repeat(64)),
                manifestCertSha256 = "f".repeat(64)
            )
        )
        assertFalse(
            MetagramAppUpdatePolicy.canUpgradeInstalledPackageWithCert(
                installedCertSha256s = listOf(MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256),
                archiveCertSha256s = listOf("b".repeat(64)),
                manifestCertSha256 = MetagramAppUpdatePolicy.PRODUCTION_CERT_SHA256
            )
        )
    }
}
