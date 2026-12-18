package com.calculator.app

import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.animation.ValueAnimator
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Outline
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class IncomingCallActivity : AppCompatActivity() {

    private lateinit var callTypeText: TextView
    private lateinit var callerNameText: TextView
    private lateinit var avatarInitialText: TextView
    private lateinit var avatarImageView: ImageView
    private lateinit var avatarFrame: View
    private lateinit var pulseOuterView: View
    private lateinit var acceptButton: ImageButton
    private lateinit var declineButton: ImageButton
    private lateinit var privacyNoteText: TextView

    private var conversationId: String = ""
    private var senderId: String = ""
    private var senderName: String = "Metagram"
    private var senderAvatarUrl: String = ""
    private var callType: String = "voice"
    private var pulseAnimator: ObjectAnimator? = null
    private var dismissReceiverRegistered = false
    private val avatarExecutor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "MetagramCallAvatarThread").apply { isDaemon = true }
    }

    private val callDismissReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val action = intent?.action ?: return
            if (action != MetagramCallActionReceiver.ACTION_DISMISS_INCOMING_CALL_UI &&
                action != MetagramCallActionReceiver.ACTION_SYNC_INCOMING_CALL
            ) {
                return
            }
            val targetConvId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID).orEmpty()
            val callAction = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION).orEmpty()
            if (action == MetagramCallActionReceiver.ACTION_SYNC_INCOMING_CALL &&
                callAction != "decline" &&
                callAction != "accept"
            ) {
                return
            }
            if (targetConvId.isBlank() || targetConvId == conversationId) {
                Log.i(TAG, "Closing IncomingCallActivity on broadcast (action=$action, conv=$targetConvId)")
                finishCleanly()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableLockScreenDisplay()
        setContentView(R.layout.activity_incoming_call)

        applyCallSystemBars()

        callTypeText = findViewById(R.id.incomingCallTypeText)
        callerNameText = findViewById(R.id.incomingCallCallerName)
        avatarInitialText = findViewById(R.id.incomingCallAvatarInitial)
        avatarImageView = findViewById(R.id.incomingCallAvatarImage)
        avatarFrame = findViewById(R.id.incomingCallAvatarFrame)
        pulseOuterView = findViewById(R.id.incomingCallPulseOuter)
        acceptButton = findViewById(R.id.incomingCallAcceptBtn)
        declineButton = findViewById(R.id.incomingCallDeclineBtn)
        privacyNoteText = findViewById(R.id.incomingCallPrivacyNote)

        avatarFrame.clipToOutline = true
        avatarFrame.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) {
                outline.setOval(0, 0, view.width, view.height)
            }
        }

        readExtrasFromIntent(intent)
        if (conversationId.isBlank()) {
            finishCleanly()
            return
        }
        visibleConversationId = conversationId
        bindCallUi()
        startPulseAnimation()
        registerDismissReceiver()

        acceptButton.setOnClickListener {
            onAcceptClicked()
        }
        declineButton.setOnClickListener {
            onDeclineClicked()
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                moveTaskToBack(true)
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readExtrasFromIntent(intent)
        if (conversationId.isBlank()) {
            finishCleanly()
            return
        }
        visibleConversationId = conversationId
        bindCallUi()
    }

    private fun readExtrasFromIntent(sourceIntent: Intent?) {
        conversationId = sourceIntent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID)?.trim().orEmpty()
        senderId = sourceIntent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID)?.trim().orEmpty()
        senderName = sourceIntent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME)?.trim().orEmpty()
            .ifBlank { "Metagram" }
        val rawAvatar = sourceIntent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_AVATAR)?.trim().orEmpty()
        senderAvatarUrl = MetagramPushTokenManager.resolveCallerAvatarUrl(
            context = applicationContext,
            senderId = senderId,
            conversationId = conversationId,
            payloadAvatar = rawAvatar
        )
        callType = if (sourceIntent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE).equals("video", ignoreCase = true)) {
            "video"
        } else {
            "voice"
        }
    }

    private fun bindCallUi() {
        val isVideo = callType == "video"
        callTypeText.setText(if (isVideo) R.string.call_incoming_video else R.string.call_incoming_voice)
        callerNameText.text = senderName
        avatarInitialText.text = computeCallerInitial(senderName)
        acceptButton.setImageResource(if (isVideo) R.drawable.ic_call_videocam else R.drawable.ic_call_accept)

        val hasPrivacyLock = MetagramPushTokenManager.hasPrivacyLockEnabledInCachedUser(applicationContext)
        privacyNoteText.visibility = if (hasPrivacyLock) View.VISIBLE else View.GONE

        avatarImageView.visibility = View.GONE
        avatarInitialText.visibility = View.VISIBLE
        if (senderAvatarUrl.isNotBlank()) {
            loadCallerAvatar(senderAvatarUrl)
        }
    }

    private fun loadCallerAvatar(avatarUrl: String) {
        val expectedConvId = conversationId
        val uri = runCatching { Uri.parse(avatarUrl) }.getOrNull() ?: return
        if (!MetagramUrlPolicy.isAllowedProductionUri(uri)) return

        avatarExecutor.execute {
            val bitmap = fetchBoundedAvatarBitmap(avatarUrl) ?: return@execute
            runOnUiThread {
                if (isFinishing || isDestroyed || conversationId != expectedConvId) {
                    bitmap.recycle()
                    return@runOnUiThread
                }
                avatarImageView.setImageBitmap(bitmap)
                avatarImageView.visibility = View.VISIBLE
                avatarInitialText.visibility = View.GONE
            }
        }
    }

    private fun fetchBoundedAvatarBitmap(avatarUrl: String): Bitmap? {
        var connection: HttpURLConnection? = null
        return try {
            connection = (URL(avatarUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 5_000
                readTimeout = 5_000
                val jwt = MetagramPushTokenManager.getStoredAuthToken(applicationContext)
                if (!jwt.isNullOrBlank()) {
                    setRequestProperty("Authorization", "Bearer $jwt")
                }
            }
            if (connection.responseCode !in 200..299) return null
            val bytes = connection.inputStream.use { it.readBytes() }
            if (bytes.isEmpty()) return null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            val maxDim = maxOf(bounds.outWidth, bounds.outHeight)
            var sampleSize = 1
            while (maxDim / sampleSize > 384) {
                sampleSize *= 2
            }
            val decodeOptions = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOptions)
        } catch (_: Throwable) {
            null
        } finally {
            connection?.disconnect()
        }
    }

    private fun onAcceptClicked() {
        acceptButton.isEnabled = false
        declineButton.isEnabled = false
        val convId = conversationId
        val fromId = senderId
        val fromName = senderName
        val type = callType

        MetagramNotificationHelper.dismissIncomingCallNotification(applicationContext, convId)

        val payload = MetagramPushPayload.fromMap(
            mapOf(
                "type" to "call_incoming",
                "conversationId" to convId,
                "senderId" to fromId,
                "senderName" to fromName,
                "callType" to type
            )
        )
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse(payload.buildIncomingCallUrl("accept"))
            putExtra(MetagramNotificationHelper.EXTRA_DEEP_LINK_URL, payload.buildIncomingCallUrl("accept"))
            putExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID, convId)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID, fromId)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME, fromName)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE, type)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION, "accept")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        startActivity(launchIntent)
        finishCleanly()
    }

    private fun onDeclineClicked() {
        acceptButton.isEnabled = false
        declineButton.isEnabled = false
        val convId = conversationId
        val fromId = senderId
        val fromName = senderName
        val type = callType

        MetagramNotificationHelper.dismissIncomingCallNotification(applicationContext, convId)

        val notifyActivityIntent = Intent(MetagramCallActionReceiver.ACTION_SYNC_INCOMING_CALL).apply {
            setPackage(packageName)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID, convId)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID, fromId)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME, fromName)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE, type)
            putExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION, "decline")
        }
        sendBroadcast(notifyActivityIntent)

        MetagramPushTokenManager.rejectIncomingCallInBackground(
            context = applicationContext,
            conversationId = convId,
            targetUserId = fromId
        ) {}
        finishCleanly()
    }

    private fun startPulseAnimation() {
        pulseAnimator?.cancel()
        val scaleX = PropertyValuesHolder.ofFloat(View.SCALE_X, 0.94f, 1.12f)
        val scaleY = PropertyValuesHolder.ofFloat(View.SCALE_Y, 0.94f, 1.12f)
        val alpha = PropertyValuesHolder.ofFloat(View.ALPHA, 0.78f, 0.16f)
        pulseAnimator = ObjectAnimator.ofPropertyValuesHolder(pulseOuterView, scaleX, scaleY, alpha).apply {
            duration = 1300L
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.RESTART
            interpolator = AccelerateDecelerateInterpolator()
            start()
        }
    }

    private fun enableLockScreenDisplay() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun applyCallSystemBars() {
        val barColor = Color.parseColor("#0B141A")
        @Suppress("DEPRECATION")
        window.statusBarColor = barColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = barColor
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    private fun registerDismissReceiver() {
        if (dismissReceiverRegistered) return
        val filter = IntentFilter().apply {
            addAction(MetagramCallActionReceiver.ACTION_DISMISS_INCOMING_CALL_UI)
            addAction(MetagramCallActionReceiver.ACTION_SYNC_INCOMING_CALL)
        }
        ContextCompat.registerReceiver(
            this,
            callDismissReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        dismissReceiverRegistered = true
    }

    private fun finishCleanly() {
        if (visibleConversationId == conversationId) {
            visibleConversationId = null
        }
        if (!isFinishing && !isDestroyed) {
            finish()
        }
    }

    override fun onDestroy() {
        if (visibleConversationId == conversationId) {
            visibleConversationId = null
        }
        pulseAnimator?.cancel()
        pulseAnimator = null
        if (dismissReceiverRegistered) {
            try {
                unregisterReceiver(callDismissReceiver)
            } catch (_: IllegalArgumentException) {
            } finally {
                dismissReceiverRegistered = false
            }
        }
        avatarExecutor.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "MetagramIncomingCallUI"
        @Volatile
        var visibleConversationId: String? = null
            private set

        internal fun computeCallerInitial(name: String?): String {
            val clean = name?.trim().orEmpty()
            val first = clean.firstOrNull { !it.isWhitespace() } ?: 'M'
            return first.uppercaseChar().toString()
        }

        fun createLaunchIntent(context: Context, payload: MetagramPushPayload): Intent {
            return Intent(context, IncomingCallActivity::class.java).apply {
                putExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID, payload.conversationId)
                putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID, payload.senderId)
                putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME, payload.senderName)
                putExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_AVATAR, payload.senderAvatar)
                putExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE, payload.callType)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
        }
    }
}
