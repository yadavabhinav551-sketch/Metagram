package com.calculator.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class MetagramBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
            return
        }
        if (MetagramNotificationService.shouldRun(context)) {
            Log.i(TAG, "Restoring notification stream after $action")
            MetagramNotificationService.syncServiceState(context)
        }
    }

    companion object {
        private const val TAG = "MetagramBootReceiver"
    }
}
