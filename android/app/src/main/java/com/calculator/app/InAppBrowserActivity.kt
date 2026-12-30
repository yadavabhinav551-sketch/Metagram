package com.calculator.app

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.util.Base64
import android.util.Log
import android.util.TypedValue
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.PopupWindow
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class InAppBrowserActivity : AppCompatActivity() {

    private data class BrowserMediaCandidate(
        val kind: String,
        val url: String,
        val mimeType: String,
        val label: String,
        val posterUrl: String = ""
    )

    private lateinit var rootContainer: LinearLayout
    private lateinit var toolbar: LinearLayout
    private lateinit var backButton: TextView
    private lateinit var forwardButton: TextView
    private lateinit var securityIcon: TextView
    private lateinit var urlInput: EditText
    private lateinit var clearUrlButton: TextView
    private lateinit var refreshButton: TextView
    private lateinit var menuButton: TextView
    private lateinit var closeButton: TextView
    private lateinit var progressBar: ProgressBar
    private lateinit var authBanner: LinearLayout
    private lateinit var authBannerLabel: TextView
    private lateinit var authBannerButton: TextView
    private lateinit var authBannerDismiss: TextView
    private lateinit var quickBarContainer: LinearLayout
    private lateinit var shareToChatButton: TextView
    private val quickChipButtons = mutableListOf<TextView>()
    private lateinit var webViewContainer: FrameLayout
    private lateinit var webView: WebView

    private var fullscreenContainer: FrameLayout? = null
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var browserMenuPopup: PopupWindow? = null
    private lateinit var outerFrameLayout: FrameLayout
    private lateinit var floatingHButton: MetagramFloatingHButton

    private var darkMode = false
    private var desktopMode = false
    private var isLoading = false
    private var verifiedEmail = ""
    private var authBannerDismissed = false
    private var mobileUserAgent = ""
    private var desktopUserAgent =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    private var currentPageUrl = DEFAULT_HOME_URL
    private var lastTouchX = 0f
    private var lastTouchY = 0f
    private var isPreparingShare = false
    private val mediaExecutor = Executors.newSingleThreadExecutor()
    private val pendingBlobRequests = ConcurrentHashMap<String, BrowserMediaCandidate>()

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(uris)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val themeExtra = intent?.getStringExtra(EXTRA_THEME)?.lowercase().orEmpty()
        darkMode = when (themeExtra) {
            "dark" -> true
            "light" -> false
            else -> (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        }

        val rawEmail = intent?.getStringExtra(EXTRA_USER_EMAIL)?.trim().orEmpty()
        verifiedEmail = if (rawEmail.matches(Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))) rawEmail else ""

        CookieManager.getInstance().flush()
        val resolvedTarget = resolveAddressInput(intent?.getStringExtra(EXTRA_URL).orEmpty())
        val initialUrl = applyVerifiedEmailToGoogleUrl(
            resolvedTarget,
            verifiedEmail,
            hasGoogleSessionCookie()
        )
        currentPageUrl = initialUrl

        buildUi()
        configureWebView()
        applyThemeColors()
        setupBackNavigation()
        floatingHButton = MetagramFloatingHButton(this, outerFrameLayout, "pref_h_btn_in_app")
        floatingHButton.attach()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
            updateNavControls()
            updateAuthBannerVisibility()
        } else {
            loadAddress(initialUrl)
        }
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).toInt()
    }

    private fun makeToolbarButton(label: String, desc: String, textSizeSp: Float = 18f): TextView {
        return TextView(this).apply {
            text = label
            contentDescription = desc
            textSize = textSizeSp
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            isClickable = true
            isFocusable = true
            val size = dp(36)
            layoutParams = LinearLayout.LayoutParams(size, size).apply {
                marginEnd = dp(2)
            }
        }
    }

    private fun buildUi() {
        outerFrameLayout = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        rootContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(6), dp(6), dp(6), dp(6))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        }

        closeButton = makeToolbarButton("✕", "Close browser", 16f).apply {
            setOnClickListener { finish() }
        }
        backButton = makeToolbarButton("‹", "Back", 24f).apply {
            setOnClickListener {
                if (webView.canGoBack()) {
                    webView.goBack()
                }
            }
        }
        forwardButton = makeToolbarButton("›", "Forward", 24f).apply {
            setOnClickListener {
                if (webView.canGoForward()) {
                    webView.goForward()
                }
            }
        }

        val omniboxContainer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), 0, dp(6), 0)
            layoutParams = LinearLayout.LayoutParams(0, dp(38), 1f).apply {
                marginStart = dp(2)
                marginEnd = dp(4)
            }
            tag = "omnibox"
        }

        securityIcon = TextView(this).apply {
            text = "🔒"
            textSize = 12f
            setPadding(0, 0, dp(6), 0)
        }

        urlInput = EditText(this).apply {
            hint = "Search Google or type URL"
            background = null
            setSingleLine(true)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            textSize = 13.5f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_GO
            setSelectAllOnFocus(true)
            setPadding(0, dp(4), 0, dp(4))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnEditorActionListener { _, actionId, event ->
                val isGo = actionId == EditorInfo.IME_ACTION_GO ||
                    actionId == EditorInfo.IME_ACTION_SEARCH ||
                    actionId == EditorInfo.IME_ACTION_DONE ||
                    (event != null && event.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
                if (isGo) {
                    submitAddressBar()
                    true
                } else {
                    false
                }
            }
            setOnFocusChangeListener { _, hasFocus ->
                if (hasFocus) {
                    setText(currentPageUrl)
                    selectAll()
                    clearUrlButton.visibility = if (text.isNotEmpty()) View.VISIBLE else View.GONE
                } else {
                    clearUrlButton.visibility = View.GONE
                    syncOmniboxDisplayText()
                }
            }
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
                override fun afterTextChanged(s: Editable?) {
                    if (hasFocus()) {
                        clearUrlButton.visibility = if (!s.isNullOrEmpty()) View.VISIBLE else View.GONE
                    }
                }
            })
        }

        clearUrlButton = TextView(this).apply {
            text = "×"
            contentDescription = "Clear address"
            textSize = 17f
            gravity = Gravity.CENTER
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(dp(26), dp(26))
            setOnClickListener {
                urlInput.setText("")
                urlInput.requestFocus()
            }
        }

        omniboxContainer.addView(securityIcon)
        omniboxContainer.addView(urlInput)
        omniboxContainer.addView(clearUrlButton)

        refreshButton = makeToolbarButton("↻", "Refresh", 17f).apply {
            setOnClickListener {
                if (isLoading) {
                    webView.stopLoading()
                } else {
                    webView.reload()
                }
            }
        }

        menuButton = makeToolbarButton("⋮", "Browser menu", 18f).apply {
            setOnClickListener { showBrowserMenu(it) }
        }

        toolbar.addView(closeButton)
        toolbar.addView(backButton)
        toolbar.addView(forwardButton)
        toolbar.addView(omniboxContainer)
        toolbar.addView(refreshButton)
        toolbar.addView(menuButton)

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progress = 0
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(3)
            )
            progressTintList = ColorStateList.valueOf(Color.parseColor("#00A884"))
        }

        authBanner = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            visibility = View.GONE
            setPadding(dp(12), dp(6), dp(8), dp(6))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        }
        authBannerLabel = TextView(this).apply {
            textSize = 12.5f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(8)
            }
        }
        authBannerButton = TextView(this).apply {
            text = "Sign in"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(12), dp(5), dp(12), dp(5))
            setOnClickListener {
                if (verifiedEmail.isNotBlank()) {
                    loadAddress(buildGoogleAccountSignInUrl(verifiedEmail, currentPageUrl))
                }
            }
        }
        authBannerDismiss = TextView(this).apply {
            text = "✕"
            contentDescription = "Dismiss sign in bar"
            textSize = 14f
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(dp(28), dp(28)).apply {
                marginStart = dp(4)
            }
            setOnClickListener {
                authBannerDismissed = true
                authBanner.visibility = View.GONE
            }
        }
        authBanner.addView(authBannerLabel)
        authBanner.addView(authBannerButton)
        authBanner.addView(authBannerDismiss)

        quickBarContainer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(8), dp(4), dp(8), dp(6))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        }

        val quickLinksScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(6)
            }
        }
        val quickLinksRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        fun makeQuickChip(label: String, targetUrl: String, accentHex: String? = null): TextView {
            val dotPrefix = if (accentHex != null) "● " else ""
            val fullText = "$dotPrefix$label"
            val chip = TextView(this).apply {
                text = if (accentHex != null) {
                    android.text.SpannableString(fullText).apply {
                        setSpan(
                            android.text.style.ForegroundColorSpan(Color.parseColor(accentHex)),
                            0,
                            1,
                            android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                        )
                    }
                } else {
                    label
                }
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                setSingleLine(true)
                setPadding(dp(10), dp(5), dp(10), dp(5))
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    marginEnd = dp(6)
                }
                setOnClickListener {
                    val resolved = if (targetUrl == DEFAULT_HOME_URL) {
                        applyVerifiedEmailToGoogleUrl(
                            DEFAULT_HOME_URL,
                            verifiedEmail,
                            hasGoogleSessionCookie()
                        )
                    } else {
                        targetUrl
                    }
                    loadAddress(resolved)
                }
            }
            quickChipButtons.add(chip)
            return chip
        }

        quickLinksRow.addView(makeQuickChip("Snapchat", SNAPCHAT_URL, "#FFB800"))
        quickLinksRow.addView(makeQuickChip("Instagram", INSTAGRAM_URL, "#E1306C"))
        quickLinksRow.addView(makeQuickChip("Google", DEFAULT_HOME_URL, "#4285F4"))
        quickLinksRow.addView(makeQuickChip("YouTube", YOUTUBE_URL, "#FF0000"))
        quickLinksScroll.addView(quickLinksRow)

        shareToChatButton = TextView(this).apply {
            text = "↗ Share to Chat"
            contentDescription = "Share image or video to chat"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setSingleLine(true)
            setPadding(dp(11), dp(5), dp(11), dp(5))
            setOnClickListener { openMediaSharePicker() }
        }

        quickBarContainer.addView(quickLinksScroll)
        quickBarContainer.addView(shareToChatButton)

        webViewContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        webViewContainer.addView(webView)

        rootContainer.addView(toolbar)
        rootContainer.addView(progressBar)
        rootContainer.addView(authBanner)
        rootContainer.addView(quickBarContainer)
        rootContainer.addView(webViewContainer)

        outerFrameLayout.addView(rootContainer)
        setContentView(outerFrameLayout)

        ViewCompat.setOnApplyWindowInsetsListener(outerFrameLayout) { view, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val bottom = maxOf(systemBars.bottom, ime.bottom)
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottom)
            insets
        }
    }

    private fun applyThemeColors() {
        val bgColor = if (darkMode) Color.parseColor("#0B141A") else Color.parseColor("#FFFFFF")
        val barColor = if (darkMode) Color.parseColor("#111B21") else Color.parseColor("#F7F8FA")
        val pillColor = if (darkMode) Color.parseColor("#202C33") else Color.parseColor("#EBEEF0")
        val textColor = if (darkMode) Color.parseColor("#E9EDEF") else Color.parseColor("#111B21")
        val mutedColor = if (darkMode) Color.parseColor("#8696A0") else Color.parseColor("#54656F")
        val bannerBgColor = if (darkMode) Color.parseColor("#16232B") else Color.parseColor("#EBF7F4")

        rootContainer.setBackgroundColor(bgColor)
        toolbar.setBackgroundColor(barColor)
        quickBarContainer.setBackgroundColor(barColor)
        authBanner.setBackgroundColor(bannerBgColor)
        authBannerLabel.setTextColor(textColor)
        authBannerDismiss.setTextColor(mutedColor)
        authBannerButton.setTextColor(Color.WHITE)
        authBannerButton.background = GradientDrawable().apply {
            setColor(Color.parseColor("#00A884"))
            cornerRadius = dp(14).toFloat()
        }

        quickChipButtons.forEach { chip ->
            chip.setTextColor(textColor)
            chip.background = GradientDrawable().apply {
                setColor(pillColor)
                cornerRadius = dp(16).toFloat()
            }
        }
        shareToChatButton.setTextColor(Color.WHITE)
        shareToChatButton.background = GradientDrawable().apply {
            setColor(Color.parseColor("#00A884"))
            cornerRadius = dp(16).toFloat()
        }

        val omnibox = toolbar.findViewWithTag<View>("omnibox")
        omnibox?.background = GradientDrawable().apply {
            setColor(pillColor)
            cornerRadius = dp(20).toFloat()
        }

        urlInput.setTextColor(textColor)
        urlInput.setHintTextColor(mutedColor)
        clearUrlButton.setTextColor(mutedColor)
        closeButton.setTextColor(textColor)
        refreshButton.setTextColor(textColor)
        menuButton.setTextColor(textColor)
        updateNavControls()

        @Suppress("DEPRECATION")
        window.statusBarColor = barColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = bgColor
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !darkMode
        controller.isAppearanceLightNavigationBars = !darkMode
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    private fun configureWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(true)
        settings.builtInZoomControls = true
        settings.displayZoomControls = false
        settings.setSupportMultipleWindows(true)
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW

        val defaultUa = settings.userAgentString.orEmpty()
        mobileUserAgent = defaultUa.replace("; wv)", ")").replace(" wv ", " ")
        applyUserAgentForUrl(currentPageUrl)

        if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) {
            WebSettingsCompat.setSafeBrowsingEnabled(settings, true)
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        webView.addJavascriptInterface(
            object {
                @JavascriptInterface
                fun onBlobMediaData(requestId: String, dataUrl: String?, mimeType: String?) {
                    val candidate = pendingBlobRequests.remove(requestId) ?: return
                    if (dataUrl.isNullOrBlank() || !dataUrl.startsWith("data:")) {
                        runOnUiThread {
                            if (candidate.posterUrl.startsWith("http")) {
                                startSharingMediaCandidate(
                                    BrowserMediaCandidate(
                                        kind = "image",
                                        url = candidate.posterUrl,
                                        mimeType = "image/jpeg",
                                        label = "Video thumbnail"
                                    )
                                )
                            } else {
                                isPreparingShare = false
                                promptLinkFallback("This stream cannot be downloaded directly. Share page link to Chat instead?")
                            }
                        }
                        return
                    }
                    mediaExecutor.execute {
                        decodeDataUrlAndReturnMedia(dataUrl, mimeType ?: candidate.mimeType, candidate.kind)
                    }
                }
            },
            "__MetagramBrowserMedia"
        )

        webView.setOnTouchListener { _, event ->
            if (event.actionMasked == MotionEvent.ACTION_DOWN || event.actionMasked == MotionEvent.ACTION_POINTER_DOWN) {
                lastTouchX = event.x
                lastTouchY = event.y
            }
            false
        }

        webView.setOnLongClickListener {
            handleWebViewLongPress()
        }

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url ?: return false
                val urlStr = uri.toString()
                val scheme = uri.scheme?.lowercase().orEmpty()

                if (scheme == "https" || scheme == "http") {
                    if (isPasskeyDomain(urlStr)) {
                        launchCustomTab(urlStr)
                        return true
                    }
                    if (scheme == "http") {
                        val upgraded = uri.buildUpon().scheme("https").build().toString()
                        applyUserAgentForUrl(upgraded)
                        view.loadUrl(upgraded)
                        return true
                    }
                    applyUserAgentForUrl(urlStr)
                    return false
                }
                if (scheme == "intent") {
                    val fallbackUrl = runCatching {
                        val parsedIntent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                        parsedIntent.getStringExtra("browser_fallback_url")
                    }.getOrNull()
                    if (!fallbackUrl.isNullOrBlank() &&
                        (fallbackUrl.startsWith("https://") || fallbackUrl.startsWith("http://"))
                    ) {
                        val safeFallback = if (fallbackUrl.startsWith("http://")) {
                            fallbackUrl.replaceFirst("http://", "https://")
                        } else {
                            fallbackUrl
                        }
                        loadAddress(safeFallback)
                    }
                    return true
                }
                if (scheme in setOf("file", "javascript", "vbscript", "content")) {
                    return true
                }
                if (request.isRedirect && scheme in setOf("instagram", "snapchat", "snssdk1233")) {
                    return true
                }
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this@InAppBrowserActivity, "Cannot open link", Toast.LENGTH_SHORT).show()
                }
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                isLoading = true
                if (!url.isNullOrBlank()) {
                    currentPageUrl = url
                }
                refreshButton.text = "✕"
                progressBar.visibility = View.VISIBLE
                progressBar.progress = 15
                syncOmniboxDisplayText()
                updateNavControls()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                isLoading = false
                if (!url.isNullOrBlank()) {
                    currentPageUrl = url
                }
                refreshButton.text = "↻"
                progressBar.visibility = View.GONE
                CookieManager.getInstance().flush()
                syncOmniboxDisplayText()
                updateNavControls()
                updateAuthBannerVisibility()
                injectVerifiedGoogleAccountPrefill(view, url)
            }

            override fun onReceivedSslError(
                view: WebView,
                handler: SslErrorHandler,
                error: SslError?
            ) {
                handler.cancel()
                Toast.makeText(
                    this@InAppBrowserActivity,
                    "Secure connection failed for this site.",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else if (newProgress >= 100) {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                syncOmniboxDisplayText()
            }

            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                val tempWebView = WebView(this@InAppBrowserActivity)
                tempWebView.webViewClient = object : WebViewClientCompat() {
                    override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                        val target = req.url?.toString().orEmpty()
                        if (target.startsWith("https://")) {
                            webView.loadUrl(target)
                        } else if (target.startsWith("http://")) {
                            webView.loadUrl(target.replaceFirst("http://", "https://"))
                        }
                        v.destroy()
                        return true
                    }
                }
                transport.webView = tempWebView
                resultMsg.sendToTarget()
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                }
                return try {
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    filePathCallback = null
                    false
                }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                val container = FrameLayout(this@InAppBrowserActivity).apply {
                    setBackgroundColor(Color.BLACK)
                    layoutParams = FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                    )
                }
                container.addView(view)
                fullscreenContainer = container
                (window.decorView as? FrameLayout)?.addView(container)
            }

            override fun onHideCustomView() {
                val container = fullscreenContainer ?: return
                (window.decorView as? FrameLayout)?.removeView(container)
                fullscreenContainer = null
                customView = null
                customViewCallback?.onCustomViewHidden()
                customViewCallback = null
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            enqueueBrowserDownload(url, userAgent, contentDisposition, mimeType)
        }
    }

    private fun enqueueBrowserDownload(
        url: String?,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?
    ) {
        val raw = url?.trim().orEmpty()
        if (!raw.startsWith("https://") && !raw.startsWith("http://")) {
            Toast.makeText(this, "Unsupported download link", Toast.LENGTH_SHORT).show()
            return
        }
        val safeUrl = if (raw.startsWith("http://")) raw.replaceFirst("http://", "https://") else raw
        val fileName = URLUtil.guessFileName(safeUrl, contentDisposition, mimeType)
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
        try {
            val request = DownloadManager.Request(Uri.parse(safeUrl)).apply {
                if (!mimeType.isNullOrBlank()) setMimeType(mimeType)
                val cookie = CookieManager.getInstance().getCookie(safeUrl)
                if (!cookie.isNullOrBlank()) addRequestHeader("Cookie", cookie)
                if (!userAgent.isNullOrBlank()) addRequestHeader("User-Agent", userAgent)
                setTitle(fileName)
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "CalculatorBrowser/$fileName")
                } else {
                    setDestinationInExternalFilesDir(this@InAppBrowserActivity, Environment.DIRECTORY_DOWNLOADS, fileName)
                }
            }
            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(request)
            Toast.makeText(this, "Downloading $fileName", Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Could not start download", Toast.LENGTH_SHORT).show()
        }
    }

    private fun isPasskeyDomain(url: String): Boolean {
        val host = Uri.parse(url).host?.lowercase().orEmpty()
        return host == "instagram.com" || host.endsWith(".instagram.com")
    }

    private fun launchCustomTab(url: String) {
        try {
            val toolbarColor = if (darkMode) Color.parseColor("#111B21") else Color.parseColor("#FFFFFF")
            val params = CustomTabColorSchemeParams.Builder()
                .setToolbarColor(toolbarColor)
                .build()
            val customTabsIntent = CustomTabsIntent.Builder()
                .setDefaultColorSchemeParams(params)
                .setShowTitle(true)
                .setUrlBarHidingEnabled(false)
                .build()
            customTabsIntent.launchUrl(this, Uri.parse(url))
        } catch (e: Exception) {
            Log.e("METAGRAM_IN_APP_BROWSER", "Failed to launch Custom Tab for $url", e)
        }
    }

    private fun submitAddressBar() {
        val target = resolveAddressInput(urlInput.text?.toString().orEmpty())
        urlInput.clearFocus()
        hideKeyboard()
        loadAddress(target)
    }

    private fun applyUserAgentForUrl(url: String) {
        if (!::webView.isInitialized || mobileUserAgent.isEmpty()) return
        val host = runCatching { Uri.parse(url).host?.lowercase().orEmpty() }.getOrDefault("")
        val wantDesktop = desktopMode || shouldUseDesktopUaForHost(host)
        val targetUa = if (wantDesktop) desktopUserAgent else mobileUserAgent
        if (webView.settings.userAgentString != targetUa) {
            webView.settings.userAgentString = targetUa
        }
    }

    private fun loadAddress(url: String) {
        val normalized = applyVerifiedEmailToGoogleUrl(
            url,
            verifiedEmail,
            hasGoogleSessionCookie()
        )
        if (isPasskeyDomain(normalized)) {
            launchCustomTab(normalized)
            return
        }
        currentPageUrl = normalized
        applyUserAgentForUrl(normalized)
        syncOmniboxDisplayText()
        webView.loadUrl(normalized)
    }

    private fun handleWebViewLongPress(): Boolean {
        val hit = webView.hitTestResult
        val hitType = hit.type
        val hitExtra = hit.extra?.trim().orEmpty()
        if ((hitType == WebView.HitTestResult.IMAGE_TYPE || hitType == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) &&
            (hitExtra.startsWith("http://") || hitExtra.startsWith("https://") || hitExtra.startsWith("data:image/"))
        ) {
            showSingleMediaActionDialog(
                BrowserMediaCandidate(
                    kind = "image",
                    url = hitExtra,
                    mimeType = "image/*",
                    label = "Photo"
                )
            )
            return true
        }

        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        val cssX = (lastTouchX / density).toInt()
        val cssY = (lastTouchY / density).toInt()
        val script = """
            (() => {
              try {
                const els = document.elementsFromPoint($cssX, $cssY) || [];
                for (const el of els) {
                  const tag = (el.tagName || '').toUpperCase();
                  if (tag === 'VIDEO') {
                    const src = el.currentSrc || el.src || el.querySelector('source')?.src || '';
                    const poster = el.poster || '';
                    if (src || poster) {
                      return JSON.stringify({ kind: 'video', url: src || poster, mimeType: src ? 'video/*' : 'image/jpeg', posterUrl: poster, label: 'Video' });
                    }
                  }
                  if (tag === 'IMG') {
                    const src = el.currentSrc || el.src || '';
                    if (src) {
                      return JSON.stringify({ kind: 'image', url: src, mimeType: 'image/*', posterUrl: '', label: 'Photo' });
                    }
                  }
                  const innerVideo = el.querySelector && el.querySelector('video');
                  if (innerVideo) {
                    const r = innerVideo.getBoundingClientRect();
                    if ($cssX >= r.left && $cssX <= r.right && $cssY >= r.top && $cssY <= r.bottom) {
                      const src = innerVideo.currentSrc || innerVideo.src || innerVideo.querySelector('source')?.src || '';
                      const poster = innerVideo.poster || '';
                      if (src || poster) {
                        return JSON.stringify({ kind: 'video', url: src || poster, mimeType: src ? 'video/*' : 'image/jpeg', posterUrl: poster, label: 'Video' });
                      }
                    }
                  }
                  const innerImg = el.querySelector && el.querySelector('img');
                  if (innerImg) {
                    const r = innerImg.getBoundingClientRect();
                    if ($cssX >= r.left && $cssX <= r.right && $cssY >= r.top && $cssY <= r.bottom) {
                      const src = innerImg.currentSrc || innerImg.src || '';
                      if (src) {
                        return JSON.stringify({ kind: 'image', url: src, mimeType: 'image/*', posterUrl: '', label: 'Photo' });
                      }
                    }
                  }
                }
              } catch {}
              return '';
            })();
        """.trimIndent()
        webView.evaluateJavascript(script) { rawResult ->
            val unquoted = parseJsStringResult(rawResult)
            if (unquoted.isBlank()) return@evaluateJavascript
            val json = runCatching { JSONObject(unquoted) }.getOrNull() ?: return@evaluateJavascript
            val mediaUrl = json.optString("url").trim()
            if (mediaUrl.isBlank()) return@evaluateJavascript
            showSingleMediaActionDialog(
                BrowserMediaCandidate(
                    kind = json.optString("kind", "image"),
                    url = mediaUrl,
                    mimeType = json.optString("mimeType", "image/*"),
                    label = json.optString("label", "Media"),
                    posterUrl = json.optString("posterUrl", "")
                )
            )
        }
        return false
    }

    private fun showSingleMediaActionDialog(candidate: BrowserMediaCandidate) {
        val kindLabel = if (candidate.kind == "video") "video" else "photo"
        val items = mutableListOf("Share $kindLabel to Chat")
        val canCopyUrl = candidate.url.startsWith("http://") || candidate.url.startsWith("https://")
        if (canCopyUrl) items.add("Copy $kindLabel link")

        AlertDialog.Builder(this, browserAlertDialogTheme())
            .setTitle("Share from Browser")
            .setItems(items.toTypedArray()) { _, which ->
                when (which) {
                    0 -> startSharingMediaCandidate(candidate)
                    1 -> if (canCopyUrl) {
                        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cm.setPrimaryClip(ClipData.newPlainText("Media URL", candidate.url))
                        Toast.makeText(this, "Link copied", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun openMediaSharePicker() {
        if (isPreparingShare) {
            Toast.makeText(this, "Preparing media...", Toast.LENGTH_SHORT).show()
            return
        }
        val script = """
            (() => {
              const out = [];
              const seen = new Set();
              const vw = window.innerWidth || 360;
              const vh = window.innerHeight || 640;
              const add = (kind, url, mimeType, label, posterUrl, score) => {
                const clean = String(url || '').trim();
                if (!clean || clean.startsWith('javascript:') || seen.has(clean)) return;
                seen.add(clean);
                out.push({ kind, url: clean, mimeType, label, posterUrl: posterUrl || '', score });
              };
              const inViewScore = (rect) => {
                if (!rect || rect.width < 40 || rect.height < 40) return -1;
                const overlapX = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
                const overlapY = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
                const visibleArea = overlapX * overlapY;
                return visibleArea > 0 ? visibleArea : (rect.width * rect.height) * 0.1;
              };
              const videos = Array.from(document.querySelectorAll('video'));
              videos.forEach((v, idx) => {
                const src = v.currentSrc || v.src || v.querySelector('source')?.src || '';
                const poster = v.poster || '';
                const rect = v.getBoundingClientRect();
                const score = inViewScore(rect) + (v.paused ? 50000 : 250000);
                if (src) {
                  const status = v.paused ? 'Video' : 'Playing video';
                  add('video', src, 'video/*', `${'$'}{status} ${'$'}{idx + 1}`, poster, score);
                } else if (poster) {
                  add('image', poster, 'image/jpeg', `Video thumbnail ${'$'}{idx + 1}`, '', score * 0.5);
                }
              });
              const pickBestImgUrl = (img) => {
                const srcset = (img.getAttribute('srcset') || '').trim();
                if (srcset) {
                  const parts = srcset.split(',').map((s) => s.trim().split(/\s+/)).filter((p) => p[0]);
                  if (parts.length) return parts[parts.length - 1][0];
                }
                return img.currentSrc || img.src || '';
              };
              const imgs = Array.from(document.querySelectorAll('img'));
              imgs.forEach((img) => {
                const rect = img.getBoundingClientRect();
                const nw = img.naturalWidth || 0;
                const nh = img.naturalHeight || 0;
                if ((nw > 0 && nw < 100) || (nh > 0 && nh < 100)) return;
                if (rect.width < 80 || rect.height < 80) return;
                const url = pickBestImgUrl(img);
                const alt = (img.alt || '').trim().slice(0, 28);
                const dims = nw && nh ? ` (${'$'}{nw}×${'$'}{nh})` : '';
                const label = alt ? `Photo: ${'$'}{alt}${'$'}{dims}` : `Photo${'$'}{dims}`;
                add('image', url, 'image/*', label, '', inViewScore(rect));
              });
              const ogVideo = document.querySelector('meta[property="og:video"], meta[property="og:video:url"], meta[property="og:video:secure_url"]')?.content;
              if (ogVideo) add('video', ogVideo, 'video/mp4', 'Page video', '', 1000);
              const ogImg = document.querySelector('meta[property="og:image"], meta[property="og:image:secure_url"]')?.content;
              if (ogImg) add('image', ogImg, 'image/jpeg', 'Page preview image', '', 500);
              out.sort((a, b) => b.score - a.score);
              return JSON.stringify(out.slice(0, 10));
            })();
        """.trimIndent()
        webView.evaluateJavascript(script) { rawResult ->
            val unquoted = parseJsStringResult(rawResult)
            val candidates = mutableListOf<BrowserMediaCandidate>()
            if (unquoted.isNotBlank()) {
                val arr = runCatching { JSONArray(unquoted) }.getOrNull()
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        val url = obj.optString("url").trim()
                        if (url.isNotBlank()) {
                            candidates.add(
                                BrowserMediaCandidate(
                                    kind = obj.optString("kind", "image"),
                                    url = url,
                                    mimeType = obj.optString("mimeType", "image/*"),
                                    label = obj.optString("label", "Media ${i + 1}"),
                                    posterUrl = obj.optString("posterUrl", "")
                                )
                            )
                        }
                    }
                }
            }
            presentMediaChoices(candidates)
        }
    }

    private fun presentMediaChoices(candidates: List<BrowserMediaCandidate>) {
        if (candidates.isEmpty()) {
            promptLinkFallback("No downloadable photo or video was detected on this screen. Share the current page link to Chat?")
            return
        }
        val labels = candidates.map { item ->
            val icon = if (item.kind == "video") "🎬" else "🖼"
            "$icon ${item.label}"
        }.toMutableList()
        labels.add("🔗 Share current page link")

        AlertDialog.Builder(this, browserAlertDialogTheme())
            .setTitle("Share to Chat")
            .setItems(labels.toTypedArray()) { _, which ->
                if (which < candidates.size) {
                    startSharingMediaCandidate(candidates[which])
                } else {
                    returnSharedLinkToChat()
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun promptLinkFallback(message: String) {
        AlertDialog.Builder(this, browserAlertDialogTheme())
            .setTitle("Share to Chat")
            .setMessage(message)
            .setPositiveButton("Share Link") { _, _ -> returnSharedLinkToChat() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun returnSharedLinkToChat() {
        val title = webView.title?.trim().orEmpty()
        val text = if (title.isNotBlank() && title != currentPageUrl) {
            "$title\n$currentPageUrl"
        } else {
            currentPageUrl
        }
        setResult(
            Activity.RESULT_OK,
            Intent().apply {
                putExtra(EXTRA_SHARED_TEXT, text)
                putExtra(EXTRA_SHARED_SOURCE_URL, currentPageUrl)
            }
        )
        finish()
    }

    private fun startSharingMediaCandidate(candidate: BrowserMediaCandidate) {
        isPreparingShare = true
        Toast.makeText(this, "Preparing ${if (candidate.kind == "video") "video" else "photo"} for Chat...", Toast.LENGTH_SHORT).show()
        val url = candidate.url.trim()
        if (url.startsWith("data:", ignoreCase = true)) {
            mediaExecutor.execute {
                decodeDataUrlAndReturnMedia(url, candidate.mimeType, candidate.kind)
            }
            return
        }
        if (url.startsWith("blob:", ignoreCase = true)) {
            val requestId = UUID.randomUUID().toString()
            pendingBlobRequests[requestId] = candidate
            val quotedId = JSONObject.quote(requestId)
            val quotedUrl = JSONObject.quote(url)
            val fetchBlobScript = """
                (async () => {
                  try {
                    const res = await fetch($quotedUrl);
                    const blob = await res.blob();
                    if (blob.size > 25 * 1024 * 1024) {
                      window.__MetagramBrowserMedia?.onBlobMediaData($quotedId, '', '');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      window.__MetagramBrowserMedia?.onBlobMediaData($quotedId, String(reader.result || ''), blob.type || '');
                    };
                    reader.onerror = () => {
                      window.__MetagramBrowserMedia?.onBlobMediaData($quotedId, '', '');
                    };
                    reader.readAsDataURL(blob);
                  } catch {
                    window.__MetagramBrowserMedia?.onBlobMediaData($quotedId, '', '');
                  }
                })();
            """.trimIndent()
            webView.evaluateJavascript(fetchBlobScript, null)
            return
        }
        if (url.startsWith("http://") || url.startsWith("https://")) {
            val ua = webView.settings.userAgentString ?: mobileUserAgent
            val referer = currentPageUrl
            mediaExecutor.execute {
                downloadAndReturnMedia(url, ua, referer, candidate)
            }
            return
        }
        isPreparingShare = false
        promptLinkFallback("Unsupported media format. Share the page link to Chat instead?")
    }

    private fun downloadAndReturnMedia(
        rawUrl: String,
        userAgent: String,
        referer: String,
        candidate: BrowserMediaCandidate
    ) {
        try {
            var current = if (rawUrl.startsWith("http://")) rawUrl.replaceFirst("http://", "https://") else rawUrl
            var connection: HttpURLConnection? = null
            var redirects = 0
            while (redirects < 5) {
                val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 15000
                    readTimeout = 30000
                    requestMethod = "GET"
                    setRequestProperty("User-Agent", userAgent)
                    if (referer.startsWith("http")) setRequestProperty("Referer", referer)
                    val cookies = CookieManager.getInstance().getCookie(current)
                    if (!cookies.isNullOrBlank()) setRequestProperty("Cookie", cookies)
                }
                val code = conn.responseCode
                if (code in 300..399) {
                    val location = conn.getHeaderField("Location")?.trim().orEmpty()
                    conn.disconnect()
                    if (location.isBlank()) throw IllegalStateException("Empty redirect")
                    current = URL(URL(current), location).toString()
                    if (current.startsWith("http://")) {
                        current = current.replaceFirst("http://", "https://")
                    }
                    redirects++
                    continue
                }
                connection = conn
                break
            }

            val conn = connection ?: throw IllegalStateException("Connection failed")
            if (conn.responseCode !in 200..299) {
                conn.disconnect()
                throw IllegalStateException("HTTP ${conn.responseCode}")
            }

            val headerMime = conn.contentType?.substringBefore(';')?.trim()?.lowercase().orEmpty()
            val (kind, ext, resolvedMime) = inferMediaKindAndExtension(
                contentType = headerMime.ifBlank { candidate.mimeType },
                url = current,
                fallbackKind = candidate.kind
            )
            if (!resolvedMime.startsWith("image/") && !resolvedMime.startsWith("video/")) {
                conn.disconnect()
                throw IllegalStateException("Not an image or video ($resolvedMime)")
            }

            val dir = prepareSharedMediaCacheDir()
            val fileName = deriveMediaFileName(current, ext, kind)
            val outFile = File(dir, "${UUID.randomUUID()}_$fileName")
            val maxBytes = 100L * 1024L * 1024L
            var totalBytes = 0L
            conn.inputStream.use { input ->
                FileOutputStream(outFile).use { output ->
                    val buffer = ByteArray(8192)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        totalBytes += read
                        if (totalBytes > maxBytes) {
                            throw IllegalStateException("Media exceeds 100 MB limit")
                        }
                        output.write(buffer, 0, read)
                    }
                }
            }
            conn.disconnect()
            if (totalBytes == 0L) {
                outFile.delete()
                throw IllegalStateException("Empty file")
            }
            deliverSharedMediaResult(outFile, fileName, resolvedMime, kind)
        } catch (_: Exception) {
            runOnUiThread {
                isPreparingShare = false
                if (candidate.posterUrl.startsWith("http") && candidate.posterUrl != rawUrl) {
                    startSharingMediaCandidate(
                        BrowserMediaCandidate(
                            kind = "image",
                            url = candidate.posterUrl,
                            mimeType = "image/jpeg",
                            label = "Video thumbnail"
                        )
                    )
                } else {
                    promptLinkFallback("Could not download this media directly. Share page link to Chat instead?")
                }
            }
        }
    }

    private fun decodeDataUrlAndReturnMedia(dataUrl: String, fallbackMime: String, fallbackKind: String) {
        try {
            val commaIdx = dataUrl.indexOf(',')
            if (commaIdx <= 5) throw IllegalArgumentException("Invalid data URL")
            val header = dataUrl.substring(5, commaIdx)
            val mime = header.substringBefore(';').trim().lowercase().ifBlank { fallbackMime }
            val isBase64 = header.contains(";base64", ignoreCase = true)
            val payload = dataUrl.substring(commaIdx + 1)
            val bytes = if (isBase64) Base64.decode(payload, Base64.DEFAULT) else payload.toByteArray()
            if (bytes.isEmpty()) throw IllegalStateException("Empty media")
            val (kind, ext, resolvedMime) = inferMediaKindAndExtension(mime, "", fallbackKind)
            val dir = prepareSharedMediaCacheDir()
            val fileName = "${kind}_${System.currentTimeMillis()}.$ext"
            val outFile = File(dir, "${UUID.randomUUID()}_$fileName")
            FileOutputStream(outFile).use { it.write(bytes) }
            deliverSharedMediaResult(outFile, fileName, resolvedMime, kind)
        } catch (_: Exception) {
            runOnUiThread {
                isPreparingShare = false
                promptLinkFallback("Could not read this media directly. Share page link to Chat instead?")
            }
        }
    }

    private fun prepareSharedMediaCacheDir(): File {
        val dir = File(cacheDir, "shared_browser_media")
        if (!dir.exists()) dir.mkdirs()
        val cutoff = System.currentTimeMillis() - 60 * 60 * 1000L
        dir.listFiles()?.forEach { file ->
            if (file.lastModified() < cutoff) {
                file.delete()
            }
        }
        return dir
    }

    private fun deriveMediaFileName(url: String, ext: String, kind: String): String {
        val guessed = URLUtil.guessFileName(url, null, null)
            .substringBefore('?')
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val hasValidExt = guessed.contains('.') && guessed.substringAfterLast('.').length in 2..5
        return if (hasValidExt && guessed != "downloadfile.bin") {
            guessed
        } else {
            "${kind}_${System.currentTimeMillis()}.$ext"
        }
    }

    private fun deliverSharedMediaResult(file: File, fileName: String, mimeType: String, kind: String) {
        runOnUiThread {
            isPreparingShare = false
            setResult(
                Activity.RESULT_OK,
                Intent().apply {
                    putExtra(EXTRA_SHARED_MEDIA_PATH, file.absolutePath)
                    putExtra(EXTRA_SHARED_MEDIA_NAME, fileName)
                    putExtra(EXTRA_SHARED_MEDIA_MIME, mimeType)
                    putExtra(EXTRA_SHARED_MEDIA_KIND, kind)
                    putExtra(EXTRA_SHARED_SOURCE_URL, currentPageUrl)
                }
            )
            finish()
        }
    }

    private fun parseJsStringResult(raw: String?): String {
        if (raw.isNullOrBlank() || raw == "null") return ""
        return runCatching {
            JSONObject("{\"v\":$raw}").optString("v", "")
        }.getOrDefault("")
    }

    private fun syncOmniboxDisplayText() {
        if (urlInput.hasFocus()) return
        val uri = Uri.parse(currentPageUrl)
        val isHttps = uri.scheme?.lowercase() == "https"
        securityIcon.text = if (isHttps) "🔒" else "🌐"
        val host = uri.host?.removePrefix("www.").orEmpty()
        urlInput.setText(if (host.isNotBlank()) host else currentPageUrl)
    }

    private fun updateNavControls() {
        val canBack = ::webView.isInitialized && webView.canGoBack()
        val canForward = ::webView.isInitialized && webView.canGoForward()
        val activeColor = if (darkMode) Color.parseColor("#E9EDEF") else Color.parseColor("#111B21")
        val disabledColor = if (darkMode) Color.parseColor("#47555E") else Color.parseColor("#B8C2C8")

        backButton.isEnabled = canBack
        backButton.setTextColor(if (canBack) activeColor else disabledColor)
        forwardButton.isEnabled = canForward
        forwardButton.setTextColor(if (canForward) activeColor else disabledColor)
    }

    private fun hasGoogleSessionCookie(): Boolean {
        val googleCookies = CookieManager.getInstance().getCookie("https://www.google.com").orEmpty()
        val accountsCookies = CookieManager.getInstance().getCookie("https://accounts.google.com").orEmpty()
        val combined = "$googleCookies;$accountsCookies"
        return listOf("SID=", "SAPISID=", "__Secure-1PSID=", "__Secure-3PSID=").any { combined.contains(it) }
    }

    private fun updateAuthBannerVisibility() {
        val host = runCatching { Uri.parse(currentPageUrl).host?.lowercase().orEmpty() }.getOrDefault("")
        val isGoogleHost = host == "google.com" || host.endsWith(".google.com")
        val shouldShow = verifiedEmail.isNotBlank() &&
            !authBannerDismissed &&
            isGoogleHost &&
            !host.startsWith("accounts.") &&
            !hasGoogleSessionCookie()
        if (shouldShow) {
            authBannerLabel.text = "Google account: $verifiedEmail"
            authBanner.visibility = View.VISIBLE
        } else {
            authBanner.visibility = View.GONE
        }
    }

    private fun injectVerifiedGoogleAccountPrefill(view: WebView, url: String?) {
        if (verifiedEmail.isBlank() || url.isNullOrBlank()) return
        val host = runCatching { Uri.parse(url).host?.lowercase().orEmpty() }.getOrDefault("")
        if (host != "accounts.google.com") return
        val quotedEmail = JSONObject.quote(verifiedEmail)
        val script = """
            (() => {
              try {
                const email = $quotedEmail;
                const lower = email.toLowerCase();
                const options = Array.from(document.querySelectorAll('[data-identifier], [data-email]'));
                const match = options.find((el) => {
                  const a = (el.getAttribute('data-identifier') || '').trim().toLowerCase();
                  const b = (el.getAttribute('data-email') || '').trim().toLowerCase();
                  return a === lower || b === lower;
                });
                if (match) {
                  match.click();
                  return;
                }
                const input = document.querySelector('input#identifierId[type="email"], input[name="identifier"][type="email"], input[type="email"]');
                if (input && !input.value) {
                  input.value = email;
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  input.dispatchEvent(new Event('change', { bubbles: true }));
                }
              } catch {}
            })();
        """.trimIndent()
        view.evaluateJavascript(script, null)
    }

    private fun browserAlertDialogTheme(): Int {
        return if (darkMode) {
            android.R.style.Theme_DeviceDefault_Dialog_Alert
        } else {
            android.R.style.Theme_DeviceDefault_Light_Dialog_Alert
        }
    }

    private fun dismissBrowserMenu() {
        browserMenuPopup?.dismiss()
        browserMenuPopup = null
    }

    private fun showBrowserMenu(anchor: View) {
        dismissBrowserMenu()

        val cardBg = if (darkMode) Color.parseColor("#1F2C34") else Color.parseColor("#FFFFFF")
        val cardBorder = if (darkMode) Color.parseColor("#2E3D47") else Color.parseColor("#DCE2E6")
        val textColor = if (darkMode) Color.parseColor("#E9EDEF") else Color.parseColor("#111B21")
        val mutedColor = if (darkMode) Color.parseColor("#8696A0") else Color.parseColor("#54656F")
        val dividerColor = if (darkMode) Color.parseColor("#2A3942") else Color.parseColor("#ECEFF2")
        val accentColor = Color.parseColor("#00A884")

        val listLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(6), 0, dp(6))
        }

        val popupWidth = minOf(dp(260), (resources.displayMetrics.widthPixels * 0.78f).toInt())

        lateinit var popupWindow: PopupWindow

        fun addMenuRow(
            title: String,
            badgeText: String? = null,
            badgeActive: Boolean = false,
            dividerBefore: Boolean = false,
            onClick: () -> Unit
        ) {
            if (dividerBefore) {
                listLayout.addView(View(this).apply {
                    setBackgroundColor(dividerColor)
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        maxOf(1, dp(1))
                    ).apply {
                        topMargin = dp(4)
                        bottomMargin = dp(4)
                    }
                })
            }
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(16), dp(12), dp(16), dp(12))
                isClickable = true
                isFocusable = true
                val outValue = TypedValue()
                if (theme.resolveAttribute(android.R.attr.selectableItemBackground, outValue, true)) {
                    setBackgroundResource(outValue.resourceId)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            }
            val labelView = TextView(this).apply {
                text = title
                setTextColor(textColor)
                textSize = 15f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            row.addView(labelView)
            if (badgeText != null) {
                val badge = TextView(this).apply {
                    text = badgeText
                    textSize = 12f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(if (badgeActive) Color.WHITE else mutedColor)
                    setPadding(dp(8), dp(2), dp(8), dp(2))
                    background = GradientDrawable().apply {
                        setColor(if (badgeActive) accentColor else dividerColor)
                        cornerRadius = dp(10).toFloat()
                    }
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply {
                        marginStart = dp(8)
                    }
                }
                row.addView(badge)
            }
            row.setOnClickListener {
                popupWindow.dismiss()
                onClick()
            }
            listLayout.addView(row)
        }

        val scrollView = ScrollView(this).apply {
            isVerticalScrollBarEnabled = true
            background = GradientDrawable().apply {
                setColor(cardBg)
                setStroke(maxOf(1, dp(1)), cardBorder)
                cornerRadius = dp(14).toFloat()
            }
            clipToOutline = true
            addView(listLayout)
        }

        popupWindow = PopupWindow(
            scrollView,
            popupWidth,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            true
        ).apply {
            elevation = dp(10).toFloat()
            isOutsideTouchable = true
            setBackgroundDrawable(GradientDrawable().apply { setColor(Color.TRANSPARENT) })
            setOnDismissListener {
                if (browserMenuPopup === this) {
                    browserMenuPopup = null
                }
            }
        }

        addMenuRow("Share photo / video to Chat") {
            openMediaSharePicker()
        }
        addMenuRow("Open Snapchat") {
            loadAddress(SNAPCHAT_URL)
        }
        addMenuRow("Open Instagram") {
            loadAddress(INSTAGRAM_URL)
        }
        addMenuRow("Home (Google)") {
            loadAddress(
                applyVerifiedEmailToGoogleUrl(
                    DEFAULT_HOME_URL,
                    verifiedEmail,
                    hasGoogleSessionCookie()
                )
            )
        }
        if (verifiedEmail.isNotBlank()) {
            addMenuRow("Sign in ($verifiedEmail)") {
                loadAddress(buildGoogleAccountSignInUrl(verifiedEmail, currentPageUrl))
            }
        }
        addMenuRow(
            title = "Desktop site",
            badgeText = if (desktopMode) "ON" else "OFF",
            badgeActive = desktopMode,
            dividerBefore = true
        ) {
            desktopMode = !desktopMode
            applyUserAgentForUrl(currentPageUrl)
            webView.reload()
        }
        addMenuRow("Share link externally", dividerBefore = true) {
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, currentPageUrl)
            }
            startActivity(Intent.createChooser(shareIntent, "Share link"))
        }
        addMenuRow("Copy link") {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("URL", currentPageUrl))
            Toast.makeText(this, "Link copied", Toast.LENGTH_SHORT).show()
        }
        addMenuRow("Open in Chrome") {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(currentPageUrl)))
            } catch (_: Exception) {
                Toast.makeText(this, "No external browser found", Toast.LENGTH_SHORT).show()
            }
        }
        addMenuRow("Clear cache") {
            webView.clearCache(true)
            Toast.makeText(this, "Browser cache cleared", Toast.LENGTH_SHORT).show()
        }

        browserMenuPopup = popupWindow
        val anchorLoc = IntArray(2)
        anchor.getLocationOnScreen(anchorLoc)
        val xOff = (anchor.width - popupWidth).coerceAtMost(-dp(8))
        val maxMenuHeight = (resources.displayMetrics.heightPixels - anchorLoc[1] - anchor.height - dp(24))
            .coerceAtLeast(dp(180))
        popupWindow.height = ViewGroup.LayoutParams.WRAP_CONTENT
        scrollView.measure(
            View.MeasureSpec.makeMeasureSpec(popupWidth, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(maxMenuHeight, View.MeasureSpec.AT_MOST)
        )
        if (scrollView.measuredHeight >= maxMenuHeight) {
            popupWindow.height = maxMenuHeight
        }
        popupWindow.showAsDropDown(anchor, xOff, dp(4))
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (browserMenuPopup?.isShowing == true) {
                    dismissBrowserMenu()
                    return
                }
                if (customView != null) {
                    (webView.webChromeClient)?.onHideCustomView()
                    return
                }
                if (urlInput.hasFocus()) {
                    urlInput.clearFocus()
                    hideKeyboard()
                    return
                }
                if (webView.canGoBack()) {
                    webView.goBack()
                    return
                }
                finish()
            }
        })
    }

    private fun hideKeyboard() {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.hideSoftInputFromWindow(urlInput.windowToken, 0)
    }

    override fun onResume() {
        super.onResume()
        MetagramAppState.isForeground = true
        webView.onResume()
    }

    override fun onPause() {
        MetagramAppState.isForeground = false
        dismissBrowserMenu()
        CookieManager.getInstance().flush()
        webView.onPause()
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        dismissBrowserMenu()
        pendingBlobRequests.clear()
        mediaExecutor.shutdownNow()
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_URL = "extra_url"
        const val EXTRA_THEME = "extra_theme"
        const val EXTRA_USER_EMAIL = "extra_user_email"
        const val EXTRA_SHARED_MEDIA_PATH = "extra_shared_media_path"
        const val EXTRA_SHARED_MEDIA_NAME = "extra_shared_media_name"
        const val EXTRA_SHARED_MEDIA_MIME = "extra_shared_media_mime"
        const val EXTRA_SHARED_MEDIA_KIND = "extra_shared_media_kind"
        const val EXTRA_SHARED_TEXT = "extra_shared_text"
        const val EXTRA_SHARED_SOURCE_URL = "extra_shared_source_url"

        const val DEFAULT_HOME_URL = "https://www.google.com"
        const val SNAPCHAT_URL = "https://accounts.snapchat.com/v2/login"
        const val INSTAGRAM_URL = "https://www.instagram.com"
        const val YOUTUBE_URL = "https://m.youtube.com"

        private const val MENU_HOME = 1
        private const val MENU_SIGN_IN_EMAIL = 2
        private const val MENU_DESKTOP = 3
        private const val MENU_SHARE = 4
        private const val MENU_COPY = 5
        private const val MENU_EXTERNAL = 6
        private const val MENU_CLEAR_CACHE = 7
        private const val MENU_SNAPCHAT = 8
        private const val MENU_INSTAGRAM = 9
        private const val MENU_SHARE_TO_CHAT = 10

        fun shouldUseDesktopUaForHost(host: String): Boolean {
            val clean = host.trim().lowercase()
            return clean == "web.snapchat.com" || clean.endsWith(".web.snapchat.com")
        }

        fun inferMediaKindAndExtension(
            contentType: String,
            url: String,
            fallbackKind: String = "image"
        ): Triple<String, String, String> {
            val cleanMime = contentType.substringBefore(';').trim().lowercase()
            val cleanUrl = url.substringBefore('?').substringBefore('#').lowercase()
            val urlExt = cleanUrl.substringAfterLast('.', "")
            if (cleanMime.startsWith("video/")) {
                val ext = when {
                    cleanMime == "video/mp4" -> "mp4"
                    cleanMime == "video/webm" -> "webm"
                    cleanMime == "video/quicktime" -> "mov"
                    cleanMime == "video/x-m4v" -> "m4v"
                    cleanMime == "video/x-matroska" -> "mkv"
                    urlExt in setOf("mp4", "webm", "mov", "m4v", "mkv") -> urlExt
                    else -> "mp4"
                }
                return Triple("video", ext, if (cleanMime == "video/*") "video/$ext" else cleanMime)
            }
            if (cleanMime.startsWith("image/")) {
                val ext = when {
                    cleanMime == "image/jpeg" || cleanMime == "image/jpg" -> "jpg"
                    cleanMime == "image/png" -> "png"
                    cleanMime == "image/webp" -> "webp"
                    cleanMime == "image/gif" -> "gif"
                    cleanMime == "image/svg+xml" -> "svg"
                    urlExt in setOf("jpg", "jpeg", "png", "webp", "gif") -> urlExt
                    else -> "jpg"
                }
                return Triple("image", ext, if (cleanMime == "image/*") "image/${if (ext == "jpg") "jpeg" else ext}" else cleanMime)
            }
            if (urlExt in setOf("mp4", "webm", "mov", "m4v")) {
                val mime = if (urlExt == "webm") "video/webm" else if (urlExt == "mov") "video/quicktime" else "video/mp4"
                return Triple("video", urlExt, mime)
            }
            if (urlExt in setOf("jpg", "jpeg", "png", "webp", "gif")) {
                val mime = if (urlExt == "jpg" || urlExt == "jpeg") "image/jpeg" else "image/$urlExt"
                return Triple("image", urlExt, mime)
            }
            val kind = if (fallbackKind == "video") "video" else "image"
            val ext = if (kind == "video") "mp4" else "jpg"
            val mime = if (kind == "video") "video/mp4" else "image/jpeg"
            return Triple(kind, ext, mime)
        }

        fun resolveAddressInput(rawInput: String): String {
            val trimmed = rawInput.trim()
            if (trimmed.isEmpty()) return DEFAULT_HOME_URL
            if (trimmed.startsWith("https://", ignoreCase = true)) return trimmed
            if (trimmed.startsWith("http://", ignoreCase = true)) {
                return "https://${trimmed.substring(7)}"
            }
            val looksLikeHost = !trimmed.contains(" ") &&
                Regex("^[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(/.*)?$").matches(trimmed)
            if (looksLikeHost) {
                return "https://$trimmed"
            }
            return "https://www.google.com/search?q=${URLEncoder.encode(trimmed, "UTF-8")}"
        }

        fun applyVerifiedEmailToGoogleUrl(
            url: String,
            verifiedEmail: String,
            hasGoogleCookie: Boolean
        ): String {
            val cleanEmail = verifiedEmail.trim()
            if (cleanEmail.isEmpty() || !hasGoogleCookie) return url
            val parsed = runCatching { URI(url) }.getOrNull() ?: return url
            val host = parsed.host?.lowercase().orEmpty()
            if (host != "www.google.com" && host != "google.com") return url
            val query = parsed.rawQuery.orEmpty()
            if (query.split("&").any { it.startsWith("authuser=", ignoreCase = true) }) {
                return url
            }
            val encodedEmail = URLEncoder.encode(cleanEmail, "UTF-8")
            val separator = if (query.isEmpty()) "?" else "&"
            return "$url${separator}authuser=$encodedEmail"
        }

        fun buildGoogleAccountSignInUrl(verifiedEmail: String, continueUrl: String = DEFAULT_HOME_URL): String {
            val cleanEmail = verifiedEmail.trim()
            val safeContinue = if (continueUrl.startsWith("https://", ignoreCase = true)) {
                continueUrl
            } else {
                DEFAULT_HOME_URL
            }
            if (cleanEmail.isEmpty()) {
                return "https://accounts.google.com/ServiceLogin?continue=${URLEncoder.encode(safeContinue, "UTF-8")}"
            }
            return "https://accounts.google.com/AccountChooser?Email=${URLEncoder.encode(cleanEmail, "UTF-8")}&continue=${URLEncoder.encode(safeContinue, "UTF-8")}"
        }
    }
}
