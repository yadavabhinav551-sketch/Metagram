package com.calculator.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import java.io.File

class MetagramApkInstallReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(
            PackageInstaller.EXTRA_STATUS,
            PackageInstaller.STATUS_FAILURE
        )
        val statusMessage = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()

        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                }
                if (confirmIntent != null && MetagramAppState.isForeground && !MetagramAppState.isCalculatorLocked) {
                    confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    try {
                        context.startActivity(confirmIntent)
                    } catch (error: Exception) {
                        notifyInstallResult(
                            context,
                            success = false,
                            message = error.localizedMessage ?: "Unable to open system installer."
                        )
                    }
                } else {
                    notifyInstallResult(
                        context,
                        success = false,
                        message = "Open Metagram after unlocking Calculator to finish installing the update."
                    )
                }
            }

            PackageInstaller.STATUS_SUCCESS -> {
                cleanupUpdateCache(context)
                notifyInstallResult(context, success = true, message = "Update installed.")
            }

            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                notifyInstallResult(context, success = false, message = "Update installation was canceled.")
            }

            else -> {
                notifyInstallResult(
                    context,
                    success = false,
                    message = statusMessage.ifBlank { "Package installation failed (status $status)." }
                )
            }
        }
    }

    private fun notifyInstallResult(context: Context, success: Boolean, message: String) {
        val resultIntent = Intent(ACTION_INSTALL_RESULT).apply {
            setPackage(context.packageName)
            putExtra(EXTRA_SUCCESS, success)
            putExtra(EXTRA_MESSAGE, message)
        }
        context.sendBroadcast(resultIntent)
    }

    private fun cleanupUpdateCache(context: Context) {
        try {
            File(context.cacheDir, "updates").deleteRecursively()
        } catch (_: Exception) {
        }
    }

    companion object {
        const val ACTION_INSTALL_RESULT = "com.calculator.app.ACTION_APK_INSTALL_RESULT"
        const val EXTRA_SUCCESS = "extra_install_success"
        const val EXTRA_MESSAGE = "extra_install_message"
    }
}
