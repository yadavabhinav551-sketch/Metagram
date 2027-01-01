package com.calculator.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.provider.ContactsContract
import android.provider.Settings
import android.util.Log
import android.util.Rational
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.RequiresApi
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.widget.TextViewCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.SafeBrowsingResponseCompat
import androidx.webkit.ServiceWorkerClientCompat
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import com.google.android.material.snackbar.Snackbar
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private data class SharedBrowserMediaItem(
        val file: File,
        val fileName: String,
        val mimeType: String,
        val kind: String
    )

    private lateinit var rootContainer: FrameLayout
    private lateinit var webViewContainer: FrameLayout
    private lateinit var calculatorOverlay: LinearLayout
    private lateinit var calcDisplayText: TextView
    private lateinit var calcHistoryText: TextView
    private lateinit var calcUnlockHint: TextView
    private lateinit var calcSciPanel: LinearLayout
    private lateinit var calcModeToggle: TextView
    private lateinit var loadingProgress: ProgressBar
    private lateinit var splashOverlay: LinearLayout
    private lateinit var splashTagline: TextView
    private lateinit var errorOverlay: LinearLayout
    private lateinit var errorTitle: TextView
    private lateinit var errorMessage: TextView
    private lateinit var retryButton: Button
    private lateinit var backToCalculatorButton: Button

    private val calculatorEngine = MetagramCalculatorEngine()
    private var isCalculatorLocked = true
    private var isScientificMode = false
    private var pendingUnlockCode: String? = null

    private var webView: WebView? = null
    private var popupDialog: Dialog? = null
    private var popupWebView: WebView? = null
    private var transparentVideoPoster: Bitmap? = null

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraUri: Uri? = null
    private var pendingVideoUri: Uri? = null
    private var pendingCameraAction: String = "photo"
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingContactsReply: JavaScriptReplyProxy? = null
    private var pendingFileChooserParams: WebChromeClient.FileChooserParams? = null
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var fullscreenContainer: FrameLayout? = null

    private lateinit var downloadHelper: MetagramDownloadHelper
    private lateinit var networkMonitor: MetagramNetworkMonitor
    private lateinit var audioHelper: MetagramAudioHelper
    private lateinit var appUpdateManager: MetagramAppUpdateManager

    private val backgroundExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private var currentUrl: String = MetagramUrlPolicy.PRODUCTION_HOME_URL
    @Volatile
    private var isMainFrameProductionOrigin = false
    @Volatile
    private var forceLocalShellFallback = false
    private var localShellFallbackAttempts = 0
    private var adminLoadRetryAttempts = 0
    private var adminRetryRunnable: Runnable? = null
    private var serviceWorkerClientConfigured = false
    private var hasInitialLoadFinished = false
    private var hasMainFrameError = false
    private var requestedNotificationPermissionThisSession = false
    private var callSyncReceiverRegistered = false
    @Volatile
    private var isVideoCallForPiP = false
    @Volatile
    private var isCallMutedForPiP = false
    @Volatile
    private var isCallCameraOffForPiP = false
    private var pipActionReceiverRegistered = false
    private val pipActionReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val action = intent?.action ?: return
            val jsAction = when (action) {
                ACTION_PIP_TOGGLE_MUTE -> "toggle_mute"
                ACTION_PIP_END_CALL -> "end_call"
                else -> return
            }
            mainHandler.post {
                val active = webView ?: return@post
                if (isWebViewOnProductionPage(active)) {
                    active.evaluateJavascript(
                        "window.__metagramCallPiPAction?.('$jsAction');",
                        null
                    )
                }
            }
        }
    }
    private lateinit var backPressedCallback: OnBackPressedCallback
    private val pendingNativeSharedMedia = ConcurrentHashMap<String, SharedBrowserMediaItem>()
    private var pendingBrowserSharePayload: JSONObject? = null
    private var pendingGoogleAuthFlow: String? = null
    private var pendingGoogleAuthState: String? = null
    private var pendingGoogleAuthViaCustomTab = false
    private var isFlushingGoogleAuthResult = false
    private var pendingGoogleAuthResultPayload: JSONObject? = null
    private val customTabRelayCheckRunnable = Runnable {
        checkCustomTabGoogleAuthRelayOrCancel()
    }
    private var screenCaptureCallbackRegistered = false
    private var lastScreenCaptureDispatchMs = 0L
    private var screenCaptureCallback: Any? = null

    private val callSyncReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != MetagramCallActionReceiver.ACTION_SYNC_INCOMING_CALL) return
            val conversationId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID).orEmpty()
            val senderId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID).orEmpty()
            val senderName = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME).orEmpty()
            val callType = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE).orEmpty()
            val callAction = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION).orEmpty()
            MetagramAppState.isInCall = false
            MetagramAppState.activeCallConversationId = null
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            updateLockScreenCallVisibility(false)
            if (conversationId.isNotBlank()) {
                MetagramNotificationHelper.dismissIncomingCallNotification(applicationContext, conversationId)
            } else {
                MetagramIncomingRingtoneController.stopAll(applicationContext)
            }
            audioHelper.abandonFocus()
            dispatchCallActionToWebView(conversationId, senderId, senderName, callType, callAction)
        }
    }

    private val splashSlowConnectionRunnable = Runnable {
        if (!hasInitialLoadFinished && !hasMainFrameError && splashOverlay.visibility == View.VISIBLE) {
            splashTagline.setText(R.string.splash_waking_up)
        }
    }

    private val remoteShellFallbackRunnable = Runnable {
        if (!hasInitialLoadFinished && !hasMainFrameError &&
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = currentUrl,
                alreadyUsingLocalFallback = forceLocalShellFallback,
                attempts = localShellFallbackAttempts,
                maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
            )
        ) {
            Log.i(TAG, "Remote shell taking longer than ${INITIAL_REMOTE_FALLBACK_MS}ms; switching to bundled offline shell")
            activateLocalShellFallbackAndLoad("initial_remote_timeout")
        }
    }

    private val unlockWaitFallbackRunnable = Runnable {
        if (!hasInitialLoadFinished && pendingUnlockCode != null &&
            MetagramWebViewHealth.canUseLocalShellFallback(
                url = currentUrl,
                alreadyUsingLocalFallback = forceLocalShellFallback,
                attempts = localShellFallbackAttempts,
                maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
            )
        ) {
            Log.i(TAG, "Unlock waiting on remote shell; switching to bundled offline shell")
            activateLocalShellFallbackAndLoad("unlock_wait_timeout")
        }
    }

    private val splashLoadTimeoutRunnable = Runnable {
        if (!hasInitialLoadFinished && !hasMainFrameError) {
            if (MetagramWebViewHealth.canUseLocalShellFallback(
                    url = currentUrl,
                    alreadyUsingLocalFallback = forceLocalShellFallback,
                    attempts = localShellFallbackAttempts,
                    maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                )
            ) {
                activateLocalShellFallbackAndLoad("splash_hard_timeout")
                return@Runnable
            }
            Log.w(TAG, "Initial WebView load timed out after ${SPLASH_HARD_TIMEOUT_MS}ms")
            if (!isCalculatorLocked || pendingUnlockCode != null) {
                showErrorOverlay(
                    title = getString(R.string.error_load_title),
                    message = getString(R.string.error_load_message)
                )
            } else {
                hasMainFrameError = true
            }
        }
    }

    private val offlineCheckRunnable = Runnable {
        if (!hasInitialLoadFinished && !networkMonitor.isOnline()) {
            if (MetagramWebViewHealth.canUseLocalShellFallback(
                    url = currentUrl,
                    alreadyUsingLocalFallback = forceLocalShellFallback,
                    attempts = localShellFallbackAttempts,
                    maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                )
            ) {
                activateLocalShellFallbackAndLoad("offline_check")
            }
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        setWebNativeOverlayOpen(false)
        if (granted) {
            MetagramNotificationService.syncServiceState(applicationContext)
        }
    }

    private val requestWebPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        setWebNativeOverlayOpen(false)
        val request = pendingWebPermissionRequest ?: return@registerForActivityResult
        pendingWebPermissionRequest = null

        val allGranted = request.resources.all { resource ->
            val permission = when (resource) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                else -> null
            }
            permission != null && (
                results[permission] == true ||
                    ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
                )
        }

        if (allGranted) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources) {
                audioHelper.requestCallOrVoiceFocus(
                    isCall = MetagramAppState.isInCall,
                    isVideoCall = PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources
                )
            }
            request.grant(request.resources)
        } else {
            request.deny()
            val deniedPermissions = request.resources.mapNotNull { resource ->
                when (resource) {
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                    else -> null
                }
            }.distinct()
            handlePermissionDenied(deniedPermissions)
        }
    }

    private val cameraCapturePermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            if (pendingCameraAction == "video") {
                launchVideoCapture()
            } else {
                launchCameraCapture()
            }
        } else {
            setWebNativeOverlayOpen(false)
            cancelFileChooser()
            handlePermissionDenied(listOf(Manifest.permission.CAMERA))
        }
    }

    private val takePictureLauncher = registerForActivityResult(
        object : ActivityResultContracts.TakePicture() {
            override fun createIntent(context: android.content.Context, input: Uri): Intent {
                return super.createIntent(context, input).apply {
                    clipData = android.content.ClipData.newRawUri("", input)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                }
            }
        }
    ) { success ->
        setWebNativeOverlayOpen(false)
        val callback = filePathCallback
        val captureUri = pendingCameraUri
        filePathCallback = null
        pendingCameraUri = null
        pendingFileChooserParams = null

        if (success && captureUri != null) {
            callback?.onReceiveValue(arrayOf(captureUri))
        } else {
            callback?.onReceiveValue(null)
        }
    }

    private val captureVideoLauncher = registerForActivityResult(
        object : ActivityResultContracts.CaptureVideo() {
            override fun createIntent(context: android.content.Context, input: Uri): Intent {
                return super.createIntent(context, input).apply {
                    clipData = android.content.ClipData.newRawUri("", input)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                }
            }
        }
    ) { success ->
        setWebNativeOverlayOpen(false)
        val callback = filePathCallback
        val captureUri = pendingVideoUri
        filePathCallback = null
        pendingVideoUri = null
        pendingFileChooserParams = null

        if (success && captureUri != null) {
            callback?.onReceiveValue(arrayOf(captureUri))
        } else {
            callback?.onReceiveValue(null)
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        setWebNativeOverlayOpen(false)
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        pendingFileChooserParams = null

        val results: Array<Uri>? = if (result.resultCode == RESULT_OK) {
            val intent = result.data
            when {
                intent?.clipData != null -> {
                    val clipData = intent.clipData!!
                    Array(clipData.itemCount) { index -> clipData.getItemAt(index).uri }
                }
                intent?.data != null -> arrayOf(intent.data!!)
                else -> null
            }
        } else {
            null
        }
        callback.onReceiveValue(results)
    }

    private val contactsPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            showDeviceContactPicker()
        } else {
            setWebNativeOverlayOpen(false)
            sendContactsResult("error", message = "Contacts permission was denied.")
            handlePermissionDenied(listOf(Manifest.permission.READ_CONTACTS))
        }
    }

    private val browserPlusLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { _ ->
        setWebNativeOverlayOpen(false)
    }

    private val inAppBrowserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        setWebNativeOverlayOpen(false)
        if (result.resultCode != RESULT_OK) return@registerForActivityResult
        val data = result.data ?: return@registerForActivityResult
        val mediaPath = data.getStringExtra(InAppBrowserActivity.EXTRA_SHARED_MEDIA_PATH).orEmpty()
        val mediaName = data.getStringExtra(InAppBrowserActivity.EXTRA_SHARED_MEDIA_NAME).orEmpty()
        val mediaMime = data.getStringExtra(InAppBrowserActivity.EXTRA_SHARED_MEDIA_MIME).orEmpty()
        val mediaKind = data.getStringExtra(InAppBrowserActivity.EXTRA_SHARED_MEDIA_KIND).orEmpty()
        val sharedText = data.getStringExtra(InAppBrowserActivity.EXTRA_SHARED_TEXT).orEmpty()
        val sourceUrl = data.getStringExtra(InAppBrowserActivity.EXTRA_SHARED_SOURCE_URL).orEmpty()

        val payload = JSONObject()
        if (mediaPath.isNotBlank()) {
            val file = File(mediaPath)
            if (file.exists() && file.length() > 0L) {
                val token = UUID.randomUUID().toString()
                pendingNativeSharedMedia[token] = SharedBrowserMediaItem(
                    file = file,
                    fileName = mediaName.ifBlank { file.name },
                    mimeType = mediaMime.ifBlank { "application/octet-stream" },
                    kind = mediaKind.ifBlank { "image" }
                )
                payload.put("mediaFetchUrl", "/__native_shared_media__/$token")
                payload.put("fileName", mediaName.ifBlank { file.name })
                payload.put("mimeType", mediaMime.ifBlank { "application/octet-stream" })
                payload.put("kind", mediaKind.ifBlank { "image" })
            }
        }
        if (sharedText.isNotBlank()) {
            payload.put("text", sharedText)
        }
        if (sourceUrl.isNotBlank()) {
            payload.put("sourceUrl", sourceUrl)
        }
        if (payload.has("mediaFetchUrl") || payload.has("text")) {
            dispatchBrowserShareToWebView(payload)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        rootContainer = findViewById(R.id.rootContainer)
        webViewContainer = findViewById(R.id.webViewContainer)
        calculatorOverlay = findViewById(R.id.calculatorOverlay)
        calcDisplayText = findViewById(R.id.calcDisplayText)
        calcHistoryText = findViewById(R.id.calcHistoryText)
        calcUnlockHint = findViewById(R.id.calcUnlockHint)
        calcSciPanel = findViewById(R.id.calcSciPanel)
        calcModeToggle = findViewById(R.id.calcModeToggle)
        loadingProgress = findViewById(R.id.loadingProgress)
        splashOverlay = findViewById(R.id.splashOverlay)
        splashTagline = findViewById(R.id.splashTagline)
        errorOverlay = findViewById(R.id.errorOverlay)
        errorTitle = findViewById(R.id.errorTitle)
        errorMessage = findViewById(R.id.errorMessage)
        retryButton = findViewById(R.id.retryButton)
        backToCalculatorButton = findViewById(R.id.backToCalculatorButton)

        TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(
            calcDisplayText,
            28,
            72,
            2,
            TypedValue.COMPLEX_UNIT_SP
        )
        setupCalculatorOverlay()

        MetagramNotificationHelper.ensureNotificationChannels(this)
        audioHelper = MetagramAudioHelper(this)
        downloadHelper = MetagramDownloadHelper(this) { message, openIntent ->
            runOnUiThread {
                val snackbar = Snackbar.make(rootContainer, message, Snackbar.LENGTH_LONG)
                if (openIntent != null) {
                    snackbar.setAction(R.string.download_open) {
                        downloadHelper.openDownloadedIntent(openIntent)
                    }
                }
                snackbar.show()
            }
        }
        downloadHelper.register()

        networkMonitor = MetagramNetworkMonitor(this) { online ->
            webView?.settings?.cacheMode = if (online) {
                WebSettings.LOAD_DEFAULT
            } else {
                WebSettings.LOAD_CACHE_ELSE_NETWORK
            }
            if (online) {
                forceLocalShellFallback = false
                localShellFallbackAttempts = 0
                MetagramNotificationService.syncServiceState(applicationContext)
                if (::appUpdateManager.isInitialized && !isCalculatorLocked) {
                    appUpdateManager.checkForUpdates()
                }
                if (MetagramWebViewHealth.isAdminUrl(currentUrl)) {
                    if (errorOverlay.visibility == View.VISIBLE || hasMainFrameError || adminRetryRunnable != null || !hasInitialLoadFinished) {
                        adminLoadRetryAttempts = 0
                        cancelAdminRetry()
                        retryCurrentPage()
                    }
                    return@MetagramNetworkMonitor
                }
                if (hasMainFrameError || !hasInitialLoadFinished) {
                    if (errorOverlay.visibility == View.VISIBLE || !isCalculatorLocked || pendingUnlockCode != null) {
                        retryCurrentPage()
                    } else {
                        hasMainFrameError = false
                        webView?.loadUrl(currentUrl)
                    }
                } else if (isWebViewOnProductionPage(webView)) {
                    webView?.evaluateJavascript(
                        "if (typeof window.__metagramNetworkConnectivityChanged === 'function') { window.__metagramNetworkConnectivityChanged(true); }",
                        null
                    )
                }
            } else {
                if (MetagramWebViewHealth.isAdminUrl(currentUrl) && hasInitialLoadFinished) {
                    return@MetagramNetworkMonitor
                }
                forceLocalShellFallback = true
                if (hasInitialLoadFinished && !hasMainFrameError && isWebViewOnProductionPage(webView)) {
                    webView?.evaluateJavascript(
                        "if (typeof window.__metagramNetworkConnectivityChanged === 'function') { window.__metagramNetworkConnectivityChanged(false); }",
                        null
                    )
                } else if (!hasInitialLoadFinished && !hasMainFrameError) {
                    activateLocalShellFallbackAndLoad("network_lost_during_boot")
                }
            }
        }
        networkMonitor.start()

        appUpdateManager = MetagramAppUpdateManager(
            activity = this,
            backgroundExecutor = backgroundExecutor,
            mainHandler = mainHandler,
            isCalculatorLocked = { isCalculatorLocked },
            isOnline = { networkMonitor.isOnline() },
            onOverlayVisibilityChanged = { open -> setWebNativeOverlayOpen(open) }
        )
        appUpdateManager.register()

        retryButton.setOnClickListener {
            retryCurrentPage()
        }
        backToCalculatorButton.setOnClickListener {
            lockToNativeCalculator()
        }

        setupBackNavigation()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.decorView.isForceDarkAllowed = false
            rootContainer.isForceDarkAllowed = false
        }

        if (savedInstanceState != null) {
            pendingGoogleAuthFlow = savedInstanceState.getString(STATE_PENDING_GOOGLE_AUTH_FLOW)
            pendingGoogleAuthState = savedInstanceState.getString(STATE_PENDING_GOOGLE_AUTH_STATE)
            pendingGoogleAuthViaCustomTab = savedInstanceState.getBoolean(STATE_PENDING_GOOGLE_AUTH_BROWSER, false)
        }

        val launchCallAction = intent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION).orEmpty()
        val launchCallConversationId = intent?.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID).orEmpty()
        val isCallLaunch = launchCallAction.isNotBlank() || launchCallConversationId.isNotBlank()
        if ((launchCallAction == "accept" || launchCallAction == "decline") && launchCallConversationId.isNotBlank()) {
            MetagramNotificationHelper.dismissIncomingCallNotification(this, launchCallConversationId)
        }
        if (isCallLaunch && launchCallAction != "decline") {
            updateLockScreenCallVisibility(true)
        }
        val isGoogleAuthCallbackOnCreate = isGoogleAuthCallbackIntent(intent)
        val isPendingBrowserGoogleAuth = pendingGoogleAuthViaCustomTab && !pendingGoogleAuthState.isNullOrBlank()
        val hasPrivacyLock = MetagramPushTokenManager.hasPrivacyLockEnabledInCachedUser(applicationContext)
        if ((isCallLaunch || isGoogleAuthCallbackOnCreate || isPendingBrowserGoogleAuth) && !hasPrivacyLock) {
            isCalculatorLocked = false
            MetagramAppState.isCalculatorLocked = false
            calculatorOverlay.visibility = View.GONE
            showSplashOverlay(R.string.splash_tagline)
            applySystemBarAppearance(isDarkThemeActive())
        } else {
            isCalculatorLocked = true
            MetagramAppState.isCalculatorLocked = true
            calculatorOverlay.visibility = View.VISIBLE
            if (isCallLaunch && launchCallAction != "decline") {
                calcUnlockHint.setText(R.string.call_unlock_hint)
                calcUnlockHint.visibility = View.VISIBLE
            }
            splashOverlay.visibility = View.GONE
            webViewContainer.visibility = View.INVISIBLE
            applySystemBarMode("calculator")
        }

        val handledGoogleAuthOnCreate = handleGoogleAuthCallbackIntent(intent)
        val initialDeepLink = if (handledGoogleAuthOnCreate) null else extractSafeUrlFromIntent(intent)
        if (initialDeepLink != null) {
            currentUrl = initialDeepLink
            clearNotificationsForUrl(initialDeepLink)
        } else if (savedInstanceState != null) {
            val savedUrl = savedInstanceState.getString(STATE_CURRENT_URL)
            if (savedUrl != null && MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(savedUrl))) {
                currentUrl = savedUrl
            }
        }

        registerCallSyncReceiver()
        registerPiPActionReceiver()

        initializeWebView(savedInstanceState.takeIf { initialDeepLink == null })
        if (savedInstanceState == null || initialDeepLink != null) {
            if (!networkMonitor.isOnline()) {
                forceLocalShellFallback = true
                localShellFallbackAttempts = 1
            }
            webView?.loadUrl(currentUrl)
            scheduleSplashWatchdogs()
        }
        updateBackNavigationState()
        MetagramNotificationService.syncServiceState(applicationContext)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra("lock_calculator", false)) {
            intent.removeExtra("lock_calculator")
            lockToNativeCalculator()
            return
        }
        if (handleGoogleAuthCallbackIntent(intent)) return
        val deepLinkUrl = extractSafeUrlFromIntent(intent) ?: return
        currentUrl = deepLinkUrl
        hideErrorOverlay()
        clearNotificationsForUrl(deepLinkUrl)

        val callAction = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_ACTION).orEmpty()
        val callConversationId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_CONVERSATION_ID).orEmpty()
        val callSenderId = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_ID).orEmpty()
        val callSenderName = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_SENDER_NAME).orEmpty()
        val callType = intent.getStringExtra(MetagramNotificationHelper.EXTRA_CALL_TYPE).orEmpty()

        if (callConversationId.isNotBlank() && callSenderId.isNotBlank()) {
            if (callAction == "accept" || callAction == "decline") {
                MetagramNotificationHelper.dismissIncomingCallNotification(this, callConversationId)
            }
            updateLockScreenCallVisibility(callAction != "decline")
            val hasPrivacyLock = isCalculatorLocked && MetagramPushTokenManager.hasPrivacyLockEnabledInCachedUser(applicationContext)
            if (!hasPrivacyLock) {
                isCalculatorLocked = false
                MetagramAppState.isCalculatorLocked = false
                if (hasInitialLoadFinished && webView != null) {
                    revealUnlockedWebView()
                    dispatchCallActionToWebView(callConversationId, callSenderId, callSenderName, callType, callAction)
                } else {
                    calculatorOverlay.visibility = View.GONE
                    showSplashOverlay(R.string.splash_tagline)
                    webView?.loadUrl(deepLinkUrl)
                }
            } else {
                if (callAction != "decline") {
                    calcUnlockHint.setText(R.string.call_unlock_hint)
                    calcUnlockHint.visibility = View.VISIBLE
                }
                if (hasInitialLoadFinished && webView != null) {
                    dispatchCallActionToWebView(callConversationId, callSenderId, callSenderName, callType, callAction)
                } else {
                    webView?.loadUrl(deepLinkUrl)
                }
            }
        } else if (hasInitialLoadFinished && isWebViewOnProductionPage(webView)) {
            val quotedUrl = JSONObject.quote(deepLinkUrl)
            val script = """
                (() => {
                  if (typeof window.__metagramOpenDeepLink === 'function') {
                    window.__metagramOpenDeepLink($quotedUrl);
                    return 'handled';
                  }
                  return 'reload';
                })()
            """.trimIndent()
            webView?.evaluateJavascript(script) { raw ->
                if (raw?.trim('"') != "handled") {
                    webView?.loadUrl(deepLinkUrl)
                }
            }
        } else {
            webView?.loadUrl(deepLinkUrl)
        }
    }

    private fun clearNotificationsForUrl(url: String) {
        val uri = Uri.parse(url)
        val conversationId = uri.getQueryParameter("conversationId")
        if (!conversationId.isNullOrBlank()) {
            MetagramNotificationHelper.dismissConversationNotifications(this, conversationId)
            if (uri.getQueryParameter("incomingCall") != "1") {
                MetagramNotificationHelper.dismissIncomingCallNotification(this, conversationId)
            }
        }
    }

    private fun registerCallSyncReceiver() {
        if (callSyncReceiverRegistered) return
        val filter = IntentFilter(MetagramCallActionReceiver.ACTION_SYNC_INCOMING_CALL)
        ContextCompat.registerReceiver(
            this,
            callSyncReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        callSyncReceiverRegistered = true
    }

    private fun registerPiPActionReceiver() {
        if (pipActionReceiverRegistered) return
        val filter = IntentFilter().apply {
            addAction(ACTION_PIP_TOGGLE_MUTE)
            addAction(ACTION_PIP_END_CALL)
        }
        ContextCompat.registerReceiver(
            this,
            pipActionReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        pipActionReceiverRegistered = true
    }

    private fun canEnterCallPiP(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        if (!packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return false
        if (isCalculatorLocked) return false
        if (!isVideoCallForPiP) return false
        return true
    }

    private fun buildCallPiPParams(): PictureInPictureParams? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
        val muteIntent = PendingIntent.getBroadcast(
            this,
            PIP_REQ_TOGGLE_MUTE,
            Intent(ACTION_PIP_TOGGLE_MUTE).setPackage(packageName),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val endCallIntent = PendingIntent.getBroadcast(
            this,
            PIP_REQ_END_CALL,
            Intent(ACTION_PIP_END_CALL).setPackage(packageName),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val muteTitle = if (isCallMutedForPiP) "Unmute" else "Mute"
        val muteIconRes = if (isCallMutedForPiP) {
            android.R.drawable.ic_lock_silent_mode_off
        } else {
            android.R.drawable.ic_lock_silent_mode
        }
        val actions = listOf(
            RemoteAction(
                Icon.createWithResource(this, muteIconRes),
                muteTitle,
                muteTitle,
                muteIntent
            ),
            RemoteAction(
                Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel),
                "End call",
                "End call",
                endCallIntent
            )
        )
        val builder = PictureInPictureParams.Builder()
            .setAspectRatio(Rational(9, 16))
            .setActions(actions)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setAutoEnterEnabled(canEnterCallPiP())
        }
        return builder.build()
    }

    private fun syncCallPiPParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        if (!packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return
        val params = buildCallPiPParams() ?: return
        try {
            setPictureInPictureParams(params)
        } catch (e: IllegalStateException) {
            Log.w(TAG, "Unable to update PiP params", e)
        }
    }

    private fun enterVideoCallPiPIfEligible(): Boolean {
        if (!canEnterCallPiP()) return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        if (isInPictureInPictureMode) return true
        val params = buildCallPiPParams() ?: return false
        return try {
            enterPictureInPictureMode(params)
        } catch (e: Exception) {
            Log.w(TAG, "Failed to enter PiP mode", e)
            false
        }
    }

    private fun dispatchCallActionToWebView(
        conversationId: String,
        senderId: String,
        senderName: String,
        callType: String,
        callAction: String
    ) {
        val active = webView ?: return
        if (conversationId.isBlank() || senderId.isBlank()) return
        active.onResume()
        val payload = JSONObject().apply {
            put("conversationId", conversationId)
            put("fromUserId", senderId)
            put("fromName", senderName.ifBlank { "User" })
            put("callType", if (callType == "video") "video" else "voice")
            put("callAction", callAction)
        }
        val script = "if (typeof window.__metagramHandleCallAction === 'function') { window.__metagramHandleCallAction($payload); }"
        active.evaluateJavascript(script, null)
    }

    private fun extractSafeUrlFromIntent(intent: Intent?): String? {
        if (intent == null) return null
        val extraUrl = intent.getStringExtra(MetagramNotificationHelper.EXTRA_DEEP_LINK_URL)
        if (!extraUrl.isNullOrBlank()) {
            MetagramUrlPolicy.sanitizeDeepLinkUri(Uri.parse(extraUrl))?.let { return it }
        }
        if (intent.action == Intent.ACTION_VIEW) {
            return MetagramUrlPolicy.sanitizeDeepLinkUri(intent.data)
        }
        return null
    }

    private fun setupBackNavigation() {
        backPressedCallback = object : OnBackPressedCallback(false) {
            override fun handleOnBackPressed() {
                if (customView != null) {
                    exitFullscreenVideo()
                    return
                }
                if (popupDialog?.isShowing == true) {
                    val popup = popupWebView
                    if (popup != null && popup.canGoBack()) {
                        popup.goBack()
                    } else {
                        popupDialog?.dismiss()
                    }
                    return
                }
                if (errorOverlay.visibility == View.VISIBLE) {
                    lockToNativeCalculator()
                    return
                }
                if (isCalculatorLocked) {
                    performSystemBackExit()
                    return
                }
                val activeWebView = webView
                if (activeWebView == null || !isWebViewOnProductionPage(activeWebView)) {
                    if (activeWebView != null && activeWebView.canGoBack()) {
                        activeWebView.goBack()
                    } else {
                        performSystemBackExit()
                    }
                    return
                }
                val backScript = """
                    (() => {
                      if (typeof window.__metagramHandleAndroidBack === 'function') {
                        return window.__metagramHandleAndroidBack();
                      }
                      const modals = ['imageViewerModal','accountFieldModal','passwordChangeModal','profileEditModal','profileModal','contactDetailsModal','groupModal','createGroupModal','newChatModal','shareModal','detailsModal','statusViewerModal','voicePreviewModal','videoPreviewModal'];
                      for (const id of modals) {
                        const el = document.getElementById(id);
                        if (el && !el.classList.contains('hidden')) {
                          const closeBtn = el.querySelector('[id^="close"], [id^="cancel"]');
                          if (closeBtn) closeBtn.click(); else el.classList.add('hidden');
                          return 'handled';
                        }
                      }
                      const chatView = document.getElementById('chatView');
                      if (chatView && !chatView.classList.contains('hidden') && chatView.classList.contains('conversation-open')) {
                        document.getElementById('backBtn')?.click();
                        return 'handled';
                      }
                      return 'exit';
                    })()
                """.trimIndent()
                activeWebView.evaluateJavascript(backScript) { raw ->
                    val outcome = raw?.trim('"').orEmpty()
                    if (outcome == "handled") return@evaluateJavascript
                    if (activeWebView.canGoBack()) {
                        activeWebView.goBack()
                    } else {
                        performSystemBackExit()
                    }
                }
            }
        }
        onBackPressedDispatcher.addCallback(this, backPressedCallback)
    }

    private fun performSystemBackExit() {
        if (!this::backPressedCallback.isInitialized) return
        backPressedCallback.isEnabled = false
        onBackPressedDispatcher.onBackPressed()
        mainHandler.post {
            if (!isFinishing && !isDestroyed) {
                updateBackNavigationState()
            }
        }
    }

    private fun updateBackNavigationState() {
        if (this::backPressedCallback.isInitialized) {
            backPressedCallback.isEnabled =
                customView != null ||
                    popupDialog?.isShowing == true ||
                    errorOverlay.visibility == View.VISIBLE ||
                    (!isCalculatorLocked && (isWebViewOnProductionPage(webView) || webView?.canGoBack() == true))
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun initializeWebView(savedInstanceState: Bundle?) {
        destroyCurrentWebView()
        webViewContainer.visibility = View.INVISIBLE

        val createdWebView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(ContextCompat.getColor(this@MainActivity, R.color.surface_background))
            overScrollMode = View.OVER_SCROLL_NEVER
        }
        webView = createdWebView
        webViewContainer.addView(createdWebView)

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(createdWebView, true)

        configureWebSettings(createdWebView.settings)
        createdWebView.addJavascriptInterface(AndroidNativeBridge(), "AndroidNative")
        createdWebView.addJavascriptInterface(AndroidSessionBridge(), "AndroidSession")
        createdWebView.addJavascriptInterface(AndroidCallPiPBridge(), "AndroidCallPiP")
        createdWebView.addJavascriptInterface(AndroidAppUpdateBridge(), "AndroidAppUpdate")

        if (WebViewFeature.isFeatureSupported(WebViewFeature.START_SAFE_BROWSING)) {
            WebViewCompat.startSafeBrowsing(this) { }
        }
        if (!serviceWorkerClientConfigured &&
            WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE) &&
            WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST)
        ) {
            serviceWorkerClientConfigured = true
            ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
                object : ServiceWorkerClientCompat() {
                    override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? {
                        if (!networkMonitor.isOnline() || forceLocalShellFallback) {
                            MetagramLocalWebShell.openAssetResponse(
                                assets = assets,
                                uri = request.url,
                                method = request.method
                            )?.let { return it }
                        }
                        return null
                    }
                }
            )
        }

        val trustedOrigins = setOf(MetagramUrlPolicy.PRODUCTION_ORIGIN)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                createdWebView,
                "AndroidContacts",
                trustedOrigins
            ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
                if (isMainFrame &&
                    MetagramUrlPolicy.isAllowedOrigin(sourceOrigin) &&
                    message.data == "pick-contacts"
                ) {
                    runOnUiThread { requestDeviceContacts(replyProxy) }
                }
            }
            WebViewCompat.addWebMessageListener(
                createdWebView,
                "AndroidPush",
                trustedOrigins
            ) { _, message, sourceOrigin, isMainFrame, _ ->
                if (isMainFrame && MetagramUrlPolicy.isAllowedOrigin(sourceOrigin)) {
                    val raw = message.data
                    if (!raw.isNullOrBlank()) {
                        runOnUiThread { handleAndroidPushBridgeMessage(raw) }
                    }
                }
            }
            WebViewCompat.addWebMessageListener(
                createdWebView,
                "AndroidNative",
                trustedOrigins
            ) { _, message, sourceOrigin, isMainFrame, _ ->
                if (isMainFrame && MetagramUrlPolicy.isAllowedOrigin(sourceOrigin)) {
                    val raw = message.data
                    if (!raw.isNullOrBlank()) {
                        runOnUiThread { handleAndroidNativeBridgeMessage(raw) }
                    }
                }
            }
        }

        createdWebView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            downloadHelper.enqueueDownload(url, userAgent, contentDisposition, mimeType)
        }

        createdWebView.webViewClient = createMainWebViewClient()
        createdWebView.webChromeClient = createMainWebChromeClient()

        if (savedInstanceState != null) {
            val restored = createdWebView.restoreState(savedInstanceState)
            val restoredUrl = createdWebView.url
            val restoredIsAllowed = !MetagramWebViewHealth.isInternalErrorOrBlankUrl(restoredUrl) &&
                MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(restoredUrl))
            if (restored == null || !restoredIsAllowed) {
                createdWebView.loadUrl(currentUrl)
                scheduleSplashWatchdogs()
            } else {
                verifyWebPageRendered(createdWebView, restoredUrl, attempt = 0)
                scheduleSplashWatchdogs()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebSettings(settings: WebSettings) {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        @Suppress("DEPRECATION")
        settings.allowFileAccessFromFileURLs = false
        @Suppress("DEPRECATION")
        settings.allowUniversalAccessFromFileURLs = false
        settings.setGeolocationEnabled(true)
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = if (networkMonitor.isOnline()) {
            WebSettings.LOAD_DEFAULT
        } else {
            WebSettings.LOAD_CACHE_ELSE_NETWORK
        }
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.setSupportMultipleWindows(true)
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.userAgentString = "${settings.userAgentString} MetagramAndroidApp/${BuildConfig.VERSION_NAME}"
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) {
            WebSettingsCompat.setSafeBrowsingEnabled(settings, true)
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false)
        } else if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            @Suppress("DEPRECATION")
            WebSettingsCompat.setForceDark(settings, WebSettingsCompat.FORCE_DARK_OFF)
        }
    }

    private fun createMainWebViewClient(): WebViewClientCompat {
        return object : WebViewClientCompat() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val uri = request?.url
                val path = uri?.path.orEmpty()
                if (uri != null &&
                    MetagramUrlPolicy.isAllowedProductionUri(uri) &&
                    path.startsWith(NATIVE_SHARED_MEDIA_PATH_PREFIX)
                ) {
                    val token = path.removePrefix(NATIVE_SHARED_MEDIA_PATH_PREFIX)
                    val item = pendingNativeSharedMedia[token]
                    if (item != null && item.file.exists()) {
                        return runCatching {
                            WebResourceResponse(
                                item.mimeType,
                                null,
                                200,
                                "OK",
                                mapOf(
                                    "Cache-Control" to "no-store",
                                    "X-Content-Type-Options" to "nosniff"
                                ),
                                FileInputStream(item.file)
                            )
                        }.getOrNull()
                    }
                }
                if (uri != null && (!networkMonitor.isOnline() || forceLocalShellFallback)) {
                    MetagramLocalWebShell.openAssetResponse(
                        assets = assets,
                        uri = uri,
                        method = request.method
                    )?.let { return it }
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url ?: return true
                if (MetagramUrlPolicy.isAllowedProductionUri(uri)) {
                    if (request.isForMainFrame) {
                        currentUrl = uri.toString()
                    }
                    return false
                }
                if (MetagramUrlPolicy.isBlockedScheme(uri)) {
                    return true
                }
                openExternalUri(uri)
                return true
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                Log.i(TAG, "onPageStarted: $url")
                if (MetagramWebViewHealth.isInternalErrorOrBlankUrl(url) ||
                    !MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(url))
                ) {
                    isMainFrameProductionOrigin = false
                    webViewContainer.visibility = View.INVISIBLE
                    loadingProgress.visibility = View.GONE
                    if (!hasMainFrameError &&
                        MetagramWebViewHealth.canUseLocalShellFallback(
                            url = currentUrl,
                            alreadyUsingLocalFallback = forceLocalShellFallback,
                            attempts = localShellFallbackAttempts,
                            maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                        )
                    ) {
                        activateLocalShellFallbackAndLoad("invalid_url_started")
                    } else if (!hasMainFrameError) {
                        val isOffline = !networkMonitor.isOnline()
                        showErrorOverlay(
                            title = getString(if (isOffline) R.string.error_offline_title else R.string.error_load_title),
                            message = getString(if (isOffline) R.string.error_offline_message else R.string.error_load_message)
                        )
                    }
                    return
                }
                isMainFrameProductionOrigin = true
                currentUrl = url!!
                hasMainFrameError = false
                cancelAdminRetry()
                restorePersistedSessionIntoWebView(view, triggerWebRestore = false)
                if (!isCalculatorLocked || pendingUnlockCode != null) {
                    loadingProgress.visibility = View.VISIBLE
                } else {
                    loadingProgress.visibility = View.GONE
                }
            }

            override fun onPageCommitVisible(view: WebView, url: String) {
                super.onPageCommitVisible(view, url)
                if (MetagramWebViewHealth.isInternalErrorOrBlankUrl(url) ||
                    !MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(url))
                ) {
                    Log.w(TAG, "onPageCommitVisible blocked internal/invalid URL: $url")
                    webViewContainer.visibility = View.INVISIBLE
                    if (!hasMainFrameError &&
                        MetagramWebViewHealth.canUseLocalShellFallback(
                            url = currentUrl,
                            alreadyUsingLocalFallback = forceLocalShellFallback,
                            attempts = localShellFallbackAttempts,
                            maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                        )
                    ) {
                        activateLocalShellFallbackAndLoad("invalid_url_commit")
                    } else if (!hasMainFrameError) {
                        val isOffline = !networkMonitor.isOnline()
                        showErrorOverlay(
                            title = getString(if (isOffline) R.string.error_offline_title else R.string.error_load_title),
                            message = getString(if (isOffline) R.string.error_offline_message else R.string.error_load_message)
                        )
                    }
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                Log.i(TAG, "onPageFinished: $url (hasMainFrameError=$hasMainFrameError)")
                mainHandler.removeCallbacks(offlineCheckRunnable)
                loadingProgress.visibility = View.GONE
                if (MetagramWebViewHealth.isInternalErrorOrBlankUrl(url) ||
                    !MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(url))
                ) {
                    Log.w(TAG, "Blocked or invalid URL finished in WebView: $url")
                    webViewContainer.visibility = View.INVISIBLE
                    if (!hasMainFrameError &&
                        MetagramWebViewHealth.canUseLocalShellFallback(
                            url = currentUrl,
                            alreadyUsingLocalFallback = forceLocalShellFallback,
                            attempts = localShellFallbackAttempts,
                            maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                        )
                    ) {
                        activateLocalShellFallbackAndLoad("invalid_url_finished")
                    } else if (!hasMainFrameError) {
                        val isOffline = !networkMonitor.isOnline()
                        showErrorOverlay(
                            title = getString(if (isOffline) R.string.error_offline_title else R.string.error_load_title),
                            message = getString(if (isOffline) R.string.error_offline_message else R.string.error_load_message)
                        )
                    }
                    return
                }
                if (hasMainFrameError || view == null) {
                    return
                }
                verifyWebPageRendered(view, url, attempt = 0)
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                super.doUpdateVisitedHistory(view, url, isReload)
                updateBackNavigationState()
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: androidx.webkit.WebResourceErrorCompat
            ) {
                super.onReceivedError(view, request, error)
                val uri = request.url
                val code = if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_RESOURCE_ERROR_GET_CODE)) {
                    error.errorCode
                } else {
                    -1
                }
                val desc = if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_RESOURCE_ERROR_GET_DESCRIPTION)) {
                    error.description
                } else {
                    ""
                }
                Log.w(
                    TAG,
                    "onReceivedError(mainFrame=${request.isForMainFrame}, url=$uri, code=$code, desc=$desc)"
                )
                if (MetagramWebViewHealth.shouldTreatResourceErrorAsFatal(
                        isForMainFrame = request.isForMainFrame,
                        host = uri?.host,
                        path = uri?.path
                    )
                ) {
                    val isAdminTarget = MetagramWebViewHealth.isAdminUrl(currentUrl) ||
                        MetagramWebViewHealth.isAdminUrl(uri?.toString())
                    if (isAdminTarget) {
                        if (!request.isForMainFrame && hasInitialLoadFinished && isWebViewOnProductionPage(view)) {
                            Log.i(TAG, "Ignoring non-mainframe resource error while Admin Panel is active: $uri")
                            return
                        }
                        if (scheduleAdminLoadRetry("resource_error_$code")) {
                            return
                        }
                    }
                    if (MetagramWebViewHealth.canUseLocalShellFallback(
                            url = currentUrl,
                            alreadyUsingLocalFallback = forceLocalShellFallback,
                            attempts = localShellFallbackAttempts,
                            maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                        )
                    ) {
                        activateLocalShellFallbackAndLoad("resource_error_$code")
                        return
                    }
                    val isOffline = !networkMonitor.isOnline()
                    showErrorOverlay(
                        title = getString(if (isOffline) R.string.error_offline_title else R.string.error_load_title),
                        message = getString(if (isOffline) R.string.error_offline_message else R.string.error_load_message)
                    )
                }
            }

            override fun onReceivedHttpError(
                view: WebView,
                request: WebResourceRequest,
                errorResponse: WebResourceResponse
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                val uri = request.url
                val statusCode = errorResponse.statusCode
                Log.w(
                    TAG,
                    "onReceivedHttpError(mainFrame=${request.isForMainFrame}, url=$uri, status=$statusCode, reason=${errorResponse.reasonPhrase})"
                )
                if (MetagramWebViewHealth.shouldTreatHttpErrorAsFatal(
                        isForMainFrame = request.isForMainFrame,
                        host = uri?.host,
                        path = uri?.path,
                        statusCode = statusCode
                    )
                ) {
                    val isAdminTarget = MetagramWebViewHealth.isAdminUrl(currentUrl) ||
                        MetagramWebViewHealth.isAdminUrl(uri?.toString())
                    if (isAdminTarget) {
                        if (!request.isForMainFrame && hasInitialLoadFinished && isWebViewOnProductionPage(view)) {
                            Log.i(TAG, "Ignoring non-mainframe HTTP $statusCode while Admin Panel is active: $uri")
                            return
                        }
                        if (MetagramWebViewHealth.isTransientAdminHttpStatus(statusCode) &&
                            scheduleAdminLoadRetry("http_error_$statusCode")
                        ) {
                            return
                        }
                    }
                    if (MetagramWebViewHealth.canUseLocalShellFallback(
                            url = currentUrl,
                            alreadyUsingLocalFallback = forceLocalShellFallback,
                            attempts = localShellFallbackAttempts,
                            maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                        )
                    ) {
                        activateLocalShellFallbackAndLoad("http_error_$statusCode")
                        return
                    }
                    showErrorOverlay(
                        title = getString(R.string.error_load_title),
                        message = getString(R.string.error_load_message)
                    )
                }
            }

            override fun onReceivedSslError(
                view: WebView?,
                handler: SslErrorHandler?,
                error: SslError?
            ) {
                Log.e(TAG, "onReceivedSslError(url=${error?.url}, primaryError=${error?.primaryError})")
                // Never bypass SSL certificate errors
                handler?.cancel()
                showErrorOverlay(
                    title = getString(R.string.error_ssl_title),
                    message = getString(R.string.error_ssl_message)
                )
            }

            override fun onSafeBrowsingHit(
                view: WebView,
                request: WebResourceRequest,
                threatType: Int,
                callback: SafeBrowsingResponseCompat
            ) {
                Log.w(TAG, "onSafeBrowsingHit(url=${request.url}, threatType=$threatType)")
                if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_RESPONSE_BACK_TO_SAFETY)) {
                    callback.backToSafety(true)
                }
            }

            override fun onRenderProcessGone(
                view: WebView?,
                detail: android.webkit.RenderProcessGoneDetail?
            ): Boolean {
                val renderDetail = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail != null) {
                    "didCrash=${detail.didCrash()}, priority=${detail.rendererPriorityAtExit()}"
                } else {
                    "detailUnavailable"
                }
                Log.e(TAG, "onRenderProcessGone($renderDetail)")
                // Recover cleanly if the system reclaims or crashes the WebView renderer
                if (view == webView) {
                    hasInitialLoadFinished = false
                    hasMainFrameError = false
                    webViewContainer.visibility = View.INVISIBLE
                    if (!isCalculatorLocked) {
                        showSplashOverlay(R.string.splash_tagline)
                    }
                    initializeWebView(null)
                    webView?.loadUrl(currentUrl)
                    scheduleSplashWatchdogs()
                    return true
                }
                return false
            }
        }
    }

    private fun createMainWebChromeClient(): WebChromeClient {
        return object : WebChromeClient() {
            override fun getDefaultVideoPoster(): Bitmap {
                val cached = transparentVideoPoster
                if (cached != null && !cached.isRecycled) return cached
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).also {
                    transparentVideoPoster = it
                }
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                if (consoleMessage != null) {
                    val formatted = "[JS:${consoleMessage.messageLevel()}] ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                    when (consoleMessage.messageLevel()) {
                        ConsoleMessage.MessageLevel.ERROR -> Log.e(TAG, formatted)
                        ConsoleMessage.MessageLevel.WARNING -> Log.w(TAG, formatted)
                        else -> Log.d(TAG, formatted)
                    }
                }
                return super.onConsoleMessage(consoleMessage)
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                loadingProgress.progress = newProgress
                if (newProgress >= 100) {
                    loadingProgress.visibility = View.GONE
                } else if (!isCalculatorLocked || pendingUnlockCode != null) {
                    loadingProgress.visibility = View.VISIBLE
                } else {
                    loadingProgress.visibility = View.GONE
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                if (!MetagramUrlPolicy.isAllowedOrigin(request.origin)) {
                    request.deny()
                    return
                }

                val requiredPermissions = request.resources.mapNotNull { resource ->
                    when (resource) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                        else -> null
                    }
                }
                if (requiredPermissions.size != request.resources.size) {
                    request.deny()
                    return
                }

                val missingPermissions = requiredPermissions.distinct().filter {
                    ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
                }
                if (missingPermissions.isEmpty()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources) {
                        audioHelper.requestCallOrVoiceFocus(
                            isCall = MetagramAppState.isInCall,
                            isVideoCall = PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources
                        )
                    }
                    request.grant(request.resources)
                    return
                }

                pendingWebPermissionRequest?.deny()
                pendingWebPermissionRequest = request
                setWebNativeOverlayOpen(true)
                requestWebPermissionsLauncher.launch(missingPermissions.toTypedArray())
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest?) {
                if (pendingWebPermissionRequest == request) {
                    pendingWebPermissionRequest = null
                    setWebNativeOverlayOpen(false)
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                if (callback == null) return
                val uri = if (origin != null) Uri.parse(origin) else null
                if (!MetagramUrlPolicy.isAllowedOrigin(uri)) {
                    callback.invoke(origin, false, false)
                    return
                }
                callback.invoke(origin, true, true)
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) {
                    callback?.onCustomViewHidden()
                    return
                }
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                val container = FrameLayout(this@MainActivity).apply {
                    setBackgroundColor(Color.BLACK)
                    layoutParams = FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                    )
                    addView(
                        view,
                        FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT,
                            FrameLayout.LayoutParams.MATCH_PARENT
                        )
                    )
                }
                fullscreenContainer = container
                rootContainer.addView(container)
                WindowInsetsControllerCompat(window, window.decorView).hide(WindowInsetsCompat.Type.systemBars())
                updateBackNavigationState()
            }

            override fun onHideCustomView() {
                exitFullscreenVideo()
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (filePathCallback == null) return false
                cancelFileChooser()
                this@MainActivity.filePathCallback = filePathCallback
                this@MainActivity.pendingFileChooserParams = fileChooserParams

                val acceptTypes = fileChooserParams?.acceptTypes?.filter { it.isNotBlank() }.orEmpty()
                val supportsImageCapture = acceptTypes.isEmpty() ||
                    acceptTypes.any { it.contains("image") || it == "*/*" }
                val supportsVideoCapture = acceptTypes.isEmpty() ||
                    acceptTypes.any { it.contains("video") || it == "*/*" }

                setWebNativeOverlayOpen(true)
                if (fileChooserParams?.isCaptureEnabled == true) {
                    if (supportsVideoCapture && !supportsImageCapture) {
                        ensureCameraPermissionAndCapture("video")
                        return true
                    }
                    if (supportsImageCapture) {
                        ensureCameraPermissionAndCapture("photo")
                        return true
                    }
                }

                if (supportsImageCapture || supportsVideoCapture) {
                    showAttachmentSourceDialog(fileChooserParams, supportsImageCapture, supportsVideoCapture)
                } else {
                    launchSystemFilePicker(fileChooserParams)
                }
                return true
            }

            @SuppressLint("SetJavaScriptEnabled")
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                val childWebView = WebView(this@MainActivity).apply {
                    setBackgroundColor(ContextCompat.getColor(this@MainActivity, R.color.surface_background))
                }
                configureWebSettings(childWebView.settings)
                // Remove WebView "; wv" marker inside Google OAuth popup so Sign-In flows aren't blocked
                childWebView.settings.userAgentString = childWebView.settings.userAgentString
                    .replace("; wv)", ")")
                    .replace(" wv ", " ")
                CookieManager.getInstance().setAcceptThirdPartyCookies(childWebView, true)

                val dialog = Dialog(this@MainActivity, android.R.style.Theme_DeviceDefault_Light_NoActionBar).apply {
                    setContentView(childWebView)
                    window?.setLayout(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.MATCH_PARENT
                    )
                    setOnDismissListener {
                        CookieManager.getInstance().flush()
                        setWebNativeOverlayOpen(false)
                        if (popupWebView == childWebView) {
                            popupWebView?.destroy()
                            popupWebView = null
                            popupDialog = null
                        }
                        updateBackNavigationState()
                    }
                }

                childWebView.webViewClient = object : WebViewClientCompat() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val uri = request.url ?: return true
                        if (MetagramUrlPolicy.isUploadOrDownloadPath(uri)) {
                            downloadHelper.enqueueDownload(
                                uri.toString(),
                                view.settings.userAgentString,
                                null,
                                null
                            )
                            dialog.dismiss()
                            return true
                        }
                        if (MetagramUrlPolicy.isAllowedOAuthPopupUri(uri)) {
                            return false
                        }
                        if (!MetagramUrlPolicy.isBlockedScheme(uri)) {
                            openExternalUri(uri)
                        }
                        dialog.dismiss()
                        return true
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        CookieManager.getInstance().flush()
                    }

                    override fun onReceivedSslError(
                        view: WebView?,
                        handler: SslErrorHandler?,
                        error: SslError?
                    ) {
                        handler?.cancel()
                        dialog.dismiss()
                    }
                }

                childWebView.webChromeClient = object : WebChromeClient() {
                    override fun getDefaultVideoPoster(): Bitmap {
                        val cached = transparentVideoPoster
                        if (cached != null && !cached.isRecycled) return cached
                        return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).also {
                            transparentVideoPoster = it
                        }
                    }

                    override fun onCloseWindow(window: WebView?) {
                        CookieManager.getInstance().flush()
                        dialog.dismiss()
                    }
                }

                popupDialog?.dismiss()
                popupDialog = dialog
                popupWebView = childWebView
                setWebNativeOverlayOpen(true)
                dialog.show()
                updateBackNavigationState()

                transport.webView = childWebView
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView?) {
                if (window == popupWebView) {
                    popupDialog?.dismiss()
                }
            }
        }
    }

    private fun exitFullscreenVideo() {
        val view = customView ?: return
        val callback = customViewCallback
        val container = fullscreenContainer
        customView = null
        customViewCallback = null
        fullscreenContainer = null
        container?.removeView(view)
        if (container != null) {
            rootContainer.removeView(container)
        }
        callback?.onCustomViewHidden()
        WindowInsetsControllerCompat(window, window.decorView).show(WindowInsetsCompat.Type.systemBars())
        updateBackNavigationState()
    }

    private fun showAttachmentSourceDialog(
        params: WebChromeClient.FileChooserParams?,
        supportsImageCapture: Boolean,
        supportsVideoCapture: Boolean
    ) {
        val labels = mutableListOf<String>()
        val actions = mutableListOf<() -> Unit>()
        if (supportsImageCapture) {
            labels += getString(R.string.chooser_camera_option)
            actions += { ensureCameraPermissionAndCapture("photo") }
        }
        if (supportsVideoCapture) {
            labels += getString(R.string.chooser_video_option)
            actions += { ensureCameraPermissionAndCapture("video") }
        }
        labels += getString(R.string.chooser_files_option)
        actions += { launchSystemFilePicker(params) }

        AlertDialog.Builder(this)
            .setTitle(R.string.chooser_attachment_title)
            .setItems(labels.toTypedArray()) { _, which ->
                actions.getOrNull(which)?.invoke()
            }
            .setOnCancelListener {
                setWebNativeOverlayOpen(false)
                cancelFileChooser()
            }
            .show()
    }

    private fun ensureCameraPermissionAndCapture(mode: String) {
        pendingCameraAction = mode
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            if (mode == "video") {
                launchVideoCapture()
            } else {
                launchCameraCapture()
            }
        } else {
            cameraCapturePermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    private fun launchCameraCapture() {
        try {
            val capturesDir = File(cacheDir, "captures").apply { mkdirs() }
            val imageFile = File.createTempFile("metagram_${System.currentTimeMillis()}_", ".jpg", capturesDir)
            val uri = FileProvider.getUriForFile(this, "${BuildConfig.APPLICATION_ID}.fileprovider", imageFile)
            pendingCameraUri = uri
            takePictureLauncher.launch(uri)
        } catch (_: Exception) {
            setWebNativeOverlayOpen(false)
            cancelFileChooser()
            Toast.makeText(this, "Could not open camera.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun launchVideoCapture() {
        try {
            val capturesDir = File(cacheDir, "captures").apply { mkdirs() }
            val videoFile = File.createTempFile("metagram_vid_${System.currentTimeMillis()}_", ".mp4", capturesDir)
            val uri = FileProvider.getUriForFile(this, "${BuildConfig.APPLICATION_ID}.fileprovider", videoFile)
            pendingVideoUri = uri
            captureVideoLauncher.launch(uri)
        } catch (_: Exception) {
            setWebNativeOverlayOpen(false)
            cancelFileChooser()
            Toast.makeText(this, "Could not open video recorder.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun launchSystemFilePicker(params: WebChromeClient.FileChooserParams?) {
        val rawAcceptTypes = params?.acceptTypes
            ?.flatMap { it.split(",") }
            ?.map { it.trim().lowercase() }
            ?.filter { it.isNotEmpty() && it != "*/*" }
            .orEmpty()

        val resolvedMimeTypes = linkedSetOf<String>()
        var hasUnmappedExtension = false
        for (token in rawAcceptTypes) {
            if (token.contains("/")) {
                resolvedMimeTypes.add(token)
            } else if (token.startsWith(".")) {
                val ext = token.removePrefix(".")
                val mapped = EXTENSION_MIME_FALLBACKS[ext]
                    ?: android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
                if (!mapped.isNullOrBlank()) {
                    resolvedMimeTypes.add(mapped)
                } else {
                    hasUnmappedExtension = true
                }
            }
        }

        val allowMultiple = params?.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = if (!hasUnmappedExtension && resolvedMimeTypes.size == 1) {
                resolvedMimeTypes.first()
            } else {
                "*/*"
            }
            if (!hasUnmappedExtension && resolvedMimeTypes.size > 1) {
                putExtra(Intent.EXTRA_MIME_TYPES, resolvedMimeTypes.toTypedArray())
            }
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
        }

        try {
            fileChooserLauncher.launch(Intent.createChooser(intent, getString(R.string.chooser_attachment_title)))
        } catch (_: ActivityNotFoundException) {
            cancelFileChooser()
            Toast.makeText(this, "No file picker available on this device.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun cancelFileChooser() {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        pendingCameraUri = null
        pendingVideoUri = null
        pendingFileChooserParams = null
    }

    private fun setWebNativeOverlayOpen(open: Boolean) {
        val active = webView ?: return
        if (!hasInitialLoadFinished || hasMainFrameError) return
        active.evaluateJavascript(
            "if (typeof window.__metagramSetNativeOverlayOpen === 'function') { window.__metagramSetNativeOverlayOpen(${if (open) "true" else "false"}); }",
            null
        )
    }

    private fun launchNativeShare(title: String, text: String, url: String) {
        val body = listOf(text.trim(), url.trim()).filter { it.isNotEmpty() }.joinToString("\n")
        if (body.isEmpty()) return
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, body)
        }
        try {
            setWebNativeOverlayOpen(true)
            startActivity(Intent.createChooser(shareIntent, title.ifBlank { getString(R.string.app_name) }))
        } catch (_: ActivityNotFoundException) {
            setWebNativeOverlayOpen(false)
            copyTextToClipboard(body)
        }
    }

    private fun copyTextToClipboard(text: String) {
        if (text.isEmpty()) return
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        clipboard.setPrimaryClip(ClipData.newPlainText(getString(R.string.app_name), text))
        Toast.makeText(this, "Copied to clipboard.", Toast.LENGTH_SHORT).show()
    }

    private fun openExternalUri(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "No app available to open this link.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun requestDeviceContacts(replyProxy: JavaScriptReplyProxy) {
        pendingContactsReply?.let {
            sendContactsResult("cancelled")
        }
        pendingContactsReply = replyProxy
        setWebNativeOverlayOpen(true)
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            showDeviceContactPicker()
        } else {
            contactsPermissionLauncher.launch(Manifest.permission.READ_CONTACTS)
        }
    }

    private fun showDeviceContactPicker() {
        backgroundExecutor.execute {
            val contactsById = linkedMapOf<String, Pair<String, LinkedHashSet<String>>>()
            val cursor = try {
                contentResolver.query(
                    ContactsContract.CommonDataKinds.Email.CONTENT_URI,
                    arrayOf(
                        ContactsContract.CommonDataKinds.Email.CONTACT_ID,
                        ContactsContract.CommonDataKinds.Email.DISPLAY_NAME,
                        ContactsContract.CommonDataKinds.Email.ADDRESS
                    ),
                    null,
                    null,
                    "${ContactsContract.CommonDataKinds.Email.DISPLAY_NAME} ASC"
                )
            } catch (_: SecurityException) {
                runOnUiThread {
                    sendContactsResult("error", message = "Contacts permission is required to search selected contacts.")
                }
                return@execute
            }

            if (cursor == null) {
                runOnUiThread {
                    sendContactsResult("error", message = "Could not read device contacts.")
                }
                return@execute
            }

            cursor.use {
                val idColumn = it.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Email.CONTACT_ID)
                val nameColumn = it.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Email.DISPLAY_NAME)
                val emailColumn = it.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Email.ADDRESS)
                while (it.moveToNext()) {
                    val email = it.getString(emailColumn)?.trim().orEmpty()
                    if (!email.matches(Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))) continue
                    val contactId = it.getString(idColumn) ?: continue
                    val displayName = it.getString(nameColumn)?.trim()
                        .takeUnless { name -> name.isNullOrEmpty() } ?: "Contact"
                    val entry = contactsById.getOrPut(contactId) { displayName to linkedSetOf() }
                    entry.second.add(email)
                    if (contactsById.size >= 500) break
                }
            }

            val contacts = contactsById.values.toList()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (contacts.isEmpty()) {
                    AlertDialog.Builder(this)
                        .setTitle("No email contacts found")
                        .setMessage("None of the contacts saved on this device have an email address.")
                        .setPositiveButton(android.R.string.ok) { _, _ ->
                            sendContactsResult("picked", contacts = emptyList())
                        }
                        .setOnCancelListener {
                            sendContactsResult("picked", contacts = emptyList())
                        }
                        .show()
                    return@runOnUiThread
                }

                val labels = contacts.map { (name, emails) -> "$name\n${emails.joinToString()}" }.toTypedArray()
                val checked = BooleanArray(contacts.size)
                AlertDialog.Builder(this)
                    .setTitle("Choose contacts to check")
                    .setMultiChoiceItems(labels, checked) { _, index, isChecked -> checked[index] = isChecked }
                    .setPositiveButton("Check selected") { _, _ ->
                        val selected = contacts.filterIndexed { index, _ -> checked[index] }
                        sendContactsResult("picked", contacts = selected)
                    }
                    .setNegativeButton("Cancel") { _, _ -> sendContactsResult("cancelled") }
                    .setOnCancelListener { sendContactsResult("cancelled") }
                    .show()
            }
        }
    }

    private fun sendContactsResult(
        type: String,
        contacts: List<Pair<String, LinkedHashSet<String>>> = emptyList(),
        message: String? = null
    ) {
        val replyProxy = pendingContactsReply ?: return
        pendingContactsReply = null
        setWebNativeOverlayOpen(false)
        val payload = JSONObject().put("type", type)
        if (message != null) payload.put("message", message)
        if (type == "picked") {
            val selectedContacts = JSONArray()
            contacts.forEach { (name, emails) ->
                val emailArray = JSONArray()
                emails.forEach(emailArray::put)
                selectedContacts.put(JSONObject().put("name", name).put("emails", emailArray))
            }
            payload.put("contacts", selectedContacts)
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            replyProxy.postMessage(payload.toString())
        }
    }

    private fun handlePermissionDenied(permissions: List<String>) {
        if (permissions.isEmpty()) return
        val permanentlyDenied = permissions.any { !shouldShowRequestPermissionRationale(it) }
        val messageRes = when {
            Manifest.permission.CAMERA in permissions && Manifest.permission.RECORD_AUDIO in permissions ->
                R.string.permission_camera_mic_message
            Manifest.permission.CAMERA in permissions -> R.string.permission_camera_message
            Manifest.permission.RECORD_AUDIO in permissions -> R.string.permission_mic_message
            Manifest.permission.READ_CONTACTS in permissions -> R.string.permission_contacts_message
            else -> R.string.permission_camera_mic_message
        }

        val builder = AlertDialog.Builder(this)
            .setTitle(R.string.permission_rationale_title)
            .setMessage(messageRes)
            .setNegativeButton(R.string.permission_not_now, null)

        if (permanentlyDenied) {
            builder.setPositiveButton(R.string.permission_open_settings) { _, _ ->
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", packageName, null)
                )
                startActivity(intent)
            }
        }
        builder.show()
    }

    private fun requestNotificationPermissionIfNeeded(interactive: Boolean = false) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (!MetagramPushTokenManager.isNotificationsEnabled(applicationContext)) return
        if (MetagramNotificationHelper.hasNotificationPermission(this)) return

        if (!interactive) {
            if (requestedNotificationPermissionThisSession) return
            requestedNotificationPermissionThisSession = true
            mainHandler.postDelayed({
                if (!isFinishing && !isDestroyed && !MetagramNotificationHelper.hasNotificationPermission(this)) {
                    setWebNativeOverlayOpen(true)
                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            }, 1800L)
            return
        }

        if (!requestedNotificationPermissionThisSession ||
            ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.POST_NOTIFICATIONS)
        ) {
            requestedNotificationPermissionThisSession = true
            if (!isFinishing && !isDestroyed) {
                setWebNativeOverlayOpen(true)
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
            return
        }

        if (!isFinishing && !isDestroyed) {
            setWebNativeOverlayOpen(true)
            AlertDialog.Builder(this)
                .setTitle(R.string.permission_rationale_title)
                .setMessage(R.string.permission_notifications_message)
                .setNegativeButton(R.string.permission_not_now) { _, _ ->
                    setWebNativeOverlayOpen(false)
                }
                .setPositiveButton(R.string.permission_open_settings) { _, _ ->
                    val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                        putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                    }
                    try {
                        startActivity(intent)
                    } catch (_: ActivityNotFoundException) {
                        startActivity(
                            Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", packageName, null)
                            )
                        )
                    }
                }
                .setOnCancelListener {
                    setWebNativeOverlayOpen(false)
                }
                .show()
        }
    }

    private fun syncSystemBarsWithWebTheme(view: WebView?) {
        if (!isWebViewOnProductionPage(view)) return
        val script = """
            (() => {
              const calc = document.getElementById('calculatorPrivacyView');
              if (calc && !calc.classList.contains('hidden') && getComputedStyle(calc).display !== 'none') {
                return 'calculator';
              }
              return (document.documentElement && document.documentElement.dataset && document.documentElement.dataset.theme) || '';
            })()
        """.trimIndent()
        view?.evaluateJavascript(script) { raw ->
            val mode = raw?.trim('"')?.lowercase().orEmpty()
            applySystemBarMode(mode)
        }
    }

    private fun isDarkThemeActive(): Boolean {
        return (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
    }

    private fun applySystemBarMode(mode: String) {
        when (mode) {
            "calculator" -> applySystemBarAppearance(dark = true, overrideColor = Color.BLACK)
            "dark" -> applySystemBarAppearance(dark = true)
            "light" -> applySystemBarAppearance(dark = false)
            else -> applySystemBarAppearance(dark = isDarkThemeActive())
        }
    }

    private fun applySystemBarAppearance(dark: Boolean, overrideColor: Int? = null) {
        val barColor = overrideColor ?: if (dark) Color.parseColor("#0B141A") else Color.parseColor("#F0F2F5")
        @Suppress("DEPRECATION")
        window.statusBarColor = barColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = barColor
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
    }

    private fun scheduleSplashWatchdogs() {
        cancelSplashWatchdogs()
        mainHandler.postDelayed(splashSlowConnectionRunnable, SPLASH_SLOW_HINT_DELAY_MS)
        if (!forceLocalShellFallback) {
            mainHandler.postDelayed(remoteShellFallbackRunnable, INITIAL_REMOTE_FALLBACK_MS)
        }
        mainHandler.postDelayed(splashLoadTimeoutRunnable, SPLASH_HARD_TIMEOUT_MS)
    }

    private fun cancelSplashWatchdogs() {
        mainHandler.removeCallbacks(splashSlowConnectionRunnable)
        mainHandler.removeCallbacks(remoteShellFallbackRunnable)
        mainHandler.removeCallbacks(unlockWaitFallbackRunnable)
        mainHandler.removeCallbacks(splashLoadTimeoutRunnable)
    }

    private fun activateLocalShellFallbackAndLoad(reason: String) {
        if (isFinishing || isDestroyed) return
        if (forceLocalShellFallback && localShellFallbackAttempts >= MAX_LOCAL_FALLBACK_ATTEMPTS) return
        Log.i(TAG, "Activating bundled offline web shell fallback (reason=$reason, attempt=${localShellFallbackAttempts + 1})")
        forceLocalShellFallback = true
        localShellFallbackAttempts += 1
        hasMainFrameError = false
        errorOverlay.visibility = View.GONE
        mainHandler.removeCallbacks(remoteShellFallbackRunnable)
        mainHandler.removeCallbacks(unlockWaitFallbackRunnable)
        mainHandler.removeCallbacks(offlineCheckRunnable)
        val active = webView
        if (active == null) {
            initializeWebView(null)
            webView?.loadUrl(currentUrl)
        } else {
            active.settings.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
            active.stopLoading()
            active.loadUrl(currentUrl)
        }
    }

    private fun showSplashOverlay(taglineResId: Int = R.string.splash_tagline) {
        splashOverlay.animate().cancel()
        splashTagline.setText(taglineResId)
        splashOverlay.alpha = 1f
        splashOverlay.visibility = View.VISIBLE
    }

    private fun dismissSplashOverlay() {
        cancelSplashWatchdogs()
        splashOverlay.animate().cancel()
        if (splashOverlay.visibility != View.VISIBLE) {
            splashOverlay.alpha = 1f
            return
        }
        splashOverlay.animate()
            .alpha(0f)
            .setDuration(220L)
            .withEndAction {
                splashOverlay.visibility = View.GONE
                splashOverlay.alpha = 1f
            }
            .start()
    }

    private fun showErrorOverlay(title: String, message: String) {
        hasMainFrameError = true
        webViewContainer.visibility = View.INVISIBLE
        cancelSplashWatchdogs()
        dismissSplashOverlay()
        loadingProgress.visibility = View.GONE
        calcUnlockHint.visibility = View.GONE
        if (isCalculatorLocked && pendingUnlockCode == null) {
            return
        }
        pendingUnlockCode = null
        errorTitle.text = title
        errorMessage.text = message
        errorOverlay.visibility = View.VISIBLE
        updateBackNavigationState()
    }

    private fun hideErrorOverlay() {
        hasMainFrameError = false
        errorOverlay.visibility = View.GONE
        updateBackNavigationState()
    }

    private fun isWebViewOnProductionPage(view: WebView?): Boolean {
        if (!hasInitialLoadFinished || hasMainFrameError) return false
        val activeUrl = view?.url ?: return false
        if (MetagramWebViewHealth.isInternalErrorOrBlankUrl(activeUrl)) return false
        return MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(activeUrl))
    }

    private fun verifyWebPageRendered(view: WebView, loadedUrl: String?, attempt: Int) {
        if (isFinishing || isDestroyed || view != webView || hasMainFrameError) return
        if (MetagramWebViewHealth.isInternalErrorOrBlankUrl(view.url) ||
            !MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(view.url))
        ) {
            if (MetagramWebViewHealth.canUseLocalShellFallback(
                    url = currentUrl,
                    alreadyUsingLocalFallback = forceLocalShellFallback,
                    attempts = localShellFallbackAttempts,
                    maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                )
            ) {
                activateLocalShellFallbackAndLoad("verify_invalid_url")
                return
            }
            val isOffline = !networkMonitor.isOnline()
            showErrorOverlay(
                title = getString(if (isOffline) R.string.error_offline_title else R.string.error_load_title),
                message = getString(if (isOffline) R.string.error_offline_message else R.string.error_load_message)
            )
            return
        }
        val probeScript = """
            (() => {
              const body = document.body;
              const rootIds = ['calculatorPrivacyView', 'authView', 'chatView', 'updateRequiredView', 'adminLogin', 'adminInitialLoading', 'adminApp'];
              const candidates = rootIds.map((id) => document.getElementById(id)).filter(Boolean);
              const offlineBox = document.querySelector('.offline-box');
              if (offlineBox) candidates.push(offlineBox);
              const visibleRoot = candidates.some((el) => {
                const style = getComputedStyle(el);
                const rect = el.getBoundingClientRect();
                return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
              });
              const cssVar = getComputedStyle(document.documentElement).getPropertyValue('--wa-bg').trim();
              const adminCssVar = getComputedStyle(document.documentElement).getPropertyValue('--admin-bg').trim();
              const authEl = document.getElementById('authView');
              const hiddenApplied = !authEl || !authEl.classList.contains('hidden') || getComputedStyle(authEl).display === 'none';
              const booting = body ? body.classList.contains('app-booting') : true;
              return JSON.stringify({
                ready: Boolean(body && visibleRoot && (cssVar || adminCssVar) && hiddenApplied && !booting),
                hasRoot: visibleRoot,
                hasCss: Boolean((cssVar || adminCssVar) && hiddenApplied),
                booting: booting
              });
            })()
        """.trimIndent()
        view.evaluateJavascript(probeScript) { raw ->
            if (isFinishing || isDestroyed || view != webView || hasMainFrameError) return@evaluateJavascript
            val readiness = MetagramWebViewHealth.parseReadinessResult(raw)
            if (readiness.isReady) {
                onWebPageReady(view)
            } else if (attempt < MAX_READINESS_RETRIES) {
                Log.d(
                    TAG,
                    "Readiness check attempt $attempt pending for $loadedUrl (root=${readiness.hasRoot}, css=${readiness.hasCss}, booting=${readiness.isBooting})"
                )
                mainHandler.postDelayed({
                    verifyWebPageRendered(view, loadedUrl, attempt + 1)
                }, READINESS_RETRY_DELAY_MS)
            } else {
                Log.e(
                    TAG,
                    "WebView page failed readiness check for $loadedUrl (root=${readiness.hasRoot}, css=${readiness.hasCss}, booting=${readiness.isBooting})"
                )
                if (MetagramWebViewHealth.isAdminUrl(loadedUrl ?: currentUrl) &&
                    scheduleAdminLoadRetry("readiness_timeout")
                ) {
                    return@evaluateJavascript
                }
                if (MetagramWebViewHealth.canUseLocalShellFallback(
                        url = loadedUrl ?: currentUrl,
                        alreadyUsingLocalFallback = forceLocalShellFallback,
                        attempts = localShellFallbackAttempts,
                        maxAttempts = MAX_LOCAL_FALLBACK_ATTEMPTS
                    )
                ) {
                    activateLocalShellFallbackAndLoad("readiness_timeout")
                    return@evaluateJavascript
                }
                showErrorOverlay(
                    title = getString(R.string.error_load_title),
                    message = getString(R.string.error_load_message)
                )
            }
        }
    }

    private fun onWebPageReady(view: WebView) {
        if (MetagramWebViewHealth.isInternalErrorOrBlankUrl(view.url) ||
            !MetagramUrlPolicy.isAllowedProductionUri(Uri.parse(view.url))
        ) {
            return
        }
        hasInitialLoadFinished = true
        localShellFallbackAttempts = 0
        if (MetagramWebViewHealth.isAdminUrl(view.url)) {
            adminLoadRetryAttempts = 0
            cancelAdminRetry()
        }
        hideErrorOverlay()
        dismissSplashOverlay()
        CookieManager.getInstance().flush()
        applyMobileLayoutFixes(view)
        syncAuthTokenFromWebView(view)

        val queuedUnlock = pendingUnlockCode
        if (!queuedUnlock.isNullOrBlank()) {
            pendingUnlockCode = null
            dispatchUnlockAttemptToWebView(queuedUnlock)
        } else if (!isCalculatorLocked) {
            revealUnlockedWebView()
        } else {
            webViewContainer.visibility = View.INVISIBLE
            calculatorOverlay.visibility = View.VISIBLE
            loadingProgress.visibility = View.GONE
            applySystemBarMode("calculator")
            updateBackNavigationState()
        }
    }

    private fun applyMobileLayoutFixes(view: WebView) {
        if (!isWebViewOnProductionPage(view)) return
        val css = """
            .chat-panel { min-width: 0; max-width: 100%; overflow-x: hidden; }
            .wa-chat-header { min-height: 60px; flex-shrink: 0; overflow: hidden; }
            .chat-identity { flex: 1 1 auto; min-width: 0; justify-content: center; gap: 2px; overflow: hidden; }
            .chat-identity strong,
            .chat-identity span { display: block; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .chat-identity span { line-height: 1.2; }
            .wa-chat-actions { flex-shrink: 0; }
            .wa-composer input[type="text"], .wa-composer #messageInput { flex: 1 1 0%; min-width: 0; width: 0; }
            .media-card { display: flex; flex-direction: column; gap: 4px; width: min(100%, 260px); max-width: 100%; overflow: hidden; border-radius: 10px; }
            .media-card .message-image { display: block; width: 100%; max-width: 100%; height: auto; max-height: min(40dvh, 280px); object-fit: cover; border-radius: 10px; background: rgba(0, 0, 0, 0.08); cursor: pointer; }
            .media-card .message-video { display: block; width: 100%; max-width: 100%; min-height: 140px; height: auto; max-height: min(40dvh, 280px); aspect-ratio: auto; object-fit: contain; border-radius: 10px; background: #000; }
            .media-card > audio { display: block; width: 100%; max-width: 100%; }
            .media-card > a { display: block; max-width: 100%; padding: 2px 2px 0; font-size: 11.5px; line-height: 1.25; color: var(--wa-text-muted); text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .media-card > small { display: block; padding: 0 2px; font-size: 10.5px; line-height: 1.2; color: var(--wa-text-faint); }
            .message.own .media-card > a { color: var(--wa-text-primary); opacity: 0.85; }
            .message.own .media-card > small { color: var(--wa-text-primary); opacity: 0.68; }
            @media (max-width: 520px) {
              .wa-chat-header { height: 56px; min-height: 56px; padding: 6px 8px 6px 4px; gap: 6px; }
              #backBtn { width: 28px; height: 36px; font-size: 24px; flex-shrink: 0; }
              .wa-chat-header .avatar { width: 36px; height: 36px; font-size: 14px; }
              .chat-identity strong { font-size: 15px; }
              .chat-identity span { font-size: 11.5px; }
              .wa-chat-actions { gap: 0; }
              .wa-chat-actions .icon-button { width: 34px; height: 34px; font-size: 16px; }
              .wa-chat-actions .icon-button .ui-icon { width: 18px; height: 18px; }
              .messages { padding: 12px 10px; }
              .message { max-width: 84%; padding: 6px 8px 5px; }
              .media-card { width: min(64vw, 236px); }
              .media-card .message-image,
              .media-card .message-video { max-height: min(36dvh, 250px); }
              .wa-composer { padding: 8px; gap: 4px; }
              .wa-composer-btn { width: 34px; height: 34px; flex-shrink: 0; }
              .wa-composer input[type="text"], .wa-composer #messageInput { padding: 9px 12px; font-size: 14.5px; }
              .wa-send-btn { width: 38px; height: 38px; }
            }
        """.trimIndent()
        val quotedCss = JSONObject.quote(css)
        val script = """
            (() => {
              if (!navigator.share && window.AndroidNative && typeof window.AndroidNative.postMessage === 'function') {
                navigator.share = (data = {}) => {
                  window.AndroidNative.postMessage(JSON.stringify({
                    type: 'share',
                    title: String(data.title || 'Metagram'),
                    text: String(data.text || ''),
                    url: String(data.url || '')
                  }));
                  return Promise.resolve();
                };
              }
              if (!document.head || document.getElementById('metagram-mobile-layout-fix')) return;
              const style = document.createElement('style');
              style.id = 'metagram-mobile-layout-fix';
              style.textContent = $quotedCss;
              document.head.appendChild(style);
            })()
        """.trimIndent()
        view.evaluateJavascript(script, null)
    }

    private fun setupCalculatorOverlay() {
        updateCalculatorViews()

        val digits = mapOf(
            R.id.calcBtn0 to "0",
            R.id.calcBtn1 to "1",
            R.id.calcBtn2 to "2",
            R.id.calcBtn3 to "3",
            R.id.calcBtn4 to "4",
            R.id.calcBtn5 to "5",
            R.id.calcBtn6 to "6",
            R.id.calcBtn7 to "7",
            R.id.calcBtn8 to "8",
            R.id.calcBtn9 to "9",
            R.id.calcBtnDot to ".",
            R.id.calcBtnAdd to "+",
            R.id.calcBtnSub to "-",
            R.id.calcBtnMul to "*",
            R.id.calcBtnDiv to "/"
        )
        digits.forEach { (viewId, value) ->
            findViewById<View>(viewId).setOnClickListener {
                calculatorEngine.appendValue(value)
                updateCalculatorViews()
            }
        }

        findViewById<View>(R.id.calcBtnClear).setOnClickListener {
            pendingUnlockCode = null
            calcUnlockHint.visibility = View.GONE
            loadingProgress.visibility = View.GONE
            calculatorEngine.clear()
            updateCalculatorViews()
        }
        findViewById<View>(R.id.calcBackspaceBtn).setOnClickListener {
            calculatorEngine.backspace()
            updateCalculatorViews()
        }
        findViewById<View>(R.id.calcBtnSign).setOnClickListener {
            calculatorEngine.toggleSign()
            updateCalculatorViews()
        }
        findViewById<View>(R.id.calcBtnPercent).setOnClickListener {
            calculatorEngine.percent()
            updateCalculatorViews()
        }
        calcModeToggle.setOnClickListener {
            isScientificMode = !isScientificMode
            calcSciPanel.visibility = if (isScientificMode) View.VISIBLE else View.GONE
            calcModeToggle.setTextColor(
                if (isScientificMode) Color.parseColor("#FF9F0A") else Color.parseColor("#E5E5EA")
            )
        }

        val sciButtons = mapOf(
            R.id.calcFnSin to "sin",
            R.id.calcFnCos to "cos",
            R.id.calcFnTan to "tan",
            R.id.calcFnLog to "log",
            R.id.calcFnSqrt to "sqrt",
            R.id.calcFnSquare to "square",
            R.id.calcFnExp to "exp",
            R.id.calcFnPi to "pi"
        )
        sciButtons.forEach { (viewId, fn) ->
            findViewById<View>(viewId).setOnClickListener {
                calculatorEngine.applyFunction(fn)
                updateCalculatorViews()
            }
        }

        findViewById<View>(R.id.calcBtnEq).setOnClickListener {
            when (val outcome = calculatorEngine.pressEquals()) {
                is MetagramCalculatorEngine.EqualsOutcome.Evaluated -> {
                    updateCalculatorViews()
                }
                is MetagramCalculatorEngine.EqualsOutcome.UnlockAttempt -> {
                    handleCalculatorUnlockAttempt(outcome.code)
                }
            }
        }
    }

    private fun updateCalculatorViews() {
        calcDisplayText.text = calculatorEngine.displayText
        calcHistoryText.text = calculatorEngine.historyText
    }

    private fun handleCalculatorUnlockAttempt(code: String) {
        val active = webView
        if (hasInitialLoadFinished && !hasMainFrameError && active != null && isWebViewOnProductionPage(active)) {
            pendingUnlockCode = null
            calcUnlockHint.visibility = View.VISIBLE
            loadingProgress.visibility = View.VISIBLE
            dispatchUnlockAttemptToWebView(code)
            return
        }
        pendingUnlockCode = code
        calcUnlockHint.visibility = View.VISIBLE
        loadingProgress.visibility = View.VISIBLE
        if (!networkMonitor.isOnline()) {
            mainHandler.removeCallbacks(unlockWaitFallbackRunnable)
            activateLocalShellFallbackAndLoad("unlock_while_offline")
            return
        }
        if (hasMainFrameError || active == null) {
            hasMainFrameError = false
            scheduleSplashWatchdogs()
            if (active == null) {
                initializeWebView(null)
            }
            webView?.loadUrl(currentUrl)
        } else if (!forceLocalShellFallback) {
            mainHandler.removeCallbacks(unlockWaitFallbackRunnable)
            mainHandler.postDelayed(unlockWaitFallbackRunnable, UNLOCK_WAIT_FALLBACK_MS)
        }
    }

    private fun dispatchUnlockAttemptToWebView(code: String) {
        val active = webView ?: return
        restorePersistedSessionIntoWebView(active, triggerWebRestore = true)
        val quotedCode = JSONObject.quote(code)
        val script = """
            (() => {
              if (typeof window.__metagramNativeUnlockAttempt === 'function') {
                window.__metagramNativeUnlockAttempt($quotedCode);
                return;
              }
              const codeStr = $quotedCode;
              let token = localStorage.getItem('chatToken');
              let persisted = null;
              if (window.AndroidSession && typeof window.AndroidSession.getPersistedSession === 'function') {
                try {
                  persisted = JSON.parse(window.AndroidSession.getPersistedSession() || '{}');
                  if (!token && !persisted.explicitlyLoggedOut && persisted.token) {
                    token = persisted.token;
                    localStorage.setItem('chatToken', token);
                  }
                } catch {}
              }
              const clickWebCalc = () => {
                document.querySelector('[data-calc-action="clear"]')?.click();
                for (const ch of codeStr) {
                  document.querySelector('[data-calc-value="' + ch + '"]')?.click();
                }
                document.querySelector('[data-calc-action="equals"]')?.click();
              };
              if (!token) {
                if (codeStr === '123456') {
                  clickWebCalc();
                  window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: true, mode: 'auth', code: codeStr }));
                } else {
                  window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: false, reason: 'invalid_code', code: codeStr }));
                }
                return;
              }
              const offlineAllowed = () => {
                let rawUser = persisted?.cachedUserJson || '';
                let offlineCode = persisted?.offlineUnlockCode || '';
                try {
                  const prefix = token.slice(0, 24);
                  if (!rawUser) rawUser = localStorage.getItem('cachedUser:' + prefix) || '';
                  const u = rawUser ? JSON.parse(rawUser) : null;
                  const hasCustomLock = Boolean(u && u.privacyMode && u.privacyMode.enabled && u.privacyMode.hasCode);
                  if (!offlineCode && u && u.id) {
                    offlineCode = localStorage.getItem('offlinePrivacyCode:' + u.id + ':' + prefix) || '';
                  }
                  return hasCustomLock ? offlineCode === codeStr : codeStr === '123456';
                } catch {
                  return false;
                }
              };
              const controller = typeof AbortController === 'function' ? new AbortController() : null;
              const timeoutId = controller ? setTimeout(() => controller.abort(), 3500) : null;
              fetch('/api/privacy/unlock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                body: JSON.stringify({ code: codeStr }),
                ...(controller ? { signal: controller.signal } : {})
              }).then(async (res) => {
                if (timeoutId) clearTimeout(timeoutId);
                if (res.status === 401) {
                  localStorage.removeItem('chatToken');
                  sessionStorage.removeItem('privacyToken');
                  window.AndroidSession?.clearSession?.();
                  if (codeStr === '123456') {
                    clickWebCalc();
                    window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: true, mode: 'auth', code: codeStr }));
                  } else {
                    window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: false, reason: 'invalid_code', code: codeStr }));
                  }
                  return;
                }
                if (!res.ok) {
                  if (res.status >= 500 && offlineAllowed()) {
                    window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: true, mode: 'chat', code: codeStr }));
                    return;
                  }
                  window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: false, reason: 'invalid_code', code: codeStr }));
                  return;
                }
                const data = await res.json().catch(() => null);
                if (data && data.ok && data.privacyToken) {
                  const customActive = Boolean(data.user && data.user.privacyMode && data.user.privacyMode.enabled && data.user.privacyMode.hasCode);
                  if (data.token) {
                    localStorage.setItem('chatToken', data.token);
                    window.AndroidSession?.saveSession?.(data.token, data.user ? JSON.stringify(data.user) : '', customActive ? codeStr : '');
                  }
                  sessionStorage.setItem('privacyToken', data.privacyToken);
                  clickWebCalc();
                  window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: true, mode: 'chat', code: codeStr }));
                  return;
                }
                window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: false, reason: 'invalid_code', code: codeStr }));
              }).catch(() => {
                if (timeoutId) clearTimeout(timeoutId);
                if (offlineAllowed()) {
                  window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: true, mode: 'chat', code: codeStr }));
                  return;
                }
                window.AndroidNative?.postMessage(JSON.stringify({ type: 'unlock_result', unlocked: false, reason: 'invalid_code', code: codeStr }));
              });
            })()
        """.trimIndent()
        active.evaluateJavascript(script, null)
    }

    private fun revealUnlockedWebView() {
        isCalculatorLocked = false
        MetagramAppState.isCalculatorLocked = false
        syncCallPiPParams()
        pendingUnlockCode = null
        calcUnlockHint.visibility = View.GONE
        loadingProgress.visibility = View.GONE
        calculatorEngine.clear()
        updateCalculatorViews()
        hideErrorOverlay()
        dismissSplashOverlay()
        calculatorOverlay.visibility = View.GONE
        webViewContainer.visibility = View.VISIBLE
        syncSystemBarsWithWebTheme(webView)
        updateBackNavigationState()
        requestNotificationPermissionIfNeeded(interactive = false)
        flushPendingBrowserShare()
        flushPendingGoogleAuthResult()
        if (::appUpdateManager.isInitialized) {
            appUpdateManager.checkForUpdates(force = true)
        }
    }

    private fun dispatchBrowserShareToWebView(payload: JSONObject) {
        pendingBrowserSharePayload = payload
        if (hasInitialLoadFinished && !isCalculatorLocked) {
            flushPendingBrowserShare()
        }
    }

    private fun flushPendingBrowserShare() {
        val payload = pendingBrowserSharePayload ?: return
        val active = webView ?: return
        if (!hasInitialLoadFinished || isCalculatorLocked || !isWebViewOnProductionPage(active)) return
        val quoted = JSONObject.quote(payload.toString())
        active.evaluateJavascript(
            """
                (() => {
                  try {
                    if (typeof window.__metagramReceiveBrowserMediaShare === 'function') {
                      return window.__metagramReceiveBrowserMediaShare(JSON.parse($quoted)) ? 'ok' : 'deferred';
                    }
                  } catch {}
                  return 'deferred';
                })();
            """.trimIndent()
        ) { result ->
            if (result != null && result.contains("ok")) {
                pendingBrowserSharePayload = null
            }
        }
    }

    private fun dispatchGoogleAuthResultToWebView(payload: JSONObject) {
        pendingGoogleAuthResultPayload = payload
        if (hasInitialLoadFinished && !isCalculatorLocked) {
            webView?.onResume()
            flushPendingGoogleAuthResult()
        }
    }

    private fun flushPendingGoogleAuthResult() {
        val payload = pendingGoogleAuthResultPayload ?: return
        if (isFlushingGoogleAuthResult) return
        val active = webView ?: return
        if (!hasInitialLoadFinished || isCalculatorLocked || !isWebViewOnProductionPage(active)) return
        isFlushingGoogleAuthResult = true
        val quoted = JSONObject.quote(payload.toString())
        active.evaluateJavascript(
            """
                (() => {
                  try {
                    if (typeof window.__metagramHandleNativeGoogleCredential === 'function') {
                      return window.__metagramHandleNativeGoogleCredential(JSON.parse($quoted)) ? 'ok' : 'deferred';
                    }
                  } catch {}
                  return 'deferred';
                })();
            """.trimIndent()
        ) { result ->
            isFlushingGoogleAuthResult = false
            if (result != null && result.contains("ok")) {
                pendingGoogleAuthResultPayload = null
            }
        }
    }

    private fun isGoogleAuthCallbackIntent(intent: Intent?): Boolean {
        val uri = intent?.data ?: return false
        return uri.scheme?.lowercase() == "calculatorlock" && uri.host?.lowercase() == "google-auth"
    }

    private fun handleGoogleAuthCallbackIntent(intent: Intent?): Boolean {
        if (!isGoogleAuthCallbackIntent(intent)) {
            return false
        }
        val uri = intent?.data ?: return false
        mainHandler.removeCallbacks(customTabRelayCheckRunnable)
        pendingGoogleAuthViaCustomTab = false
        val stateParam = uri.getQueryParameter("state").orEmpty()
        val expectedState = pendingGoogleAuthState.orEmpty()
        val flow = uri.getQueryParameter("flow").orEmpty().ifBlank { pendingGoogleAuthFlow.orEmpty() }.ifBlank { "auth" }
        pendingGoogleAuthState = null
        pendingGoogleAuthFlow = null
        setWebNativeOverlayOpen(false)

        if (expectedState.isNotBlank() && stateParam != expectedState) {
            Log.w(TAG, "Ignoring Google auth callback due to state mismatch")
            return true
        }
        val cancelled = uri.getQueryParameter("cancelled") == "1"
        val credential = uri.getQueryParameter("credential").orEmpty().trim()
        Log.i(TAG, "Received Google auth callback intent (flow=$flow, cancelled=$cancelled, hasCredential=${credential.isNotBlank()})")
        val payload = JSONObject().apply {
            put("flow", flow)
            if (cancelled) {
                put("cancelled", true)
            } else if (credential.isNotBlank()) {
                put("credential", credential)
            } else {
                put("error", "Google verification failed. Please try again.")
            }
        }
        dispatchGoogleAuthResultToWebView(payload)
        return true
    }

    private fun startNativeGoogleAuth(
        clientId: String,
        flow: String,
        emailHint: String,
        theme: String
    ) {
        if (clientId.isBlank()) {
            dispatchGoogleAuthResultToWebView(
                JSONObject().apply {
                    put("flow", flow)
                    put("error", "Google sign-in is not configured on this server.")
                }
            )
            return
        }
        mainHandler.removeCallbacks(customTabRelayCheckRunnable)
        pendingGoogleAuthViaCustomTab = false
        pendingGoogleAuthResultPayload = null
        val stateNonce = UUID.randomUUID().toString()
        pendingGoogleAuthFlow = flow
        pendingGoogleAuthState = stateNonce
        setWebNativeOverlayOpen(true)

        lifecycleScope.launch {
            try {
                val credentialManager = CredentialManager.create(this@MainActivity)
                val googleIdOption = GetGoogleIdOption.Builder()
                    .setFilterByAuthorizedAccounts(false)
                    .setServerClientId(clientId)
                    .setAutoSelectEnabled(false)
                    .build()

                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(googleIdOption)
                    .build()

                val result = credentialManager.getCredential(this@MainActivity, request)
                val credential = result.credential
                if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.data)
                    val idToken = googleIdTokenCredential.idToken
                    if (idToken.isNotBlank()) {
                        Log.i(TAG, "Native Credential Manager Google auth succeeded")
                        pendingGoogleAuthViaCustomTab = false
                        pendingGoogleAuthState = null
                        pendingGoogleAuthFlow = null
                        setWebNativeOverlayOpen(false)
                        dispatchGoogleAuthResultToWebView(
                            JSONObject().apply {
                                put("flow", flow)
                                put("credential", idToken)
                            }
                        )
                        return@launch
                    }
                }
                Log.w(TAG, "Native Credential Manager did not return ID token; falling back to browser OAuth")
                launchBrowserGoogleAuth(clientId, flow, stateNonce, emailHint, theme)
            } catch (e: GetCredentialCancellationException) {
                Log.i(TAG, "Native Google Credential Manager cancelled by user")
                pendingGoogleAuthViaCustomTab = false
                pendingGoogleAuthState = null
                pendingGoogleAuthFlow = null
                setWebNativeOverlayOpen(false)
                dispatchGoogleAuthResultToWebView(
                    JSONObject().apply {
                        put("flow", flow)
                        put("cancelled", true)
                    }
                )
            } catch (e: GetCredentialException) {
                Log.w(TAG, "Native Google Credential Manager failed (${e.message}); falling back to browser OAuth")
                launchBrowserGoogleAuth(clientId, flow, stateNonce, emailHint, theme)
            } catch (e: Exception) {
                Log.w(TAG, "Native Google Auth exception (${e.message}); falling back to browser OAuth")
                launchBrowserGoogleAuth(clientId, flow, stateNonce, emailHint, theme)
            }
        }
    }

    private fun resolveInstalledChromePackage(uri: Uri): String? {
        val candidates = listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev")
        for (pkg in candidates) {
            val probe = Intent(Intent.ACTION_VIEW, uri).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
                setPackage(pkg)
            }
            if (packageManager.resolveActivity(probe, PackageManager.MATCH_DEFAULT_ONLY) != null) {
                return pkg
            }
        }
        return null
    }

    private fun launchBrowserGoogleAuth(
        clientId: String,
        flow: String,
        stateNonce: String,
        emailHint: String,
        theme: String
    ) {
        val builder = Uri.parse("${MetagramUrlPolicy.PRODUCTION_ORIGIN}/google-auth.html").buildUpon()
            .appendQueryParameter("flow", flow)
            .appendQueryParameter("state", stateNonce)
            .appendQueryParameter("theme", if (theme == "dark") "dark" else "light")
            .appendQueryParameter("client_id", clientId)
        if (emailHint.isNotBlank()) {
            builder.appendQueryParameter("login_hint", emailHint)
        }
        val authUri = builder.build()

        pendingGoogleAuthViaCustomTab = true
        val chromePkg = resolveInstalledChromePackage(authUri)
        if (!chromePkg.isNullOrBlank()) {
            try {
                Log.i(TAG, "Launching Google auth in Chrome ($chromePkg, flow=$flow)")
                startActivity(
                    Intent(Intent.ACTION_VIEW, authUri).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                        setPackage(chromePkg)
                    }
                )
                return
            } catch (e: Exception) {
                Log.w(TAG, "Direct Chrome launch failed (${e.message}); trying Custom Tabs fallback")
            }
        }

        val barColor = Color.parseColor(if (theme == "dark") "#111B21" else "#F7F8FA")
        val colorParams = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(barColor)
            .build()
        val customTabsIntent = CustomTabsIntent.Builder()
            .setDefaultColorSchemeParams(colorParams)
            .setShowTitle(true)
            .build()
        val customTabsPkg = CustomTabsClient.getPackageName(
            this,
            listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.sec.android.app.sbrowser"),
            true
        )
        if (!customTabsPkg.isNullOrBlank()) {
            customTabsIntent.intent.setPackage(customTabsPkg)
        }
        try {
            Log.i(TAG, "Launching Google auth in Custom Tabs (pkg=$customTabsPkg, flow=$flow)")
            customTabsIntent.launchUrl(this, authUri)
        } catch (_: Exception) {
            try {
                startActivity(
                    Intent(Intent.ACTION_VIEW, authUri).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                    }
                )
            } catch (_: Exception) {
                pendingGoogleAuthViaCustomTab = false
                pendingGoogleAuthState = null
                pendingGoogleAuthFlow = null
                setWebNativeOverlayOpen(false)
                dispatchGoogleAuthResultToWebView(
                    JSONObject().apply {
                        put("flow", flow)
                        put("error", "Could not open Google account verification. Please ensure Chrome is enabled.")
                    }
                )
            }
        }
    }

    private fun scheduleCustomTabGoogleAuthRelayCheckIfNeeded() {
        mainHandler.removeCallbacks(customTabRelayCheckRunnable)
        if (pendingGoogleAuthViaCustomTab && !pendingGoogleAuthState.isNullOrBlank() && pendingGoogleAuthResultPayload == null) {
            mainHandler.postDelayed(customTabRelayCheckRunnable, 150L)
        }
    }

    private fun checkCustomTabGoogleAuthRelayOrCancel(attempt: Int = 0) {
        if (!pendingGoogleAuthViaCustomTab || pendingGoogleAuthResultPayload != null) return
        val stateNonce = pendingGoogleAuthState?.trim().orEmpty()
        val flow = pendingGoogleAuthFlow?.trim().orEmpty().ifBlank { "auth" }
        if (stateNonce.isBlank()) return
        backgroundExecutor.execute {
            var relayedCredential = ""
            var relayedFlow = flow
            var isPending = false
            try {
                val url = URL("${MetagramUrlPolicy.PRODUCTION_ORIGIN}/api/auth/google/cct-relay?state=${URLEncoder.encode(stateNonce, "UTF-8")}")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 5000
                    readTimeout = 5000
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    if (json.optBoolean("ok", false)) {
                        relayedCredential = json.optString("credential", "").trim()
                        relayedFlow = json.optString("flow", flow).trim().ifBlank { flow }
                    } else if (json.optBoolean("pending", false)) {
                        isPending = true
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {
                isPending = true
            }
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (pendingGoogleAuthState != stateNonce || !pendingGoogleAuthViaCustomTab) return@runOnUiThread
                if (relayedCredential.isNotBlank()) {
                    pendingGoogleAuthViaCustomTab = false
                    pendingGoogleAuthState = null
                    pendingGoogleAuthFlow = null
                    setWebNativeOverlayOpen(false)
                    dispatchGoogleAuthResultToWebView(
                        JSONObject().apply {
                            put("flow", relayedFlow)
                            put("credential", relayedCredential)
                        }
                    )
                } else if (isPending && attempt < 3) {
                    mainHandler.postDelayed({
                        checkCustomTabGoogleAuthRelayOrCancel(attempt + 1)
                    }, 450L)
                } else {
                    pendingGoogleAuthViaCustomTab = false
                    pendingGoogleAuthState = null
                    pendingGoogleAuthFlow = null
                    setWebNativeOverlayOpen(false)
                    dispatchGoogleAuthResultToWebView(
                        JSONObject().apply {
                            put("flow", relayedFlow)
                            put("cancelled", true)
                        }
                    )
                }
            }
        }
    }

    private fun lockToNativeCalculator() {
        isCalculatorLocked = true
        MetagramAppState.isCalculatorLocked = true
        syncCallPiPParams()
        MetagramAppState.activeConversationId = null
        pendingUnlockCode = null
        if (::appUpdateManager.isInitialized) {
            appUpdateManager.onCalculatorLocked()
        }
        if (!MetagramAppState.isInCall) {
            updateLockScreenCallVisibility(false)
        }
        calcUnlockHint.visibility = View.GONE
        loadingProgress.visibility = View.GONE
        hideErrorOverlay()
        dismissSplashOverlay()
        hideSoftKeyboard()
        calculatorEngine.clear()
        updateCalculatorViews()
        webViewContainer.visibility = View.INVISIBLE
        calculatorOverlay.visibility = View.VISIBLE
        applySystemBarMode("calculator")
        updateBackNavigationState()
    }

    private fun hideSoftKeyboard() {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager ?: return
        val target = currentFocus ?: rootContainer
        imm.hideSoftInputFromWindow(target.windowToken, 0)
    }

    private fun cancelAdminRetry() {
        adminRetryRunnable?.let { mainHandler.removeCallbacks(it) }
        adminRetryRunnable = null
    }

    private fun scheduleAdminLoadRetry(reason: String): Boolean {
        if (isFinishing || isDestroyed) return false
        if (!MetagramWebViewHealth.shouldAutoRetryAdminLoad(
                url = currentUrl,
                isOnline = networkMonitor.isOnline(),
                attempts = adminLoadRetryAttempts,
                maxAttempts = MAX_ADMIN_LOAD_RETRIES
            )
        ) {
            return false
        }
        val attempt = adminLoadRetryAttempts
        adminLoadRetryAttempts += 1
        val delayMs = MetagramWebViewHealth.adminRetryDelayMs(attempt)
        Log.i(TAG, "Scheduling Admin load retry #$adminLoadRetryAttempts in ${delayMs}ms (reason=$reason)")
        hasMainFrameError = false
        hideErrorOverlay()
        if (!isCalculatorLocked) {
            loadingProgress.visibility = View.VISIBLE
            if (!hasInitialLoadFinished) {
                showSplashOverlay(R.string.splash_waking_up)
            }
        }
        cancelAdminRetry()
        val task = Runnable {
            adminRetryRunnable = null
            if (isFinishing || isDestroyed || !MetagramWebViewHealth.isAdminUrl(currentUrl)) return@Runnable
            if (!networkMonitor.isOnline()) return@Runnable
            val active = webView
            if (active == null) {
                initializeWebView(null)
            }
            webView?.loadUrl(currentUrl)
            scheduleSplashWatchdogs()
        }
        adminRetryRunnable = task
        mainHandler.postDelayed(task, delayMs)
        return true
    }

    private fun retryCurrentPage() {
        cancelAdminRetry()
        if (!networkMonitor.isOnline()) {
            if (MetagramWebViewHealth.isAdminUrl(currentUrl)) {
                showErrorOverlay(
                    title = getString(R.string.error_offline_title),
                    message = getString(R.string.error_offline_message)
                )
                return
            }
            localShellFallbackAttempts = 0
            activateLocalShellFallbackAndLoad("retry_while_offline")
            return
        }
        adminLoadRetryAttempts = 0
        val wasMainFrameError = hasMainFrameError
        forceLocalShellFallback = false
        localShellFallbackAttempts = 0
        hideErrorOverlay()
        if (!isCalculatorLocked || pendingUnlockCode != null) {
            loadingProgress.visibility = View.VISIBLE
        }
        if (!hasInitialLoadFinished || wasMainFrameError) {
            webViewContainer.visibility = View.INVISIBLE
        }
        if (!isCalculatorLocked && !hasInitialLoadFinished) {
            showSplashOverlay(R.string.splash_tagline)
            scheduleSplashWatchdogs()
        } else {
            scheduleSplashWatchdogs()
        }
        val active = webView
        if (active == null) {
            initializeWebView(null)
            webView?.loadUrl(currentUrl)
            scheduleSplashWatchdogs()
        } else if (MetagramWebViewHealth.shouldReloadFullCurrentUrl(
                activeWebViewUrl = active.url,
                hasMainFrameError = wasMainFrameError,
                hasInitialLoadFinished = hasInitialLoadFinished
            )
        ) {
            active.loadUrl(currentUrl)
        } else {
            active.reload()
        }
    }

    private fun handleAndroidPushBridgeMessage(rawJson: String) {
        try {
            val payload = JSONObject(rawJson)
            when (payload.optString("type")) {
                "auth" -> {
                    val token = payload.optString("token").trim()
                    if (payload.has("notificationEnabled")) {
                        MetagramPushTokenManager.setNotificationsEnabled(
                            applicationContext,
                            payload.optBoolean("notificationEnabled", true)
                        )
                    }
                    if (token.isNotEmpty()) {
                        MetagramPushTokenManager.syncAuthToken(applicationContext, token)
                        MetagramNotificationService.syncServiceState(applicationContext)
                        if (!isCalculatorLocked && MetagramPushTokenManager.isNotificationsEnabled(applicationContext)) {
                            requestNotificationPermissionIfNeeded(interactive = false)
                        }
                    }
                }
                "logout" -> {
                    MetagramPushTokenManager.syncAuthToken(applicationContext, null)
                    MetagramAppState.activeConversationId = null
                    MetagramNotificationService.stop(applicationContext)
                    MetagramIncomingRingtoneController.stopAll(applicationContext)
                    updateLockScreenCallVisibility(false)
                    audioHelper.abandonFocus()
                }
                "settings" -> {
                    val enabled = payload.optBoolean("notificationEnabled", true)
                    val requestPermission = payload.optBoolean("requestPermission", false)
                    MetagramPushTokenManager.setNotificationsEnabled(applicationContext, enabled)
                    if (!enabled) {
                        MetagramNotificationService.stop(applicationContext)
                        MetagramNotificationHelper.cancelAllChatAndCallNotifications(applicationContext)
                    } else {
                        MetagramNotificationService.syncServiceState(applicationContext)
                        if (requestPermission) {
                            requestNotificationPermissionIfNeeded(interactive = true)
                        }
                    }
                }
                "active_conversation" -> {
                    val convId = payload.optString("conversationId").trim()
                    MetagramAppState.activeConversationId = convId.ifBlank { null }
                    if (convId.isNotBlank()) {
                        MetagramNotificationHelper.dismissConversationNotifications(applicationContext, convId)
                    }
                }
                "show_message_notification" -> {
                    if (!MetagramPushTokenManager.isNotificationsEnabled(applicationContext)) return
                    val pushPayload = MetagramNotificationHelper.payloadFromJson(payload)
                    val bridgeDelayMs = if (pushPayload.timestampMillis > 0L) {
                        System.currentTimeMillis() - pushPayload.timestampMillis
                    } else {
                        0L
                    }
                    Log.i(
                        TAG,
                        "AndroidPush show_message_notification (conv=${pushPayload.conversationId}, msgId=${pushPayload.messageId}, bridgeDelayMs=$bridgeDelayMs)"
                    )
                    if (!MetagramPushPayload.shouldSuppressForegroundNotification(
                            payload = pushPayload,
                            isAppForeground = MetagramAppState.isForeground,
                            isInActiveCall = MetagramAppState.isInCall,
                            isCalculatorLocked = isCalculatorLocked,
                            activeConversationId = MetagramAppState.activeConversationId
                        )
                    ) {
                        MetagramNotificationHelper.showIncomingMessageNotification(applicationContext, pushPayload)
                    }
                }
                "peer_avatars" -> {
                    MetagramPushTokenManager.savePeerAvatars(applicationContext, payload.optJSONObject("avatars"))
                }
                "call_state" -> {
                    val state = payload.optString("state")
                    val convId = payload.optString("conversationId")
                    val isVideoCall = payload.optString("callType", "voice") == "video"
                    when (state) {
                        "ringing" -> {
                            val wasInCall = MetagramAppState.isInCall
                            val previousCallConvId = MetagramAppState.activeCallConversationId
                            MetagramAppState.isInCall = true
                            MetagramAppState.activeCallConversationId = convId.ifBlank { null }
                            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                            updateLockScreenCallVisibility(true)
                            if (!wasInCall) {
                                audioHelper.abandonFocus()
                            }
                            val shouldNotify = MetagramPushPayload.shouldShowIncomingCallNotification(
                                notificationsEnabledSetting = MetagramPushTokenManager.isNotificationsEnabled(applicationContext),
                                payloadAllowsNotification = payload.optBoolean("notificationEnabled", true),
                                conversationId = convId,
                                isInActiveCall = wasInCall,
                                activeCallConversationId = previousCallConvId
                            )
                            Log.i(
                                TAG,
                                "AndroidPush call_state=ringing (conv=$convId, video=$isVideoCall, shouldNotify=$shouldNotify, wasInCall=$wasInCall)"
                            )
                            if (shouldNotify) {
                                val callPayload = MetagramPushPayload.fromMap(
                                    mapOf(
                                        "type" to "call_incoming",
                                        "conversationId" to convId,
                                        "senderId" to payload.optString("senderId"),
                                        "senderName" to payload.optString("senderName").ifBlank { "User" },
                                        "senderAvatar" to payload.optString("senderAvatar"),
                                        "callType" to payload.optString("callType", "voice"),
                                        "timestamp" to System.currentTimeMillis().toString()
                                    )
                                )
                                MetagramNotificationHelper.showIncomingCallNotification(applicationContext, callPayload)
                            }
                        }
                        "connecting", "accepted" -> {
                            val targetConvId = convId.ifBlank { MetagramAppState.activeCallConversationId.orEmpty() }
                            MetagramAppState.isInCall = true
                            MetagramAppState.activeCallConversationId = targetConvId.ifBlank { null }
                            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                            MetagramNotificationHelper.dismissIncomingCallNotification(this, targetConvId)
                            if (targetConvId.isBlank()) {
                                MetagramIncomingRingtoneController.stopAll(applicationContext)
                            }
                            audioHelper.requestCallOrVoiceFocus(isCall = true, isVideoCall = isVideoCall)
                        }
                        "ended" -> {
                            val targetConvId = convId.ifBlank { MetagramAppState.activeCallConversationId.orEmpty() }
                            MetagramAppState.isInCall = false
                            MetagramAppState.activeCallConversationId = null
                            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                            updateLockScreenCallVisibility(false)
                            MetagramNotificationHelper.dismissIncomingCallNotification(this, targetConvId)
                            if (targetConvId.isBlank()) {
                                MetagramIncomingRingtoneController.stopAll(applicationContext)
                            }
                            audioHelper.abandonFocus()
                        }
                    }
                }
                "call_audio_route" -> {
                    if (MetagramAppState.isInCall) {
                        audioHelper.setSpeakerphone(payload.optBoolean("speaker", false))
                    }
                }
                "audio_idle" -> {
                    if (!MetagramAppState.isInCall) {
                        audioHelper.abandonFocus()
                    }
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun handleAndroidNativeBridgeMessage(rawJson: String) {
        try {
            val payload = JSONObject(rawJson)
            when (payload.optString("type")) {
                "theme" -> {
                    val theme = payload.optString("theme").lowercase()
                    if (theme == "calculator") {
                        if (!isCalculatorLocked) {
                            lockToNativeCalculator()
                        } else {
                            applySystemBarMode("calculator")
                        }
                    } else if (!isCalculatorLocked) {
                        applySystemBarMode(theme)
                    }
                }
                "lock_calculator" -> {
                    if (!isCalculatorLocked) {
                        lockToNativeCalculator()
                    }
                }
                "unlock_result" -> {
                    val unlocked = payload.optBoolean("unlocked", false)
                    val code = payload.optString("code", "")
                    pendingUnlockCode = null
                    loadingProgress.visibility = View.GONE
                    calcUnlockHint.visibility = View.GONE
                    if (unlocked) {
                        revealUnlockedWebView()
                    } else {
                        calculatorEngine.showCodeAsNormalResult(code)
                        updateCalculatorViews()
                    }
                }
                "share" -> {
                    launchNativeShare(
                        title = payload.optString("title", "Metagram"),
                        text = payload.optString("text", ""),
                        url = payload.optString("url", "")
                    )
                }
                "copy" -> {
                    copyTextToClipboard(payload.optString("text", ""))
                }
                "session_sync" -> {
                    val token = payload.optString("token").trim()
                    val userJson = payload.optString("userJson")
                    val offlineCode = payload.optString("offlineUnlockCode")
                    if (token.isNotEmpty()) {
                        MetagramPushTokenManager.saveSessionSnapshot(
                            applicationContext,
                            token,
                            userJson,
                            offlineCode
                        )
                        MetagramNotificationService.syncServiceState(applicationContext)
                    }
                }
                "logout" -> {
                    MetagramAppState.activeConversationId = null
                    MetagramPushTokenManager.markExplicitLogout(applicationContext)
                }
                "backend_reachable" -> {
                    forceLocalShellFallback = false
                    localShellFallbackAttempts = 0
                }
                "download_blob" -> {
                    val fileName = payload.optString("fileName", "metagram_file")
                    val mimeType = payload.optString("mimeType", "").ifBlank { null }
                    val dataUrl = payload.optString("dataUrl", "")
                    if (dataUrl.isNotBlank()) {
                        backgroundExecutor.execute {
                            downloadHelper.saveDataUrlDownload(fileName, mimeType, dataUrl)
                        }
                    }
                }
                "open_browser" -> {
                    val targetUrl = payload.optString("url", InAppBrowserActivity.DEFAULT_HOME_URL)
                        .ifBlank { InAppBrowserActivity.DEFAULT_HOME_URL }
                    val theme = payload.optString("theme", if (isDarkThemeActive()) "dark" else "light")
                    val payloadEmail = payload.optString("email", "").trim()
                    val resolvedEmail = payloadEmail.ifBlank {
                        runCatching {
                            val userJson = MetagramPushTokenManager.getStoredUserJson(applicationContext).orEmpty()
                            if (userJson.isNotBlank()) JSONObject(userJson).optString("email", "").trim() else ""
                        }.getOrDefault("")
                    }
                    CookieManager.getInstance().flush()
                    setWebNativeOverlayOpen(true)
                    try {
                        inAppBrowserLauncher.launch(
                            Intent(this, InAppBrowserActivity::class.java).apply {
                                putExtra(InAppBrowserActivity.EXTRA_URL, targetUrl)
                                putExtra(InAppBrowserActivity.EXTRA_THEME, theme)
                                putExtra(InAppBrowserActivity.EXTRA_USER_EMAIL, resolvedEmail)
                            }
                        )
                    } catch (_: Exception) {
                        setWebNativeOverlayOpen(false)
                    }
                }
                "open_browser_plus" -> {
                    val targetUrl = payload.optString("url", BrowserPlusActivity.DEFAULT_HOME_URL)
                        .ifBlank { BrowserPlusActivity.DEFAULT_HOME_URL }
                    val theme = payload.optString("theme", if (isDarkThemeActive()) "dark" else "light")
                    Log.i("METAGRAM_BROWSER_PLUS", "6. open_browser_plus command parsed, targetUrl: $targetUrl, launching BrowserPlusActivity")
                    CookieManager.getInstance().flush()
                    setWebNativeOverlayOpen(true)
                    try {
                        browserPlusLauncher.launch(
                            Intent(this, BrowserPlusActivity::class.java).apply {
                                putExtra(BrowserPlusActivity.EXTRA_URL, targetUrl)
                                putExtra(BrowserPlusActivity.EXTRA_THEME, theme)
                            }
                        )
                    } catch (e: Exception) {
                        Log.e("METAGRAM_BROWSER_PLUS", "Failed to launch BrowserPlusActivity", e)
                        setWebNativeOverlayOpen(false)
                    }
                }
                "google_auth" -> {
                    val clientId = payload.optString("clientId", "").trim()
                    val flow = payload.optString("flow", "auth").ifBlank { "auth" }
                    val emailHint = payload.optString("emailHint", "").trim()
                    val theme = payload.optString("theme", if (isDarkThemeActive()) "dark" else "light")
                    startNativeGoogleAuth(clientId, flow, emailHint, theme)
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun restorePersistedSessionIntoWebView(view: WebView?, triggerWebRestore: Boolean) {
        if (view == null || !isMainFrameProductionOrigin) return
        if (MetagramPushTokenManager.isExplicitlyLoggedOut(applicationContext)) return
        val storedToken = MetagramPushTokenManager.getStoredAuthToken(applicationContext) ?: return
        val storedUser = MetagramPushTokenManager.getStoredUserJson(applicationContext).orEmpty()
        val storedCode = MetagramPushTokenManager.getStoredOfflineUnlockCode(applicationContext).orEmpty()
        val quotedToken = JSONObject.quote(storedToken)
        val quotedUser = JSONObject.quote(storedUser)
        val quotedCode = JSONObject.quote(storedCode)
        val script = """
            (() => {
              try {
                const token = $quotedToken;
                const userJson = $quotedUser;
                const offlineCode = $quotedCode;
                if (token && !localStorage.getItem('chatToken')) {
                  localStorage.setItem('chatToken', token);
                }
                const prefix = token ? token.slice(0, 24) : '';
                if (prefix && userJson && !localStorage.getItem('cachedUser:' + prefix)) {
                  localStorage.setItem('cachedUser:' + prefix, userJson);
                }
                if (prefix && userJson && offlineCode && /^\d{6}$/.test(offlineCode)) {
                  try {
                    const parsed = JSON.parse(userJson);
                    if (parsed && parsed.id && !localStorage.getItem('offlinePrivacyCode:' + parsed.id + ':' + prefix)) {
                      localStorage.setItem('offlinePrivacyCode:' + parsed.id + ':' + prefix, offlineCode);
                    }
                  } catch {}
                }
                if (${if (triggerWebRestore) "true" else "false"} && typeof window.__metagramRestoreSessionIfNeeded === 'function') {
                  window.__metagramRestoreSessionIfNeeded();
                }
              } catch {}
            })()
        """.trimIndent()
        view.evaluateJavascript(script, null)
    }

    private fun syncAuthTokenFromWebView(view: WebView?) {
        if (!isWebViewOnProductionPage(view)) return
        val script = """
            (() => {
              const token = localStorage.getItem('chatToken') || '';
              if (!token) return JSON.stringify({ token: '' });
              const prefix = token.slice(0, 24);
              const userJson = localStorage.getItem('cachedUser:' + prefix) || '';
              let offlineCode = '';
              try {
                const parsed = userJson ? JSON.parse(userJson) : null;
                if (parsed && parsed.id) {
                  offlineCode = localStorage.getItem('offlinePrivacyCode:' + parsed.id + ':' + prefix) || '';
                }
              } catch {}
              return JSON.stringify({ token, userJson, offlineCode });
            })()
        """.trimIndent()
        view?.evaluateJavascript(script) { raw ->
            val unescaped = raw?.trim()?.let {
                if (it.startsWith("\"") && it.endsWith("\"") && it.length >= 2) {
                    JSONObject("{\"v\":$it}").optString("v", "")
                } else {
                    it
                }
            }.orEmpty()
            if (unescaped.isBlank() || unescaped == "null") return@evaluateJavascript
            val parsed = try {
                JSONObject(unescaped)
            } catch (_: Exception) {
                null
            }
            val token = parsed?.optString("token")?.trim().orEmpty()
            if (token.isNotBlank()) {
                MetagramPushTokenManager.saveSessionSnapshot(
                    applicationContext,
                    token,
                    parsed?.optString("userJson"),
                    parsed?.optString("offlineCode")
                )
            } else {
                restorePersistedSessionIntoWebView(view, triggerWebRestore = true)
            }
        }
    }

    inner class AndroidNativeBridge {
        @JavascriptInterface
        fun postMessage(rawJson: String?) {
            val raw = rawJson?.trim().orEmpty()
            Log.i("METAGRAM_BROWSER_PLUS", "4. AndroidNativeBridge.postMessage received: $raw")
            if (raw.isNotEmpty()) {
                runOnUiThread { handleAndroidNativeBridgeMessage(raw) }
            }
        }
    }

    inner class AndroidSessionBridge {
        @JavascriptInterface
        fun getPersistedSession(): String {
            if (!isMainFrameProductionOrigin) return "{}"
            return MetagramPushTokenManager.getSessionSnapshotJson(applicationContext)
        }

        @JavascriptInterface
        fun saveSession(token: String?, userJson: String?, offlineCode: String?) {
            if (!isMainFrameProductionOrigin) return
            val clean = token?.trim().orEmpty()
            if (clean.isEmpty()) return
            MetagramPushTokenManager.saveSessionSnapshot(
                applicationContext,
                clean,
                userJson,
                offlineCode
            )
        }

        @JavascriptInterface
        fun clearSession() {
            if (!isMainFrameProductionOrigin) return
            MetagramPushTokenManager.markExplicitLogout(applicationContext)
        }
    }

    inner class AndroidAppUpdateBridge {
        @JavascriptInterface
        fun checkForUpdates(ignoreDismissed: Boolean) {
            if (!isMainFrameProductionOrigin) return
            mainHandler.post {
                if (::appUpdateManager.isInitialized && !isCalculatorLocked && !isFinishing && !isDestroyed) {
                    appUpdateManager.checkForUpdates(
                        force = true,
                        ignoreOptionalDismissal = ignoreDismissed,
                        userInitiated = ignoreDismissed
                    )
                }
            }
        }

        @JavascriptInterface
        fun getInstalledVersionInfo(): String {
            if (!isMainFrameProductionOrigin) return "{}"
            return if (::appUpdateManager.isInitialized) {
                appUpdateManager.getInstalledVersionInfoJson()
            } else {
                JSONObject().apply {
                    put("applicationId", BuildConfig.APPLICATION_ID)
                    put("versionName", BuildConfig.VERSION_NAME)
                    put("versionCode", BuildConfig.VERSION_CODE)
                }.toString()
            }
        }

        @JavascriptInterface
        fun shareLatestApk() {
            if (!isMainFrameProductionOrigin) return
            mainHandler.post {
                if (::appUpdateManager.isInitialized && !isCalculatorLocked && !isFinishing && !isDestroyed) {
                    appUpdateManager.shareLatestVerifiedApk()
                }
            }
        }
    }

    inner class AndroidCallPiPBridge {
        @JavascriptInterface
        fun setCallState(videoActive: Boolean, muted: Boolean, cameraOff: Boolean) {
            if (!isMainFrameProductionOrigin) return
            isVideoCallForPiP = videoActive
            isCallMutedForPiP = muted
            isCallCameraOffForPiP = cameraOff
            mainHandler.post {
                syncCallPiPParams()
            }
        }

        @JavascriptInterface
        fun requestEnterPiP() {
            if (!isMainFrameProductionOrigin) return
            mainHandler.post {
                enterVideoCallPiPIfEligible()
            }
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (canEnterCallPiP()) {
            enterVideoCallPiPIfEligible()
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        val active = webView
        if (active != null && isWebViewOnProductionPage(active)) {
            active.evaluateJavascript(
                "window.__metagramSetPiPMode?.($isInPictureInPictureMode);",
                null
            )
        }
        if (!isInPictureInPictureMode) {
            if (isCalculatorLocked) {
                applySystemBarMode("calculator")
            } else {
                syncSystemBarsWithWebTheme(webView)
            }
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (isCalculatorLocked) {
            applySystemBarMode("calculator")
        } else {
            syncSystemBarsWithWebTheme(webView)
        }
    }

    override fun onStart() {
        super.onStart()
        registerNativeScreenCaptureCallback()
    }

    override fun onStop() {
        unregisterNativeScreenCaptureCallback()
        super.onStop()
    }

    private fun registerNativeScreenCaptureCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return
        if (screenCaptureCallbackRegistered) return
        registerScreenCaptureCallbackApi34()
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun registerScreenCaptureCallbackApi34() {
        val callback = (screenCaptureCallback as? Activity.ScreenCaptureCallback)
            ?: Activity.ScreenCaptureCallback { handleNativeScreenCapture() }.also {
                screenCaptureCallback = it
            }
        try {
            registerScreenCaptureCallback(mainExecutor, callback)
            screenCaptureCallbackRegistered = true
        } catch (err: Exception) {
            Log.w(TAG, "Unable to register ScreenCaptureCallback: ${err.message}")
        }
    }

    private fun unregisterNativeScreenCaptureCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return
        if (!screenCaptureCallbackRegistered) return
        unregisterScreenCaptureCallbackApi34()
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun unregisterScreenCaptureCallbackApi34() {
        val callback = screenCaptureCallback as? Activity.ScreenCaptureCallback ?: run {
            screenCaptureCallbackRegistered = false
            return
        }
        try {
            unregisterScreenCaptureCallback(callback)
        } catch (_: IllegalStateException) {
        } catch (err: Exception) {
            Log.w(TAG, "Unable to unregister ScreenCaptureCallback: ${err.message}")
        } finally {
            screenCaptureCallbackRegistered = false
        }
    }

    private fun handleNativeScreenCapture() {
        if (isCalculatorLocked || !MetagramAppState.isForeground) return
        val active = webView ?: return
        if (!isWebViewOnProductionPage(active)) return
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - lastScreenCaptureDispatchMs < 1500L) return
        lastScreenCaptureDispatchMs = now
        active.post {
            if (!isFinishing && !isDestroyed && !isCalculatorLocked && webView === active) {
                active.evaluateJavascript("window.__metagramOnNativeCapture?.('screenshot');", null)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        MetagramAppState.isForeground = true
        if (intent != null && intent.getBooleanExtra("lock_calculator", false)) {
            intent.removeExtra("lock_calculator")
            lockToNativeCalculator()
            return
        }
        MetagramAppState.isCalculatorLocked = isCalculatorLocked
        setWebNativeOverlayOpen(false)
        webView?.onResume()
        updateBackNavigationState()
        if (isCalculatorLocked) {
            applySystemBarMode("calculator")
        } else {
            syncSystemBarsWithWebTheme(webView)
        }
        syncAuthTokenFromWebView(webView)
        flushPendingBrowserShare()
        flushPendingGoogleAuthResult()
        scheduleCustomTabGoogleAuthRelayCheckIfNeeded()
        MetagramNotificationService.syncServiceState(applicationContext)
        if (::appUpdateManager.isInitialized && !isCalculatorLocked) {
            appUpdateManager.checkForUpdates()
        }
    }

    override fun onPause() {
        MetagramAppState.isForeground = false
        val active = webView
        if (!MetagramAppState.isInCall && !isCalculatorLocked && active != null && isWebViewOnProductionPage(active)) {
            active.evaluateJavascript("window.__metagramHandleAppBackground?.();", null)
        }
        syncAuthTokenFromWebView(active)
        CookieManager.getInstance().flush()
        if (!MetagramAppState.isInCall) {
            active?.onPause()
        }
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(STATE_CURRENT_URL, currentUrl)
        outState.putString(STATE_PENDING_GOOGLE_AUTH_FLOW, pendingGoogleAuthFlow)
        outState.putString(STATE_PENDING_GOOGLE_AUTH_STATE, pendingGoogleAuthState)
        outState.putBoolean(STATE_PENDING_GOOGLE_AUTH_BROWSER, pendingGoogleAuthViaCustomTab)
        val active = webView ?: return
        val webBundle = Bundle()
        active.saveState(webBundle)
        val parcel = android.os.Parcel.obtain()
        try {
            parcel.writeBundle(webBundle)
            if (parcel.dataSize() <= MAX_WEBVIEW_STATE_BYTES) {
                outState.putAll(webBundle)
            }
        } finally {
            parcel.recycle()
        }
    }

    private fun destroyCurrentWebView() {
        val current = webView ?: return
        webView = null
        (current.parent as? ViewGroup)?.removeView(current)
        current.stopLoading()
        current.destroy()
    }

    private fun updateLockScreenCallVisibility(enable: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(enable)
            setTurnScreenOn(enable)
        } else {
            @Suppress("DEPRECATION")
            if (enable) {
                window.addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                )
            } else {
                window.clearFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                )
            }
        }
    }

    override fun onDestroy() {
        MetagramAppState.isForeground = false
        updateLockScreenCallVisibility(false)
        if (callSyncReceiverRegistered) {
            try {
                unregisterReceiver(callSyncReceiver)
            } catch (_: IllegalArgumentException) {
            } finally {
                callSyncReceiverRegistered = false
            }
        }
        if (pipActionReceiverRegistered) {
            try {
                unregisterReceiver(pipActionReceiver)
            } catch (_: IllegalArgumentException) {
            } finally {
                pipActionReceiverRegistered = false
            }
        }
        mainHandler.removeCallbacksAndMessages(null)
        networkMonitor.stop()
        if (::appUpdateManager.isInitialized) {
            appUpdateManager.unregister()
        }
        downloadHelper.unregister()
        audioHelper.abandonFocus()
        popupDialog?.dismiss()
        popupDialog = null
        popupWebView?.destroy()
        popupWebView = null
        cancelFileChooser()
        pendingWebPermissionRequest?.deny()
        pendingWebPermissionRequest = null
        pendingNativeSharedMedia.clear()
        pendingBrowserSharePayload = null
        destroyCurrentWebView()
        transparentVideoPoster?.recycle()
        transparentVideoPoster = null
        backgroundExecutor.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "MetagramWebView"
        private const val ACTION_PIP_TOGGLE_MUTE = "com.calculator.app.action.PIP_TOGGLE_MUTE"
        private const val ACTION_PIP_END_CALL = "com.calculator.app.action.PIP_END_CALL"
        private const val PIP_REQ_TOGGLE_MUTE = 9011
        private const val PIP_REQ_END_CALL = 9012
        private const val STATE_CURRENT_URL = "state_current_url"
        private const val STATE_PENDING_GOOGLE_AUTH_FLOW = "state_pending_google_auth_flow"
        private const val STATE_PENDING_GOOGLE_AUTH_STATE = "state_pending_google_auth_state"
        private const val STATE_PENDING_GOOGLE_AUTH_BROWSER = "state_pending_google_auth_browser"
        private const val MAX_WEBVIEW_STATE_BYTES = 400 * 1024
        private const val INITIAL_REMOTE_FALLBACK_MS = 5500L
        private const val UNLOCK_WAIT_FALLBACK_MS = 3200L
        private const val SPLASH_SLOW_HINT_DELAY_MS = 5500L
        private const val SPLASH_HARD_TIMEOUT_MS = 18000L
        private const val READINESS_RETRY_DELAY_MS = 400L
        private const val MAX_READINESS_RETRIES = 4
        private const val MAX_LOCAL_FALLBACK_ATTEMPTS = 2
        private const val MAX_ADMIN_LOAD_RETRIES = 4
        private const val NATIVE_SHARED_MEDIA_PATH_PREFIX = "/__native_shared_media__/"
        private val EXTENSION_MIME_FALLBACKS = mapOf(
            "mp3" to "audio/mpeg",
            "m4a" to "audio/mp4",
            "aac" to "audio/aac",
            "wav" to "audio/wav",
            "ogg" to "audio/ogg",
            "mp4" to "video/mp4",
            "m4v" to "video/x-m4v",
            "mov" to "video/quicktime",
            "webm" to "video/webm",
            "mkv" to "video/x-matroska",
            "pdf" to "application/pdf",
            "doc" to "application/msword",
            "docx" to "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "xls" to "application/vnd.ms-excel",
            "xlsx" to "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "ppt" to "application/vnd.ms-powerpoint",
            "pptx" to "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "txt" to "text/plain",
            "zip" to "application/zip",
            "rar" to "application/vnd.rar",
            "7z" to "application/x-7z-compressed"
        )
    }
}
