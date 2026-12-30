package com.calculator.app

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.net.URLDecoder

class BrowserPlusActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_URL = "extra_browser_plus_url"
        const val EXTRA_THEME = "extra_browser_plus_theme"
        const val DEFAULT_HOME_URL = "https://www.google.com"

        const val SNAPCHAT_URL = "https://web.snapchat.com/"
        const val INSTAGRAM_URL = "https://www.instagram.com/"

        private const val TAG = "BrowserPlusActivity"
    }

    private data class TabInfo(
        val id: String,
        val webView: WebView,
        var title: String,
        var url: String
    )

    private val tabs = mutableListOf<TabInfo>()
    private var activeTabIndex = -1

    private lateinit var rootContainer: FrameLayout
    private lateinit var webViewContainer: FrameLayout
    private lateinit var omniboxLayout: LinearLayout
    private lateinit var urlInput: EditText
    private lateinit var backButton: TextView
    private lateinit var forwardButton: TextView
    private lateinit var refreshButton: TextView
    private lateinit var homeButton: TextView
    private lateinit var desktopButton: TextView
    private lateinit var tabCountButton: TextView
    private lateinit var closeButton: TextView
    private lateinit var progressBar: ProgressBar
    private lateinit var quickLinksRow: LinearLayout
    private lateinit var floatingHButton: MetagramFloatingHButton

    private var desktopMode = false
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        val uri = result.data?.data
        val clip = result.data?.clipData
        val list = mutableListOf<Uri>()
        if (uri != null) list.add(uri)
        if (clip != null) {
            for (i in 0 until clip.itemCount) {
                list.add(clip.getItemAt(i).uri)
            }
        }
        callback.onReceiveValue(if (list.isNotEmpty()) list.toTypedArray() else null)
    }

    private val cameraMicPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val initialUrl = intent.getStringExtra(EXTRA_URL)?.ifBlank { DEFAULT_HOME_URL } ?: DEFAULT_HOME_URL
        Log.i("METAGRAM_BROWSER_PLUS", "7. BrowserPlusActivity onCreate entered with initialUrl: $initialUrl")
        setupUI()
        setupBackNavigation()
        createNewTab(initialUrl)
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    private fun setupUI() {
        val dark = (intent.getStringExtra(EXTRA_THEME) == "dark")
        val bgColor = if (dark) Color.parseColor("#111B21") else Color.parseColor("#F0F2F5")
        val surfaceColor = if (dark) Color.parseColor("#202C33") else Color.parseColor("#FFFFFF")
        val textColor = if (dark) Color.parseColor("#E9EDEF") else Color.parseColor("#111B21")

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(bgColor)
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val mainLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        }

        // Top Control Bar
        omniboxLayout = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setBackgroundColor(surfaceColor)
            setPadding(12, 12, 12, 12)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        }

        backButton = createActionButton("<", textColor) { getActiveWebView()?.let { if (it.canGoBack()) it.goBack() } }
        forwardButton = createActionButton(">", textColor) { getActiveWebView()?.let { if (it.canGoForward()) it.goForward() } }
        homeButton = createActionButton("⌂", textColor) { loadUrlInActiveTab(DEFAULT_HOME_URL) }
        refreshButton = createActionButton("↻", textColor) { getActiveWebView()?.reload() }

        urlInput = EditText(this).apply {
            hint = "Search or enter URL"
            setTextColor(textColor)
            setHintTextColor(if (dark) Color.GRAY else Color.LTGRAY)
            setBackgroundColor(if (dark) Color.parseColor("#1C2830") else Color.parseColor("#E7ECEF"))
            setPadding(16, 12, 16, 12)
            textSize = 14f
            maxLines = 1
            isSingleLine = true
            imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_GO
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                setMargins(8, 0, 8, 0)
            }
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == android.view.inputmethod.EditorInfo.IME_ACTION_GO) {
                    val input = text.toString().trim()
                    if (input.isNotBlank()) loadUrlInActiveTab(resolveUrlInput(input))
                    true
                } else false
            }
        }

        desktopButton = createActionButton("DESK", textColor) {
            desktopMode = !desktopMode
            desktopButton.text = if (desktopMode) "MOB" else "DESK"
            getActiveWebView()?.let { applyUserAgent(it) }
            getActiveWebView()?.reload()
        }

        tabCountButton = createActionButton("1", textColor) { showTabSwitcher() }
        closeButton = createActionButton("✕", textColor) { finish() }

        omniboxLayout.addView(backButton)
        omniboxLayout.addView(forwardButton)
        omniboxLayout.addView(homeButton)
        omniboxLayout.addView(urlInput)
        omniboxLayout.addView(refreshButton)
        omniboxLayout.addView(desktopButton)
        omniboxLayout.addView(tabCountButton)
        omniboxLayout.addView(closeButton)

        // Progress Bar
        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 8)
            visibility = View.GONE
        }

        // Quick Links Row (Snapchat, Instagram, Google)
        quickLinksRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setBackgroundColor(surfaceColor)
            setPadding(12, 4, 12, 8)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        }

        quickLinksRow.addView(createChip("Ghost Snapchat", "#FFFC00", "#000000") { loadUrlInActiveTab(SNAPCHAT_URL) })
        quickLinksRow.addView(createChip("Camera Instagram", "#E1306C", "#FFFFFF") { loadUrlInActiveTab(INSTAGRAM_URL) })
        quickLinksRow.addView(createChip("Search Google", "#4285F4", "#FFFFFF") { loadUrlInActiveTab(DEFAULT_HOME_URL) })

        // WebView Container
        webViewContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        }

        mainLayout.addView(omniboxLayout)
        mainLayout.addView(progressBar)
        mainLayout.addView(quickLinksRow)
        mainLayout.addView(webViewContainer)

        rootContainer.addView(mainLayout)
        setContentView(rootContainer)

        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !dark

        floatingHButton = MetagramFloatingHButton(this, rootContainer, "pref_h_btn_browser_plus")
        floatingHButton.attach()
    }

    private fun createActionButton(textStr: String, colorVal: Int, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = textStr
            setTextColor(colorVal)
            textSize = 16f
            setPadding(12, 8, 12, 8)
            setOnClickListener { onClick() }
        }
    }

    private fun createChip(label: String, bgHex: String, textHex: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            setTextColor(Color.parseColor(textHex))
            setBackgroundColor(Color.parseColor(bgHex))
            setPadding(16, 6, 16, 6)
            textSize = 12f
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                setMargins(4, 0, 4, 0)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun resolveUrlInput(input: String): String {
        if (input.startsWith("http://") || input.startsWith("https://")) return input
        if (input.contains(".") && !input.contains(" ")) return "https://$input"
        return "https://www.google.com/search?q=${Uri.encode(input)}"
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createNewTab(url: String) {
        val newWebView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
            configureWebSettings(settings)
            configureWebClients(this)
        }
        val tabId = "tab_${System.currentTimeMillis()}"
        val tab = TabInfo(tabId, newWebView, "New Tab", url)
        tabs.add(tab)
        activeTabIndex = tabs.size - 1

        webViewContainer.removeAllViews()
        webViewContainer.addView(newWebView)
        applyUserAgent(newWebView)
        newWebView.loadUrl(url)
        updateTabUI()
    }

    private fun createNewTabFromWebView(newWebView: WebView) {
        val tabId = "tab_${System.currentTimeMillis()}"
        val tab = TabInfo(tabId, newWebView, "New Tab", "about:blank")
        tabs.add(tab)
        activeTabIndex = tabs.size - 1

        webViewContainer.removeAllViews()
        webViewContainer.addView(newWebView)
        applyUserAgent(newWebView)
        updateTabUI()
    }

    private fun configureWebSettings(settings: WebSettings) {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(true)
        settings.builtInZoomControls = true
        settings.displayZoomControls = false
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.setSupportMultipleWindows(true)
        settings.javaScriptCanOpenWindowsAutomatically = true

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webViewContainer.getChildAt(0) as? WebView ?: return, true)
    }

    private fun applyUserAgent(wv: WebView) {
        val mobileUa = "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36"
        val desktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        wv.settings.userAgentString = if (desktopMode) desktopUa else mobileUa
    }

    private fun configureWebClients(wv: WebView) {
        wv.webViewClient = object : WebViewClientCompat() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url ?: return false
                val urlStr = uri.toString()
                val scheme = uri.scheme?.lowercase().orEmpty()

                Log.i("METAGRAM_BROWSER_PLUS", "shouldOverrideUrlLoading: $urlStr (scheme: $scheme)")

                if (scheme == "https" || scheme == "http") {
                    if (isPasskeyDomain(urlStr)) {
                        launchCustomTab(urlStr)
                        return true
                    }
                    return false
                }

                if (scheme == "about" || scheme == "data" || scheme == "blob" || scheme == "javascript") {
                    return false
                }

                if (scheme == "market") {
                    handleMarketUri(uri)
                    return true
                }

                if (scheme == "intent") {
                    try {
                        val parsedIntent = Intent.parseUri(urlStr, Intent.URI_INTENT_SCHEME)
                        if (packageManager.resolveActivity(parsedIntent, 0) != null) {
                            startActivity(parsedIntent)
                            return true
                        }
                        val fallbackUrl = parsedIntent.getStringExtra("browser_fallback_url")
                        if (!fallbackUrl.isNullOrBlank()) {
                            Log.i("METAGRAM_BROWSER_PLUS", "Using intent browser_fallback_url: $fallbackUrl")
                            loadUrlInActiveTabInternal(fallbackUrl)
                            return true
                        }
                        val pkg = parsedIntent.`package`
                        if (!pkg.isNullOrBlank()) {
                            val playStoreUrl = "https://play.google.com/store/apps/details?id=${Uri.encode(pkg)}"
                            Log.i("METAGRAM_BROWSER_PLUS", "Intent target app uninstalled, redirecting to Play Store: $playStoreUrl")
                            loadUrlInActiveTabInternal(playStoreUrl)
                            return true
                        }
                    } catch (e: Exception) {
                        Log.e("METAGRAM_BROWSER_PLUS", "Failed to parse intent scheme: $urlStr", e)
                    }
                    return true
                }

                try {
                    val intent = Intent(Intent.ACTION_VIEW, uri)
                    if (packageManager.resolveActivity(intent, 0) != null) {
                        startActivity(intent)
                    } else {
                        Log.w("METAGRAM_BROWSER_PLUS", "No app found to handle scheme $scheme: $urlStr")
                        if (urlStr.contains("snapchat")) {
                            loadUrlInActiveTabInternal(SNAPCHAT_URL)
                        } else {
                            Toast.makeText(this@BrowserPlusActivity, "Cannot open link", Toast.LENGTH_SHORT).show()
                        }
                    }
                } catch (_: Exception) {
                    if (urlStr.contains("snapchat")) {
                        loadUrlInActiveTabInternal(SNAPCHAT_URL)
                    } else {
                        Toast.makeText(this@BrowserPlusActivity, "Cannot open link", Toast.LENGTH_SHORT).show()
                    }
                }
                return true
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                Log.i("METAGRAM_BROWSER_PLUS", "9. onPageStarted: $url")
                progressBar.visibility = View.VISIBLE
                progressBar.progress = 20
                if (!url.isNullOrBlank()) {
                    urlInput.setText(url)
                    getCurrentTab()?.url = url
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                Log.i("METAGRAM_BROWSER_PLUS", "9b. onPageFinished: $url")
                progressBar.visibility = View.GONE
                if (!url.isNullOrBlank()) {
                    urlInput.setText(url)
                    getCurrentTab()?.url = url
                    getCurrentTab()?.title = view?.title.orEmpty().ifBlank { url }
                }
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                request?.grant(request.resources)
            }

            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val newWebView = WebView(this@BrowserPlusActivity).apply {
                    configureWebSettings(settings)
                    configureWebClients(this)
                }
                val transport = resultMsg?.obj as? WebView.WebViewTransport
                transport?.webView = newWebView
                resultMsg?.sendToTarget()
                createNewTabFromWebView(newWebView)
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
        }

        wv.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            try {
                val request = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimeType)
                    addRequestHeader("User-Agent", userAgent)
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalFilesDir(this@BrowserPlusActivity, Environment.DIRECTORY_DOWNLOADS, URLDecoder.decode(url.substringAfterLast('/'), "UTF-8"))
                }
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(request)
                Toast.makeText(this, "Downloading file...", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(this, "Download failed: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun handleMarketUri(uri: Uri) {
        val rawUrl = uri.toString()
        Log.i("METAGRAM_BROWSER_PLUS", "Handling market URI: $rawUrl")
        try {
            val playStoreIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                setPackage("com.android.vending")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (packageManager.resolveActivity(playStoreIntent, 0) != null) {
                startActivity(playStoreIntent)
                return
            }
        } catch (_: Exception) {}

        try {
            val marketIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (packageManager.resolveActivity(marketIntent, 0) != null) {
                startActivity(marketIntent)
                return
            }
        } catch (_: Exception) {}

        val pkg = uri.getQueryParameter("id").orEmpty()
        val webPlayStoreUrl = if (pkg.isNotBlank()) {
            "https://play.google.com/store/apps/details?id=${Uri.encode(pkg)}"
        } else {
            rawUrl.replace("market://", "https://play.google.com/store/apps/")
        }
        Log.i("METAGRAM_BROWSER_PLUS", "Market fallback to HTTPS Play Store URL: $webPlayStoreUrl")
        loadUrlInActiveTabInternal(webPlayStoreUrl)
    }

    private fun getActiveWebView(): WebView? {
        return getCurrentTab()?.webView
    }

    private fun getCurrentTab(): TabInfo? {
        if (activeTabIndex in 0 until tabs.size) return tabs[activeTabIndex]
        return null
    }

    private fun isPasskeyDomain(url: String): Boolean {
        val host = Uri.parse(url).host?.lowercase().orEmpty()
        return host.endsWith("instagram.com") || host == "instagram.com"
    }

    private fun launchCustomTab(url: String) {
        try {
            val dark = (intent.getStringExtra(EXTRA_THEME) == "dark")
            val toolbarColor = if (dark) Color.parseColor("#202C33") else Color.parseColor("#FFFFFF")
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
            Log.e(TAG, "Failed to launch Custom Tab for WebAuthn", e)
            loadUrlInActiveTabInternal(url)
        }
    }

    private fun loadUrlInActiveTab(url: String) {
        val resolved = resolveUrlInput(url)
        if (isPasskeyDomain(resolved)) {
            launchCustomTab(resolved)
            return
        }
        loadUrlInActiveTabInternal(resolved)
    }

    private fun loadUrlInActiveTabInternal(url: String) {
        val wv = getActiveWebView()
        if (wv != null) {
            applyUserAgent(wv)
            wv.loadUrl(url)
        } else {
            createNewTab(url)
        }
    }

    private fun showTabSwitcher() {
        val items = tabs.map { it.title.ifBlank { it.url } }.toTypedArray()
        android.app.AlertDialog.Builder(this)
            .setTitle("Tabs (${tabs.size})")
            .setItems(items) { _, which ->
                switchTab(which)
            }
            .setPositiveButton("New Tab") { _, _ -> createNewTab(DEFAULT_HOME_URL) }
            .show()
    }

    private fun switchTab(index: Int) {
        if (index in 0 until tabs.size) {
            activeTabIndex = index
            val tab = tabs[index]
            webViewContainer.removeAllViews()
            webViewContainer.addView(tab.webView)
            urlInput.setText(tab.url)
            updateTabUI()
        }
    }

    private fun updateTabUI() {
        tabCountButton.text = "${tabs.size}"
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = getActiveWebView()
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else if (tabs.size > 1) {
                    val removed = tabs.removeAt(activeTabIndex)
                    removed.webView.destroy()
                    activeTabIndex = Math.max(0, activeTabIndex - 1)
                    switchTab(activeTabIndex)
                } else {
                    finish()
                }
            }
        })
    }
}
