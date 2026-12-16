package com.calculator.app

import android.annotation.SuppressLint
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
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ProgressBar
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
import org.json.JSONObject
import java.net.URI
import java.net.URLEncoder

class InAppBrowserActivity : AppCompatActivity() {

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
    private lateinit var webViewContainer: FrameLayout
    private lateinit var webView: WebView

    private var fullscreenContainer: FrameLayout? = null
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private var darkMode = false
    private var desktopMode = false
    private var isLoading = false
    private var verifiedEmail = ""
    private var authBannerDismissed = false
    private var mobileUserAgent = ""
    private var desktopUserAgent =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    private var currentPageUrl = DEFAULT_HOME_URL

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
        rootContainer.addView(webViewContainer)

        setContentView(rootContainer)

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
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
        authBanner.setBackgroundColor(bannerBgColor)
        authBannerLabel.setTextColor(textColor)
        authBannerDismiss.setTextColor(mutedColor)
        authBannerButton.setTextColor(Color.WHITE)
        authBannerButton.background = GradientDrawable().apply {
            setColor(Color.parseColor("#00A884"))
            cornerRadius = dp(14).toFloat()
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

    @SuppressLint("SetJavaScriptEnabled")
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
        settings.userAgentString = mobileUserAgent

        if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) {
            WebSettingsCompat.setSafeBrowsingEnabled(settings, true)
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                if (scheme == "https") {
                    return false
                }
                if (scheme == "http") {
                    val upgraded = uri.buildUpon().scheme("https").build().toString()
                    view.loadUrl(upgraded)
                    return true
                }
                if (scheme in setOf("file", "javascript", "vbscript", "content")) {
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

    private fun submitAddressBar() {
        val target = resolveAddressInput(urlInput.text?.toString().orEmpty())
        urlInput.clearFocus()
        hideKeyboard()
        loadAddress(target)
    }

    private fun loadAddress(url: String) {
        currentPageUrl = url
        syncOmniboxDisplayText()
        webView.loadUrl(url)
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

    private fun showBrowserMenu(anchor: View) {
        val menu = PopupMenu(this, anchor)
        menu.menu.add(0, MENU_HOME, 0, "Home (Google)")
        if (verifiedEmail.isNotBlank()) {
            menu.menu.add(0, MENU_SIGN_IN_EMAIL, 1, "Sign in ($verifiedEmail)")
        }
        val desktopItem = menu.menu.add(0, MENU_DESKTOP, 2, "Desktop site")
        desktopItem.isCheckable = true
        desktopItem.isChecked = desktopMode
        menu.menu.add(0, MENU_SHARE, 3, "Share link")
        menu.menu.add(0, MENU_COPY, 4, "Copy link")
        menu.menu.add(0, MENU_EXTERNAL, 5, "Open in Chrome")
        menu.menu.add(0, MENU_CLEAR_CACHE, 6, "Clear cache")

        menu.setOnMenuItemClickListener { item ->
            when (item.itemId) {
                MENU_HOME -> {
                    loadAddress(
                        applyVerifiedEmailToGoogleUrl(
                            DEFAULT_HOME_URL,
                            verifiedEmail,
                            hasGoogleSessionCookie()
                        )
                    )
                    true
                }
                MENU_SIGN_IN_EMAIL -> {
                    loadAddress(buildGoogleAccountSignInUrl(verifiedEmail, currentPageUrl))
                    true
                }
                MENU_DESKTOP -> {
                    desktopMode = !desktopMode
                    webView.settings.userAgentString = if (desktopMode) desktopUserAgent else mobileUserAgent
                    webView.reload()
                    true
                }
                MENU_SHARE -> {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, currentPageUrl)
                    }
                    startActivity(Intent.createChooser(shareIntent, "Share link"))
                    true
                }
                MENU_COPY -> {
                    val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("URL", currentPageUrl))
                    Toast.makeText(this, "Link copied", Toast.LENGTH_SHORT).show()
                    true
                }
                MENU_EXTERNAL -> {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(currentPageUrl)))
                    } catch (_: Exception) {
                        Toast.makeText(this, "No external browser found", Toast.LENGTH_SHORT).show()
                    }
                    true
                }
                MENU_CLEAR_CACHE -> {
                    webView.clearCache(true)
                    Toast.makeText(this, "Browser cache cleared", Toast.LENGTH_SHORT).show()
                    true
                }
                else -> false
            }
        }
        menu.show()
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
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
        CookieManager.getInstance().flush()
        webView.onPause()
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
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
        const val DEFAULT_HOME_URL = "https://www.google.com"

        private const val MENU_HOME = 1
        private const val MENU_SIGN_IN_EMAIL = 2
        private const val MENU_DESKTOP = 3
        private const val MENU_SHARE = 4
        private const val MENU_COPY = 5
        private const val MENU_EXTERNAL = 6
        private const val MENU_CLEAR_CACHE = 7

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
