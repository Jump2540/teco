package com.aurora.reservation

import android.Manifest
import android.animation.ArgbEvaluator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.view.animation.DecelerateInterpolator
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Main host Activity serving the offline web UI safely through WebViewAssetLoader
 * over https://appassets.androidplatform.net/assets/tool.html and wiring the
 * hardened AndroidBridge interface.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val results = if (result.resultCode == RESULT_OK && result.data?.data != null) {
            arrayOf(result.data!!.data!!)
        } else {
            null
        }
        fileUploadCallback?.onReceiveValue(results)
        fileUploadCallback = null
    }
    private var backPressedTime: Long = 0L
    private var isPageLoaded: Boolean = false
    private var isWebViewRecreatedOnCrash: Boolean = false
    private var pendingReportJson: String? = null
    private var pendingReportRunnable: Runnable? = null

    private lateinit var vault: CredentialVault
    private lateinit var endpointRepo: PrefsServerEndpointRepository
    private lateinit var updateConfigRepo: PrefsUpdateConfigRepository
    private val httpClient = DbgtaHttpClient()
    private val endpointDetector = ServerEndpointDetector()
    private val updateHttpClient = AppUpdateHttpClient()
    private val notifCounter = AtomicInteger(10000)
    private val ioExecutor: ExecutorService = ThreadPoolExecutor(
        4,
        16,
        30L,
        TimeUnit.SECONDS,
        LinkedBlockingQueue(128)
    ).apply { allowCoreThreadTimeOut(true) }
    private val activeBatchCancelFlags = ConcurrentHashMap<String, AtomicBoolean>()
    private val inFlightSendRequests = ConcurrentHashMap.newKeySet<String>()
    private val updateCheckRunning = AtomicBoolean(false)
    private val pendingManualUpdateCheck = AtomicBoolean(false)
    private val updateDownloadRunning = AtomicBoolean(false)
    private val updateCancelFlag = AtomicBoolean(false)
    @Volatile
    private var lastCheckedManifest: AppUpdateManifest? = null
    @Volatile
    private var pendingVerifiedApk: File? = null
    @Volatile
    private var lastInstallerLaunchMs: Long = 0L
    @Volatile
    private var lastPermissionPromptMs: Long = 0L
    private var connectivityCallback: ConnectivityManager.NetworkCallback? = null
    @Volatile
    private var lastNetworkSnapshotJson: String = ""
    @Volatile
    private var isDarkThemeActive: Boolean = true
    @Volatile
    private var hasAppliedThemeChrome: Boolean = false
    private var currentStatusColor: Int = Color.parseColor("#0D0D0D")
    private var currentNavColor: Int = Color.parseColor("#121212")
    private var themeAnimator: ValueAnimator? = null
    @Volatile
    private var lastImeVisible: Boolean = false
    private lateinit var rootContainer: View
    private lateinit var statusBarSpacer: View
    private lateinit var navBarSpacer: View

    private fun pushNetworkStateToJs(force: Boolean = false) {
        val snap = runCatching {
            AndroidRuntimePolicy.inspectNetworkState(this).toJson().toString()
        }.getOrNull() ?: return
        if (!force && snap == lastNetworkSnapshotJson) return
        lastNetworkSnapshotJson = snap
        if (isPageLoaded) {
            evalJs("onNetworkStateChanged", snap)
        }
    }

    private fun registerNetworkMonitor() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                pushNetworkStateToJs()
            }

            override fun onLost(network: Network) {
                pushNetworkStateToJs()
            }

            override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
                pushNetworkStateToJs()
            }
        }
        connectivityCallback = cb
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                cm.registerDefaultNetworkCallback(cb)
            }
        }
    }

    private fun resolvePendingVerifiedApk(): File? {
        val inMem = pendingVerifiedApk
        if (inMem != null && inMem.exists()) return inMem
        val (savedPath, expectedSha, _) = updateConfigRepo.getPendingApk()
        if (savedPath.isBlank()) return null
        val file = File(savedPath)
        if (!file.exists()) {
            updateConfigRepo.clearPendingApk()
            return null
        }
        val shaMatch = expectedSha.isBlank() ||
            AndroidApkVerifier.computeFileSha256Hex(file).equals(expectedSha, ignoreCase = true)
        val verify = AndroidApkVerifier.verifyDownloadedApk(this, file, BuildConfig.VERSION_CODE)
        if (!shaMatch || !verify.valid) {
            runCatching { file.delete() }
            updateConfigRepo.clearPendingApk()
            return null
        }
        pendingVerifiedApk = file
        return file
    }

    private val unknownSourcesLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        val (_, expectedSha, awaitingPerm) = updateConfigRepo.getPendingApk()
        val apk = resolvePendingVerifiedApk() ?: return@registerForActivityResult
        if (AndroidApkVerifier.canRequestPackageInstalls(this)) {
            if (awaitingPerm || (System.currentTimeMillis() - lastInstallerLaunchMs) >= 1_500L) {
                updateConfigRepo.savePendingApk(apk.absolutePath, expectedSha, false)
                launchVerifiedApkInstall(apk, fromPermissionResume = true)
            }
        } else {
            val prog = AppUpdateProgress(
                stage = AppUpdateProgress.STAGE_PERMISSION_REQUIRED,
                percent = 100,
                totalBytes = apk.length(),
                downloadedBytes = apk.length(),
                fileName = apk.name,
                sha256Verified = true,
                signatureVerified = true,
                message = "알 수 없는 앱 설치 권한이 허용되지 않아 설치를 보류했습니다. 다시 '지금 설치'를 눌러 허용해 주세요."
            )
            evalJs("onAppUpdateProgress", prog.toJson().toString())
        }
    }

    private val assetLoader: WebViewAssetLoader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        System.setProperty("http.keepAlive", "true")
        System.setProperty("http.maxConnections", "16")
        instanceRef = WeakReference(this)
        vault = CredentialVault.create(this)
        val prefs = StellaReservationService.getPrefs(this)
        endpointRepo = PrefsServerEndpointRepository(prefs)
        updateConfigRepo = PrefsUpdateConfigRepository(prefs)

        setContentView(R.layout.activity_main)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        rootContainer = findViewById(R.id.rootContainer)
        statusBarSpacer = findViewById(R.id.statusBarSpacer)
        navBarSpacer = findViewById(R.id.navBarSpacer)
        applySystemThemeChrome(isDark = prefs.getBoolean(KEY_UI_DARK_THEME, true))
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            lastImeVisible = ime.bottom > 0
            val topLp = statusBarSpacer.layoutParams
            if (topLp.height != bars.top) {
                topLp.height = bars.top
                statusBarSpacer.layoutParams = topLp
            }
            val targetBottom = maxOf(bars.bottom, ime.bottom)
            val botLp = navBarSpacer.layoutParams
            if (botLp.height != targetBottom) {
                botLp.height = targetBottom
                navBarSpacer.layoutParams = botLp
            }
            view.setPadding(bars.left, 0, bars.right, 0)
            updateSystemSpacerColors(isDarkThemeActive)
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(rootContainer)
        createNotificationChannel()
        requestPostNotificationsIfNeeded()

        // Restore any pending future schedule alarms (e.g. after force-stop, crash, or time change)
        // and only start background foreground service when actively within pre-arm window or running
        StellaReservationService.restoreScheduleOnBoot(this, fromBootBroadcast = false)

        webView = findViewById(R.id.webView)
        configureWebView()
        registerNetworkMonitor()

        pendingReportJson = savedInstanceState?.getString(STATE_PENDING_REPORT_JSON)
        handleIntentReport(intent)

        webView.loadUrl(APP_ASSET_URL)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){ return (window.handleAppBackPress && window.handleAppBackPress()) ? 'true' : 'false'; })()"
                ) { result ->
                    if (result != "\"true\"" && result != "true") {
                        val now = System.currentTimeMillis()
                        if (now - backPressedTime < 2000L) {
                            finish()
                        } else {
                            backPressedTime = now
                            if (isPageLoaded) {
                                evalJs("showInlineExitHint", "'뒤로' 버튼을 한 번 더 누르면 앱이 종료됩니다.")
                            } else {
                                Toast.makeText(
                                    this@MainActivity,
                                    "'뒤로' 버튼을 한번 더 누르시면 종료됩니다.",
                                    Toast.LENGTH_SHORT
                                ).show()
                            }
                        }
                    }
                }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        pendingReportJson?.let { outState.putString(STATE_PENDING_REPORT_JSON, it) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntentReport(intent)
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.onResume()
        }
        val prefs = StellaReservationService.getPrefs(this)
        applySystemThemeChrome(isDark = prefs.getBoolean(KEY_UI_DARK_THEME, true))
        if (isPageLoaded) {
            evalJs("onAppResumed")
            pushNetworkStateToJs(force = true)
        }
        val (_, expectedSha, awaitingPerm) = updateConfigRepo.getPendingApk()
        if (awaitingPerm && AndroidApkVerifier.canRequestPackageInstalls(this)) {
            val restored = resolvePendingVerifiedApk()
            if (restored != null) {
                updateConfigRepo.savePendingApk(restored.absolutePath, expectedSha, false)
                launchVerifiedApkInstall(restored, fromPermissionResume = true)
            }
        }
    }

    override fun onPause() {
        if (isPageLoaded) {
            evalJs("onAppPaused")
        }
        if (::webView.isInitialized) {
            webView.onPause()
        }
        runCatching { CookieManager.getInstance().flush() }
        super.onPause()
    }

    override fun onStop() {
        runCatching { CookieManager.getInstance().flush() }
        super.onStop()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val prefs = StellaReservationService.getPrefs(this)
        applySystemThemeChrome(isDark = prefs.getBoolean(KEY_UI_DARK_THEME, true))
    }

    override fun onDestroy() {
        if (instanceRef?.get() === this) {
            instanceRef = null
        }
        themeAnimator?.cancel()
        themeAnimator = null
        connectivityCallback?.let { cb ->
            runCatching {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                cm?.unregisterNetworkCallback(cb)
            }
        }
        connectivityCallback = null
        activeBatchCancelFlags.values.forEach { it.set(true) }
        activeBatchCancelFlags.clear()
        ioExecutor.shutdownNow()
        if (::webView.isInitialized) {
            pendingReportRunnable?.let { r -> runCatching { webView.removeCallbacks(r) } }
            pendingReportRunnable = null
            (webView.parent as? ViewGroup)?.removeView(webView)
            webView.stopLoading()
            webView.removeJavascriptInterface("AndroidBridge")
            webView.destroy()
        }
        StellaReservationService.stopServiceIfIdle(this)
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, false)
        }

        webView.setBackgroundColor(
            Color.parseColor(if (isDarkThemeActive) "#0D0D0D" else "#F5F5F5")
        )
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                if (request.url.host.equals(ASSET_HOST, ignoreCase = true)) {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url
                // Restrict main-frame navigation strictly to local appassets origin
                return !uri.host.equals(ASSET_HOST, ignoreCase = true)
            }

            override fun onReceivedSslError(
                view: WebView,
                handler: SslErrorHandler,
                error: SslError
            ) {
                handler.cancel()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                isPageLoaded = true
                pushNetworkStateToJs(force = true)
                if (isWebViewRecreatedOnCrash) {
                    isWebViewRecreatedOnCrash = false
                    evalJs("appendLog", "[RECOVERY] WebView 렌더러 프로세스가 자동 복구되었습니다.", "system")
                    evalJs("onAppResumed")
                }
                val pending = pendingReportJson
                if (!pending.isNullOrBlank()) {
                    pendingReportJson = null
                    dispatchBackgroundReportToJs(pending)
                }
            }

            @SuppressLint("NewApi")
            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                val crashed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    detail?.didCrash() == true
                } else {
                    true
                }
                if (isFinishing || isDestroyed) return false
                runOnUiThread {
                    runCatching {
                        val parent = webView.parent as? ViewGroup
                        val layoutParams = webView.layoutParams
                            ?: ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                        val index = parent?.indexOfChild(webView) ?: -1
                        parent?.removeView(webView)
                        webView.destroy()
                        val replacement = WebView(this@MainActivity)
                        webView = replacement
                        if (parent != null) {
                            if (index >= 0) parent.addView(replacement, index, layoutParams)
                            else parent.addView(replacement, layoutParams)
                        }
                        isPageLoaded = false
                        isWebViewRecreatedOnCrash = true
                        configureWebView()
                        webView.loadUrl(APP_ASSET_URL)
                        Toast.makeText(
                            this@MainActivity,
                            if (crashed) "화면 렌더러를 복구하는 중입니다..." else "메모리 회수 후 화면을 복구하는 중입니다...",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                return try {
                    val pickerIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooserLauncher.launch(Intent.createChooser(pickerIntent, "백업 파일 선택"))
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }
        }

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")
    }

    private fun handleIntentReport(intent: Intent?) {
        if (intent == null) return
        if (!intent.getBooleanExtra("OPEN_REPORT", false)) return
        val reportJson = intent.getStringExtra("REPORT_JSON").orEmpty()
        if (reportJson.isBlank()) return

        intent.removeExtra("OPEN_REPORT")
        if (isPageLoaded) {
            pendingReportRunnable?.let { prev -> webView.removeCallbacks(prev) }
            val r = Runnable {
                pendingReportRunnable = null
                dispatchBackgroundReportToJs(reportJson)
            }
            pendingReportRunnable = r
            webView.postDelayed(r, 350L)
        } else {
            pendingReportJson = reportJson
        }
    }

    private fun dispatchBackgroundReportToJs(reportJson: String) {
        val b64 = Base64.encodeToString(reportJson.toByteArray(StandardCharsets.UTF_8), Base64.NO_WRAP)
        val js = JsBridgeSerializer.buildCall("onBackgroundExecutionCompleted", b64)
        runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    private fun launchVerifiedApkInstall(verifiedApk: File, fromPermissionResume: Boolean = false) {
        runOnUiThread {
            try {
                if (!verifiedApk.exists()) {
                    val fail = AppUpdateProgress(
                        stage = AppUpdateProgress.STAGE_FAILED,
                        message = "준비된 APK 파일을 찾을 수 없습니다. 다시 다운로드해 주세요."
                    )
                    evalJs("onAppUpdateProgress", fail.toJson().toString())
                    return@runOnUiThread
                }
                if (!AndroidApkVerifier.canRequestPackageInstalls(this)) {
                    val (_, existingSha, _) = updateConfigRepo.getPendingApk()
                    val shaToKeep = existingSha.ifBlank { AndroidApkVerifier.computeFileSha256Hex(verifiedApk) }
                    updateConfigRepo.savePendingApk(
                        apkPath = verifiedApk.absolutePath,
                        expectedSha256 = shaToKeep,
                        awaitUnknownSourcesPermission = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    )
                    val perm = AppUpdateProgress(
                        stage = AppUpdateProgress.STAGE_PERMISSION_REQUIRED,
                        percent = 100,
                        downloadedBytes = verifiedApk.length(),
                        totalBytes = verifiedApk.length(),
                        fileName = verifiedApk.name,
                        sha256Verified = true,
                        signatureVerified = true,
                        message = "최초 1회 '이 출처 허용'을 켜시면 자동으로 설치 창이 열립니다."
                    )
                    evalJs("onAppUpdateProgress", perm.toJson().toString())
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        unknownSourcesLauncher.launch(AndroidApkVerifier.buildManageUnknownSourcesIntent(this))
                    }
                    return@runOnUiThread
                }
                val nowMs = System.currentTimeMillis()
                if (fromPermissionResume && (nowMs - lastInstallerLaunchMs) < 1_500L) {
                    return@runOnUiThread
                }
                lastInstallerLaunchMs = nowMs
                val intent = AndroidApkVerifier.buildInstallApkIntent(this, verifiedApk)
                val launched = AppUpdateProgress(
                    stage = AppUpdateProgress.STAGE_INSTALLER_LAUNCHED,
                    percent = 100,
                    downloadedBytes = verifiedApk.length(),
                    totalBytes = verifiedApk.length(),
                    fileName = verifiedApk.name,
                    sha256Verified = true,
                    signatureVerified = true,
                    message = "안드로이드 설치 화면을 열었습니다. '설치' 또는 '업데이트'를 눌러 완료하세요."
                )
                evalJs("onAppUpdateProgress", launched.toJson().toString())
                startActivity(intent)
            } catch (e: Exception) {
                val fail = AppUpdateProgress(
                    stage = AppUpdateProgress.STAGE_FAILED,
                    message = "설치 창 실행 실패: ${e.message ?: "알 수 없는 오류"}"
                )
                evalJs("onAppUpdateProgress", fail.toJson().toString())
            }
        }
    }

    private fun applyBarColors(statusColor: Int, navColor: Int) {
        currentStatusColor = statusColor
        currentNavColor = navColor
        window.decorView.setBackgroundColor(statusColor)
        @Suppress("DEPRECATION")
        window.statusBarColor = statusColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = navColor
        if (::statusBarSpacer.isInitialized) {
            statusBarSpacer.setBackgroundColor(statusColor)
        }
        if (::navBarSpacer.isInitialized) {
            navBarSpacer.setBackgroundColor(if (lastImeVisible) statusColor else navColor)
        }
        if (::webView.isInitialized) {
            webView.setBackgroundColor(statusColor)
        }
    }

    private fun updateSystemSpacerColors(isDark: Boolean) {
        if (themeAnimator?.isRunning == true) {
            applyBarColors(currentStatusColor, currentNavColor)
            return
        }
        val statusColor = if (isDark) Color.parseColor("#0D0D0D") else Color.parseColor("#F5F5F5")
        val navColor = if (isDark) Color.parseColor("#121212") else Color.parseColor("#FFFFFF")
        if (::statusBarSpacer.isInitialized) {
            statusBarSpacer.setBackgroundColor(statusColor)
        }
        if (::navBarSpacer.isInitialized) {
            navBarSpacer.setBackgroundColor(if (lastImeVisible) statusColor else navColor)
        }
        if (::webView.isInitialized) {
            webView.setBackgroundColor(statusColor)
        }
    }

    private fun applySystemThemeChrome(isDark: Boolean) {
        val prevIsDark = isDarkThemeActive
        val wasApplied = hasAppliedThemeChrome
        isDarkThemeActive = isDark
        hasAppliedThemeChrome = true
        runOnUiThread {
            val targetStatus = if (isDark) Color.parseColor("#0D0D0D") else Color.parseColor("#F5F5F5")
            val targetNav = if (isDark) Color.parseColor("#121212") else Color.parseColor("#FFFFFF")
            themeAnimator?.cancel()
            themeAnimator = null
            val shouldAnimate = wasApplied && prevIsDark != isDark &&
                (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled())
            if (shouldAnimate) {
                val startStatus = currentStatusColor
                val startNav = currentNavColor
                val eval = ArgbEvaluator()
                themeAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
                    duration = 260L
                    interpolator = DecelerateInterpolator()
                    addUpdateListener { anim ->
                        val frac = anim.animatedFraction
                        val s = eval.evaluate(frac, startStatus, targetStatus) as Int
                        val n = eval.evaluate(frac, startNav, targetNav) as Int
                        applyBarColors(s, n)
                    }
                    start()
                }
            } else {
                applyBarColors(targetStatus, targetNav)
            }
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightStatusBars = !isDark
                isAppearanceLightNavigationBars = !isDark
            }
        }
    }

    private fun cleanupOldReportCache(reportsDir: File) {
        val cutoffMs = System.currentTimeMillis() - 3_600_000L
        val files = reportsDir.listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() } ?: return
        files.forEachIndexed { idx, file ->
            if (idx >= 10 || file.lastModified() < cutoffMs) {
                runCatching { file.delete() }
            }
        }
    }

    private fun evalJs(functionName: String, vararg args: Any?) {
        val script = JsBridgeSerializer.buildCall(functionName, *args)
        runOnUiThread {
            if (!isDestroyed && !isFinishing && ::webView.isInitialized) {
                webView.evaluateJavascript(script, null)
            }
        }
    }

    private fun requestPostNotificationsIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                StellaReservationService.getPrefs(this).edit().putBoolean(KEY_NOTIF_PROMPTED, true).apply()
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), POST_NOTIF_REQUEST_CODE)
            }
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == POST_NOTIF_REQUEST_CODE && isPageLoaded) {
            evalJs("syncPermissionStatusUI")
        }
    }

    private fun openNotificationSettingsPage() {
        runOnUiThread {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:$packageName")
                }
            }
            startActivity(intent)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "TECO 알림",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "예약 상태 및 파일 저장 알림"
            enableVibration(true)
            enableLights(true)
            lightColor = Color.parseColor("#FFFFFF")
        }
        nm.createNotificationChannel(channel)
    }

    inner class AndroidBridge {

        @JavascriptInterface
        fun saveAccountCredentialsNative(
            accountId: String,
            userPw: String,
            phpsessid: String,
            uniqid: String,
            userId: String
        ): Boolean {
            return runCatching {
                val canonicalId = CredentialVault.normalizeAccountId(accountId)
                vault.saveCredentials(
                    accountId = canonicalId,
                    userPw = userPw.ifBlank { null },
                    phpsessid = phpsessid.ifBlank { null },
                    uniqid = uniqid.ifBlank { null },
                    userId = userId.ifBlank { null }
                )
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun getAccountCredentialStatusNative(accountId: String): String {
            return vault.getStatus(CredentialVault.normalizeAccountId(accountId)).toJson().toString()
        }

        @JavascriptInterface
        fun getAllAccountCredentialStatusesNative(accountIdsJson: String): String {
            return runCatching {
                vault.getBulkStatusesJson(accountIdsJson).toString()
            }.getOrDefault("{}")
        }

        @JavascriptInterface
        fun migrateLegacyCredentialsNative(accountsJson: String): String {
            return runCatching {
                vault.migrateAndScrubAccountsJson(accountsJson)
            }.getOrDefault("[]")
        }

        @JavascriptInterface
        fun deleteAccountCredentialsNative(accountId: String): Boolean {
            return runCatching {
                vault.deleteCredentials(CredentialVault.normalizeAccountId(accountId))
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun recoverVaultAccountNative(accountId: String): Boolean {
            return runCatching {
                vault.recoverCorruptedEntry(accountId)
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun loginNative(accountId: String, idVal: String, pwVal: String) {
            ioExecutor.execute {
                try {
                    val vaultKey = CredentialVault.normalizeAccountId(accountId)
                    val cleanUserId = idVal.trim()
                    val effectivePw = pwVal.ifBlank {
                        vault.getCredentials(vaultKey)?.userPw
                            ?: vault.getCredentials(accountId)?.userPw.orEmpty()
                    }

                    val endpoints = endpointRepo.load()
                    val res = httpClient.login(endpoints, cleanUserId, effectivePw) { stage, pct ->
                        evalJs("onSessionRefreshStage", accountId, stage, pct)
                    }
                    if (res.success) {
                        // Only overwrite Vault password/userId after verifying credentials succeeded on server
                        vault.saveCredentials(
                            accountId = vaultKey,
                            userPw = effectivePw.ifBlank { null },
                            phpsessid = res.phpsessid,
                            uniqid = res.uniqid,
                            userId = cleanUserId.ifBlank { null }
                        )
                        val maskedPhp = CredentialVault.maskToken(res.phpsessid)
                        val maskedUniq = CredentialVault.maskToken(res.uniqid)
                        evalJs("onAutoLoginResult", accountId, true, maskedPhp, maskedUniq, "")
                    } else {
                        evalJs("onAutoLoginResult", accountId, false, "", "", res.message)
                    }
                } catch (t: Throwable) {
                    evalJs("onAutoLoginResult", accountId, false, "", "", t.message ?: "로그인 처리 오류")
                }
            }
        }

        @JavascriptInterface
        fun verifySessionIntegrityNative(
            requestId: String,
            accountsJson: String,
            probeServer: Boolean
        ) {
            ioExecutor.execute {
                val arr = runCatching { JSONArray(accountsJson) }.getOrNull()
                if (arr == null || arr.length() == 0) {
                    val emptySummary = JSONObject().apply {
                        put("requestId", requestId)
                        put("total", 0)
                        put("items", JSONArray())
                    }
                    evalJs("onSessionIntegrityComplete", requestId, emptySummary.toString())
                    return@execute
                }
                val endpoints = endpointRepo.load()
                val total = arr.length()
                val remaining = AtomicInteger(total)
                val collected = ConcurrentHashMap<Int, JSONObject>()

                for (i in 0 until total) {
                    val entry = arr.opt(i)
                    val accObj = entry as? JSONObject
                    val accountId = accObj?.optString("accountId", "")?.trim()
                        ?: (entry as? String)?.trim().orEmpty()
                    val fallbackPhp = accObj?.optString("fallbackPhp", "").orEmpty()
                    val fallbackUniq = accObj?.optString("fallbackUniq", "").orEmpty()

                    ioExecutor.execute {
                        val itemJson = try {
                            val report = httpClient.inspectAccountSessionIntegrity(
                                endpoints = endpoints,
                                vault = vault,
                                accountId = accountId,
                                fallbackPhp = fallbackPhp,
                                fallbackUniq = fallbackUniq,
                                probeServer = probeServer
                            )
                            report.toJson()
                        } catch (t: Throwable) {
                            JSONObject().apply {
                                put("accountId", accountId)
                                put("status", "NETWORK_ERROR")
                                put("vaultIntact", true)
                                put("decryptError", false)
                                put("score", 0)
                                put("message", t.message ?: "세션 무결성 검사 예외")
                            }
                        }
                        collected[i] = itemJson
                        evalJs("onSessionIntegrityItem", requestId, itemJson.toString())

                        if (remaining.decrementAndGet() == 0) {
                            val itemsOut = JSONArray()
                            var validCount = 0
                            var issueCount = 0
                            var networkErrorCount = 0
                            var decryptErrorCount = 0
                            var totalScore = 0
                            for (idx in 0 until total) {
                                val obj = collected[idx] ?: continue
                                itemsOut.put(obj)
                                totalScore += obj.optInt("score", 0)
                                when (obj.optString("status")) {
                                    "VALID" -> validCount++
                                    "NETWORK_ERROR" -> {
                                        networkErrorCount++
                                        issueCount++
                                    }
                                    "DECRYPT_ERROR" -> {
                                        decryptErrorCount++
                                        issueCount++
                                    }
                                    else -> issueCount++
                                }
                            }
                            val summary = JSONObject().apply {
                                put("requestId", requestId)
                                put("total", total)
                                put("validCount", validCount)
                                put("issueCount", issueCount)
                                put("networkErrorCount", networkErrorCount)
                                put("decryptErrorCount", decryptErrorCount)
                                put("avgScore", if (total > 0) Math.round(totalScore.toFloat() / total) else 0)
                                put("items", itemsOut)
                            }
                            evalJs("onSessionIntegrityComplete", requestId, summary.toString())
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun fetchReservationsNative(accountId: String, phpsessid: String, uniqid: String) {
            ioExecutor.execute {
                try {
                    val vaultKey = CredentialVault.normalizeAccountId(accountId)
                    val secrets = vault.getCredentials(vaultKey)
                    if (phpsessid.isNotBlank() && secrets?.hasValidCookies() != true) {
                        vault.updateCookies(vaultKey, phpsessid, uniqid)
                    }

                    val endpoints = endpointRepo.load()
                    val res = httpClient.fetchReservationsWithAutoRelogin(
                        endpoints = endpoints,
                        vault = vault,
                        accountId = vaultKey,
                        fallbackPhp = phpsessid,
                        fallbackUniq = uniqid
                    )
                    if (res.success) {
                        val b64 = Base64.encodeToString(
                            res.html.toByteArray(StandardCharsets.UTF_8),
                            Base64.NO_WRAP
                        )
                        evalJs("onReservationFetchResult", accountId, true, b64)
                    } else {
                        val errB64 = Base64.encodeToString(
                            res.message.toByteArray(StandardCharsets.UTF_8),
                            Base64.NO_WRAP
                        )
                        evalJs("onReservationFetchResult", accountId, false, errB64)
                    }
                } catch (t: Throwable) {
                    val errB64 = Base64.encodeToString(
                        (t.message ?: "예약 조회 예외").toByteArray(StandardCharsets.UTF_8),
                        Base64.NO_WRAP
                    )
                    evalJs("onReservationFetchResult", accountId, false, errB64)
                }
            }
        }

        @JavascriptInterface
        fun cancelReservationNative(accountId: String, deleteUrlPath: String, php: String, uniq: String) {
            ioExecutor.execute {
                try {
                    val vaultKey = CredentialVault.normalizeAccountId(accountId)
                    val endpoints = endpointRepo.load()
                    val res = httpClient.cancelReservationWithAutoRelogin(
                        endpoints = endpoints,
                        vault = vault,
                        accountId = vaultKey,
                        deleteUrlPath = deleteUrlPath,
                        fallbackPhp = php,
                        fallbackUniq = uniq
                    )
                    evalJs("onCancelResult", accountId, res.success, res.message)
                } catch (t: Throwable) {
                    evalJs("onCancelResult", accountId, false, t.message ?: "취소 요청 처리 오류")
                }
            }
        }

        @JavascriptInterface
        fun sendReservationNative(
            requestId: String,
            accountId: String,
            targetUrl: String,
            court: String,
            displayName: String,
            date: String,
            time1: String,
            time2: String,
            attempt: Int,
            totalAttempts: Int
        ) {
            val cleanReqId = requestId.trim()
            if (cleanReqId.isNotEmpty() && !inFlightSendRequests.add(cleanReqId)) {
                return
            }
            val submitted = runCatching {
                ioExecutor.execute {
                    try {
                        val ruleCheck = BookingRuleGuard.validateTaskForExecution(date, court, time1, time2)
                        if (!ruleCheck.valid) {
                            evalJs(
                                "onSendReservationResult",
                                requestId,
                                false,
                                -1,
                                ruleCheck.blockReason,
                                attempt,
                                totalAttempts,
                                0L,
                                false,
                                false,
                                false,
                                true,
                                false
                            )
                            return@execute
                        }
                        val vaultKey = CredentialVault.normalizeAccountId(accountId)
                        if (vaultKey.isNotBlank() && vault.getStatus(vaultKey).decryptError) {
                            evalJs(
                                "onSendReservationResult",
                                requestId,
                                false,
                                -1,
                                "Keystore 세션 복호화 실패 — 복구/재로그인 필요",
                                attempt,
                                totalAttempts,
                                0L,
                                false,
                                false,
                                true,
                                true,
                                false
                            )
                            return@execute
                        }

                        val endpoints = endpointRepo.load()
                        val effectiveTargetUrl = runCatching {
                            endpoints.resolveSameHostPath(targetUrl.ifBlank { endpoints.saveUrl })
                        }.getOrDefault(endpoints.saveUrl)

                        val origin = runCatching {
                            val u = Uri.parse(effectiveTargetUrl)
                            "${u.scheme}://${u.host}${if (u.port != -1) ":${u.port}" else ""}"
                        }.getOrDefault(endpoints.baseUrl)

                        val res = httpClient.sendReservationWithAutoRelogin(
                            endpoints = endpoints,
                            vault = vault,
                            accountId = accountId,
                            targetUrl = effectiveTargetUrl,
                            originUrl = origin,
                            courtNumber = ruleCheck.normalizedCourt,
                            dateStr = ruleCheck.normalizedDate,
                            time1 = ruleCheck.normalizedTime1,
                            time2 = ruleCheck.normalizedTime2,
                            allowRelogin = true
                        )

                        val label = displayName.ifBlank { ruleCheck.normalizedCourt }
                        val prefix = if (res.isSuccess) "[OK]" else "[FAIL]"
                        val level = if (res.isSuccess) "success" else "error"
                        evalJs(
                            "appendLog",
                            "$prefix ($attempt/$totalAttempts) $label (${ruleCheck.normalizedCourt}) — ${res.message} [${res.latencyMs}ms]",
                            level
                        )
                        evalJs(
                            "onSendReservationResult",
                            requestId,
                            res.isSuccess,
                            res.statusCode,
                            res.message,
                            attempt,
                            totalAttempts,
                            res.latencyMs,
                            res.isSlotUnavailable,
                            res.isEarlyWindow,
                            res.isSessionExpired,
                            res.isPermanentReject,
                            res.isAmbiguousOutcome
                        )
                    } catch (t: Throwable) {
                        evalJs(
                            "onSendReservationResult",
                            requestId,
                            false,
                            -1,
                            t.message ?: "전송 스레드 예외",
                            attempt,
                            totalAttempts,
                            0L,
                            false,
                            false,
                            false,
                            false,
                            false
                        )
                    } finally {
                        if (cleanReqId.isNotEmpty()) {
                            inFlightSendRequests.remove(cleanReqId)
                        }
                    }
                }
            }.isSuccess
            if (!submitted && cleanReqId.isNotEmpty()) {
                inFlightSendRequests.remove(cleanReqId)
            }
        }

        @JavascriptInterface
        fun verifyBookingOnServerNative(
            requestId: String,
            accountId: String,
            dateStr: String,
            court: String,
            time1: String,
            time2: String
        ) {
            ioExecutor.execute {
                try {
                    val endpoints = endpointRepo.load()
                    val verify = httpClient.verifyBookingOnServerWithAutoRelogin(
                        endpoints = endpoints,
                        vault = vault,
                        accountId = CredentialVault.normalizeAccountId(accountId),
                        targetDateStr = dateStr,
                        targetCourt = court,
                        targetTime1 = time1,
                        targetTime2 = time2
                    )
                    evalJs("onBookingVerifyResult", requestId, verify.toJson().toString())
                } catch (t: Throwable) {
                    evalJs(
                        "onBookingVerifyResult",
                        requestId,
                        BookingVerificationResult("UNVERIFIED", false, 0L, "", 0, t.message ?: "조회 오류").toJson().toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun fetchDateSlotAvailabilityNative(requestId: String, accountId: String, dateStr: String) {
            ioExecutor.execute {
                try {
                    val vaultKey = CredentialVault.normalizeAccountId(accountId)
                    val res = httpClient.fetchDateSlotAvailabilityWithAutoRelogin(
                        endpoints = endpointRepo.load(),
                        vault = vault,
                        accountId = vaultKey,
                        dateStr = dateStr
                    )
                    evalJs("onDateAvailabilityResult", requestId, res.toJson().toString())
                } catch (t: Throwable) {
                    evalJs(
                        "onDateAvailabilityResult",
                        requestId,
                        AvailableSlotsResult(false, dateStr, "ERROR", emptyMap(), 0, 0L, t.message ?: "조회 예외").toJson().toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun setSystemThemeNative(isDark: Boolean) {
            StellaReservationService.getPrefs(this@MainActivity)
                .edit()
                .putBoolean(KEY_UI_DARK_THEME, isDark)
                .apply()
            applySystemThemeChrome(isDark)
        }

        @JavascriptInterface
        fun syncRegisteredAccountsSnapshotNative(accountsJson: String): Boolean {
            return runCatching {
                val scrubbed = vault.scrubAccountsMetadataJson(accountsJson)
                StellaReservationService.getPrefs(this@MainActivity).edit()
                    .putString(StellaReservationService.KEY_REGISTERED_ACCOUNTS_JSON, scrubbed)
                    .commit()
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun clearLastPreWarmSyncNative(): Boolean {
            return runCatching {
                StellaReservationService.getPrefs(this@MainActivity).edit()
                    .remove(StellaReservationService.KEY_LAST_PREWARM_SYNC_JSON)
                    .apply()
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun preWarmSessionsAndNetworkNative(tasksJson: String) {
            ioExecutor.execute {
                runCatching {
                    val current = endpointRepo.load()
                    val ping = httpClient.calibrateServerClock(current)
                    if (ping.success && ping.serverDateEpochMs > 0L) {
                        endpointRepo.updateClockSkew(ping.clockSkewMs, ping.clockUncertaintyMs)
                        evalJs("onPreWarmClockResult", ping.toJson().toString())
                    }
                    val prefs = StellaReservationService.getPrefs(this@MainActivity)
                    val registeredJson = prefs.getString(StellaReservationService.KEY_REGISTERED_ACCOUNTS_JSON, "[]") ?: "[]"
                    val runner = ReservationBatchRunner(httpClient, endpointDetector, vault)
                    val summary = runner.preWarmSessionsAndSync(
                        tasksJson = tasksJson,
                        allAccountsJson = registeredJson,
                        initialEndpoints = endpointRepo.load(),
                        syncReservations = true
                    )
                    endpointRepo.save(summary.updatedEndpoints)
                    val summaryJson = summary.toJson().toString()
                    evalJs("onPreWarmSessionsResult", summaryJson)
                }
            }
        }

        @JavascriptInterface
        fun getNetworkStateNative(): String {
            return runCatching {
                AndroidRuntimePolicy.inspectNetworkState(this@MainActivity).toJson().toString()
            }.getOrDefault("{\"isOnline\":true,\"transport\":\"UNKNOWN\",\"summaryText\":\"\"}")
        }

        @JavascriptInterface
        fun pingServerNative(rawBaseUrl: String) {
            ioExecutor.execute {
                try {
                    val current = endpointRepo.load()
                    val overrideEndpoints = runCatching {
                        val base = ServerEndpointConfig.normalizeEndpointUrl(rawBaseUrl, current.baseUrl)
                        current.copy(baseUrl = base, scheduleUrl = "$base/m/sub01_07_01.html")
                    }.getOrDefault(current)

                    val ping = httpClient.calibrateServerClock(overrideEndpoints)
                    if (ping.success && ping.serverDateEpochMs > 0L) {
                        endpointRepo.updateClockSkew(ping.clockSkewMs, ping.clockUncertaintyMs)
                    }
                    evalJs("onServerPingResult", ping.toJson().toString())
                } catch (t: Throwable) {
                    evalJs(
                        "onServerPingResult",
                        PingResult(false, rawBaseUrl, -1, 0L, 0L, 0L, t.message ?: "서버 핑 오류").toJson().toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun getServerEndpointsNative(): String = endpointRepo.load().toJson().toString()

        @JavascriptInterface
        fun setServerEndpointsNative(
            saveUrl: String,
            scheduleUrl: String,
            baseUrl: String,
            autoDetect: Boolean
        ): Boolean {
            return runCatching {
                val existing = endpointRepo.load()
                val normalizedBase = ServerEndpointConfig.normalizeEndpointUrl(
                    baseUrl,
                    ServerEndpointConfig.DEFAULT_BASE_URL
                )
                val normalizedSave = ServerEndpointConfig.normalizeEndpointUrl(
                    saveUrl,
                    "$normalizedBase/m/sub01_07_01_save.php"
                )
                val normalizedSchedule = ServerEndpointConfig.normalizeEndpointUrl(
                    scheduleUrl,
                    "$normalizedBase/m/sub01_07_01.html"
                )
                endpointRepo.save(
                    existing.copy(
                        baseUrl = normalizedBase,
                        saveUrl = normalizedSave,
                        scheduleUrl = normalizedSchedule,
                        autoDetect = autoDetect
                    )
                )
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun setClockSyncEnabledNative(enabled: Boolean): Boolean {
            return runCatching {
                endpointRepo.setClockSyncEnabled(enabled)
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun detectServerEndpointsNative(baseUrl: String): String {
            return runCatching {
                val result = endpointDetector.detect(baseUrl)
                if (result.success) {
                    val existing = endpointRepo.load()
                    val nowEpoch = System.currentTimeMillis()
                    endpointRepo.save(
                        existing.copy(
                            baseUrl = result.baseUrl,
                            saveUrl = result.saveUrl,
                            scheduleUrl = result.scheduleUrl,
                            lastDetectedTime = result.detectedAt,
                            lastDetectedEpochMs = nowEpoch
                        )
                    )
                    endpointRepo.updateLastDetectedTime(result.detectedAt, nowEpoch)
                }
                result.toJson().toString()
            }.getOrElse { e ->
                ServerEndpointDetector.DetectResult(
                    success = false,
                    baseUrl = baseUrl,
                    saveUrl = "",
                    scheduleUrl = "",
                    latencyMs = 0L,
                    responseCode = -1,
                    message = e.message ?: "서버 엔드포인트 탐지 예외"
                ).toJson().toString()
            }
        }

        @JavascriptInterface
        fun claimScheduledExecutionNative(targetTimestamp: Long): Boolean =
            StellaReservationService.claimScheduledExecution(this@MainActivity, targetTimestamp)

        @JavascriptInterface
        fun setAgentSwarmConfigNative(configJson: String): Boolean {
            return runCatching {
                val cleanJson = AgentSwarmConfig.fromJson(configJson).toJson().toString()
                StellaReservationService.getPrefs(this@MainActivity)
                    .edit()
                    .putString(StellaReservationService.KEY_AGENT_CONFIG_JSON, cleanJson)
                    .commit()
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun getAgentSwarmConfigNative(): String {
            return runCatching {
                val raw = StellaReservationService.getPrefs(this@MainActivity)
                    .getString(StellaReservationService.KEY_AGENT_CONFIG_JSON, "")
                AgentSwarmConfig.fromJson(raw).toJson().toString()
            }.getOrDefault(AgentSwarmConfig().toJson().toString())
        }

        @JavascriptInterface
        fun isAnyExecutionActiveNative(): Boolean =
            StellaReservationService.isBatchRunning() || activeBatchCancelFlags.isNotEmpty()

        @JavascriptInterface
        fun runMultiAgentBatchNative(
            batchId: String,
            tasksJson: String,
            retryCount: Int,
            configJson: String
        ) {
            val cancelFlag = AtomicBoolean(false)
            if ((batchId.isNotBlank() && activeBatchCancelFlags.containsKey(batchId)) ||
                !StellaReservationService.tryAcquireBatchExecution("FOREGROUND", cancelFlag)
            ) {
                val busyReport = JSONObject().apply {
                    put("totalTargets", 0)
                    put("successCount", 0)
                    put("failCount", 1)
                    put("busyConflict", true)
                    put("error", "이미 예약 실행(${StellaReservationService.getActiveExecutionSource()})이 진행 중입니다.")
                    put("items", JSONArray())
                }.toString()
                evalJs("onMultiAgentBatchCompleted", batchId, busyReport)
                return
            }
            activeBatchCancelFlags[batchId] = cancelFlag
            val submitted = runCatching {
                ioExecutor.execute {
                    val journalStore = ExecutionJournal.PrefsJournalStore(
                        StellaReservationService.getPrefs(this@MainActivity)
                    )
                    val execRunId = "fg_${batchId.ifBlank { System.currentTimeMillis().toString() }}"
                    ExecutionJournal.beginRun(journalStore, execRunId, "FOREGROUND", tasksJson)
                    try {
                        val agentConfig = AgentSwarmConfig.fromJson(configJson)
                        val endpoints = endpointRepo.load()
                        val runner = ReservationBatchRunner(httpClient, endpointDetector, vault)
                        var lastEmitMs = 0L
                        val output = runner.runBatch(
                            tasksJson = tasksJson,
                            retryCount = retryCount,
                            initialEndpoints = endpoints,
                            agentConfig = agentConfig,
                            cancelFlag = cancelFlag,
                            onProgress = { snapshot ->
                                val nowMs = System.currentTimeMillis()
                                if (snapshot.phase != "EXECUTING" || (nowMs - lastEmitMs) >= 60L) {
                                    lastEmitMs = nowMs
                                    evalJs("onAgentSwarmProgress", batchId, snapshot.toJson().toString())
                                }
                            }
                        )
                        endpointRepo.save(output.updatedEndpoints)
                        evalJs("onMultiAgentBatchCompleted", batchId, output.reportJson)
                    } catch (e: Exception) {
                        val errReport = JSONObject().apply {
                            put("totalTargets", 0)
                            put("successCount", 0)
                            put("failCount", 1)
                            put("error", e.message ?: "멀티 에이전트 실행 오류")
                            put("items", JSONArray())
                        }.toString()
                        evalJs("onMultiAgentBatchCompleted", batchId, errReport)
                    } finally {
                        ExecutionJournal.finishRun(journalStore, execRunId)
                        activeBatchCancelFlags.remove(batchId)
                        StellaReservationService.releaseBatchExecution(cancelFlag)
                    }
                }
            }.isSuccess
            if (!submitted) {
                activeBatchCancelFlags.remove(batchId)
                StellaReservationService.releaseBatchExecution(cancelFlag)
                val errReport = JSONObject().apply {
                    put("totalTargets", 0)
                    put("successCount", 0)
                    put("failCount", 1)
                    put("error", "실행 스레드 큐에 작업을 등록하지 못했습니다.")
                    put("items", JSONArray())
                }.toString()
                evalJs("onMultiAgentBatchCompleted", batchId, errReport)
            }
        }

        @JavascriptInterface
        fun cancelMultiAgentBatchNative(batchId: String): Boolean {
            if (batchId.isBlank()) {
                var any = false
                activeBatchCancelFlags.values.forEach { flag ->
                    flag.set(true)
                    any = true
                }
                if (StellaReservationService.cancelActiveBatchExecution()) {
                    any = true
                }
                return any
            }
            val flag = activeBatchCancelFlags[batchId] ?: return false
            flag.set(true)
            return true
        }

        @JavascriptInterface
        fun scheduleReservationNative(
            timestampMs: Long,
            tasksJson: String,
            retryCount: Int,
            bgEnabled: Boolean,
            agentConfigJson: String
        ): Boolean {
            return try {
                StellaReservationService.scheduleAlarm(
                    context = this@MainActivity,
                    targetTimeMs = timestampMs,
                    tasksJson = tasksJson,
                    retryCount = retryCount,
                    bgEnabled = bgEnabled,
                    agentConfigJson = agentConfigJson
                )
                if (bgEnabled) {
                    promptBatteryOptimizationAndExactAlarmIfNeeded()
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun requestBatteryOptimizationNative(): Boolean {
            return runCatching {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                    runOnUiThread {
                        @SuppressLint("BatteryLife")
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    }
                    true
                } else {
                    false
                }
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun requestNotificationPermissionNative(): Boolean {
            return runCatching {
                val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                } else {
                    NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()
                }
                if (granted) return false
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val prefs = StellaReservationService.getPrefs(this@MainActivity)
                    val promptedBefore = prefs.getBoolean(KEY_NOTIF_PROMPTED, false)
                    val canShowPrompt = !promptedBefore ||
                        shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)
                    if (canShowPrompt) {
                        prefs.edit().putBoolean(KEY_NOTIF_PROMPTED, true).apply()
                        runOnUiThread {
                            requestPermissions(
                                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                                POST_NOTIF_REQUEST_CODE
                            )
                        }
                    } else {
                        openNotificationSettingsPage()
                    }
                } else {
                    openNotificationSettingsPage()
                }
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun requestExactAlarmPermissionNative(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false
            return runCatching {
                val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                if (!am.canScheduleExactAlarms()) {
                    runOnUiThread {
                        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    }
                    true
                } else {
                    false
                }
            }.getOrDefault(false)
        }

        private fun promptBatteryOptimizationAndExactAlarmIfNeeded() {
            val nowMs = System.currentTimeMillis()
            if (nowMs - lastPermissionPromptMs < 300_000L) return
            lastPermissionPromptMs = nowMs
            runOnUiThread {
                try {
                    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                    val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                    val exactNeeded = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()
                    if (exactNeeded) {
                        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    } else if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                        @SuppressLint("BatteryLife")
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun cancelScheduledReservationNative(): Boolean {
            return runCatching {
                StellaReservationService.cancelAlarm(this@MainActivity)
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun getSchedulerStatusNative(): String {
            return runCatching {
                val prefs = StellaReservationService.getPrefs(this@MainActivity)
                val rawTasks = prefs.getString(StellaReservationService.KEY_TASKS_JSON, "[]") ?: "[]"
                val safeTasks = vault.scrubTasksJson(rawTasks)
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                val batteryOk = pm.isIgnoringBatteryOptimizations(packageName)
                val exactAlarmOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.canScheduleExactAlarms()
                } else {
                    true
                }
                val notificationsOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                } else {
                    NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()
                }
                var lastReport = prefs.getString(StellaReservationService.KEY_LAST_REPORT_JSON, "") ?: ""
                var lastExecutionTime = prefs.getString(StellaReservationService.KEY_LAST_EXECUTION_TIME, "") ?: ""
                if (!StellaReservationService.isBatchRunning() && activeBatchCancelFlags.isEmpty()) {
                    val recovered = ExecutionJournal.consumeInterruptedRecoveryReport(
                        ExecutionJournal.PrefsJournalStore(prefs)
                    )
                    if (!recovered.isNullOrBlank()) {
                        lastReport = recovered
                        lastExecutionTime = KstClock.formatTimestamp()
                        prefs.edit()
                            .putString(StellaReservationService.KEY_LAST_REPORT_JSON, recovered)
                            .putString(StellaReservationService.KEY_LAST_EXECUTION_TIME, lastExecutionTime)
                            .commit()
                    }
                }
                val policyJson = AndroidRuntimePolicy.inspect(this@MainActivity, prefs).toJson()
                JSONObject().apply {
                    put("isScheduled", prefs.getBoolean(StellaReservationService.KEY_IS_SCHEDULED, false))
                    put("isRunning", StellaReservationService.isBatchRunning())
                    put("bgEnabled", prefs.getBoolean(StellaReservationService.KEY_BG_ENABLED, false))
                    put("targetTimestamp", prefs.getLong(StellaReservationService.KEY_TARGET_TIMESTAMP, 0L))
                    put("tasksJson", safeTasks)
                    put("retryCount", prefs.getInt(StellaReservationService.KEY_RETRY_COUNT, 3))
                    put("agentConfigJson", prefs.getString(StellaReservationService.KEY_AGENT_CONFIG_JSON, ""))
                    put("lastReportJson", lastReport)
                    put("lastExecutionTime", lastExecutionTime)
                    put("lastPreWarmSyncJson", prefs.getString(StellaReservationService.KEY_LAST_PREWARM_SYNC_JSON, "") ?: "")
                    val keyIter = policyJson.keys()
                    while (keyIter.hasNext()) {
                        val key = keyIter.next()
                        put(key, policyJson.get(key))
                    }
                    put("batteryOptimizationIgnored", batteryOk)
                    put("canScheduleExactAlarms", exactAlarmOk)
                    put("canPostNotifications", notificationsOk)
                }.toString()
            }.getOrDefault("{}")
        }

        @JavascriptInterface
        fun getRuntimePolicyDiagnosticsNative(): String {
            return runCatching {
                val prefs = StellaReservationService.getPrefs(this@MainActivity)
                AndroidRuntimePolicy.inspect(this@MainActivity, prefs).toJson().toString()
            }.getOrDefault("{}")
        }

        @JavascriptInterface
        fun openAppBatterySettingsNative(): Boolean {
            val candidates = buildList {
                add(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.parse("package:$packageName")
                    }
                )
                add(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
            return launchFirstResolvableSettingsIntent(candidates)
        }

        @JavascriptInterface
        fun openPowerSaverSettingsNative(): Boolean {
            val candidates = buildList {
                add(Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS))
                add(Intent(Intent.ACTION_POWER_USAGE_SUMMARY))
                add(Intent(Settings.ACTION_SETTINGS))
            }
            return launchFirstResolvableSettingsIntent(candidates)
        }

        @JavascriptInterface
        fun clearRuntimePolicyErrorNative(): Boolean {
            return runCatching {
                val prefs = StellaReservationService.getPrefs(this@MainActivity)
                AndroidRuntimePolicy.clearPolicyError(prefs)
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun clearLastExecutionResultNative() {
            StellaReservationService.getPrefs(this@MainActivity)
                .edit()
                .remove(StellaReservationService.KEY_LAST_REPORT_JSON)
                .remove(StellaReservationService.KEY_LAST_EXECUTION_TIME)
                .apply()
        }

        @JavascriptInterface
        fun startBackgroundService() {
            StellaReservationService.startServiceIfNeeded(this@MainActivity)
        }

        @JavascriptInterface
        fun stopBackgroundService() {
            stopService(Intent(this@MainActivity, StellaReservationService::class.java))
        }

        @JavascriptInterface
        fun setBgEnabledNative(enabled: Boolean) {
            StellaReservationService.getPrefs(this@MainActivity)
                .edit()
                .putBoolean(StellaReservationService.KEY_BG_ENABLED, enabled)
                .apply()
            if (enabled) {
                StellaReservationService.startServiceIfNeeded(this@MainActivity)
            } else {
                StellaReservationService.stopServiceIfIdle(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun saveFileNative(fileName: String, content: String, mimeType: String): Boolean {
            return try {
                val isImage = mimeType.startsWith("image/", ignoreCase = true) ||
                    content.startsWith("data:image/", ignoreCase = true)
                val ext = when {
                    mimeType.equals("application/json", ignoreCase = true) -> ".json"
                    mimeType.equals("image/png", ignoreCase = true) -> ".png"
                    mimeType.equals("image/jpeg", ignoreCase = true) -> ".jpg"
                    else -> null
                }
                val safeFileName = FileSafety.sanitizeFileName(fileName, ext)
                val bytes = if (isImage && content.contains(",")) {
                    android.util.Base64.decode(content.substringAfter(","), android.util.Base64.DEFAULT)
                } else {
                    content.toByteArray(StandardCharsets.UTF_8)
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, safeFileName)
                        put(MediaStore.MediaColumns.MIME_TYPE, mimeType.ifBlank { "application/octet-stream" })
                        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("MediaStore Downloads URI 생성 실패")
                    contentResolver.openOutputStream(uri)?.use {
                        it.write(bytes)
                        it.flush()
                    } ?: throw IllegalStateException("출력 스트림 열기 실패")
                } else {
                    @Suppress("DEPRECATION")
                    val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    val targetDir = runCatching {
                        if (!downloadsDir.exists()) downloadsDir.mkdirs()
                        val testFile = FileSafety.resolveWithinDirectory(downloadsDir, safeFileName)
                        testFile.writeBytes(bytes)
                        downloadsDir
                    }.getOrElse {
                        val fallbackDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir
                        if (!fallbackDir.exists()) fallbackDir.mkdirs()
                        FileSafety.resolveWithinDirectory(fallbackDir, safeFileName).writeBytes(bytes)
                        fallbackDir
                    }
                    if (targetDir !== downloadsDir) {
                        evalJs("appendLog", "[IO] 공용 다운로드 권한 제한으로 앱 전용 폴더(${targetDir.name})에 저장했습니다: $safeFileName", "system")
                    }
                }

                runOnUiThread {
                    showSystemNotification("다운로드 완료", "다운로드 폴더에 $safeFileName 파일이 저장되었습니다.")
                    evalJs("appendLog", "[IO] 다운로드 폴더에 $safeFileName 파일이 성공적으로 저장되었습니다.", "success")
                }
                true
            } catch (_: Exception) {
                runOnUiThread {
                    evalJs("appendLog", "[ERR] 파일 저장 실패: $fileName", "error")
                }
                false
            }
        }

        @JavascriptInterface
        fun exportData(jsonData: String) {
            val fileName = "teco_tasks_${System.currentTimeMillis()}.json"
            saveFileNative(fileName, jsonData, "application/json")
        }

        @JavascriptInterface
        fun shareFileNative(fileName: String, content: String) {
            val safeName = FileSafety.sanitizeFileName(fileName, null, "teco_export.txt")
            val mimeType = if (safeName.endsWith(".json", ignoreCase = true)) "application/json" else "text/plain"
            ioExecutor.execute {
                try {
                    val reportsDir = File(cacheDir, "reports")
                    if (!reportsDir.exists()) reportsDir.mkdirs()
                    cleanupOldReportCache(reportsDir)
                    val outFile = FileSafety.resolveWithinDirectory(reportsDir, safeName, null, "teco_export.txt")
                    outFile.writeText(content, StandardCharsets.UTF_8)
                    val uri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        outFile
                    )
                    runOnUiThread {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = mimeType
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_SUBJECT, safeName)
                            putExtra(Intent.EXTRA_TITLE, safeName)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "파일 저장 / 공유 ($safeName)"))
                    }
                } catch (e: Exception) {
                    evalJs("appendLog", "[ERR] 공유 실패: ${e.message ?: "알 수 없는 오류"}", "error")
                }
            }
        }

        @JavascriptInterface
        fun openExternalBrowser(rawUrl: String) {
            val base = endpointRepo.load().baseUrl
            val targetUrl = runCatching {
                ServerEndpointConfig.normalizeEndpointUrl(rawUrl, base)
            }.getOrDefault(base)

            runOnUiThread {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl)))
                } catch (e: Exception) {
                    evalJs("appendLog", "[ERR] 외부 브라우저 열기 실패: ${e.message ?: "알 수 없는 오류"}", "error")
                }
            }
        }

        @JavascriptInterface
        fun setCookie(url: String, cookieValue: String) {
            val safeUrl = runCatching { ServerEndpointConfig.normalizeAndValidateUrl(url) }.getOrNull() ?: return
            CookieManager.getInstance().apply {
                setAcceptCookie(true)
                setCookie(safeUrl, cookieValue)
                flush()
            }
        }

        @JavascriptInterface
        fun showSystemNotification(title: String, message: String) {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    if (ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.POST_NOTIFICATIONS
                        ) != PackageManager.PERMISSION_GRANTED
                    ) {
                        return@runOnUiThread
                    }
                }
                val builder = NotificationCompat.Builder(this@MainActivity, CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_stat_teco)
                    .setColor(Color.parseColor("#171717"))
                    .setContentTitle(title)
                    .setContentText(message)
                    .setStyle(NotificationCompat.BigTextStyle().bigText(message))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true)
                NotificationManagerCompat.from(this@MainActivity)
                    .notify(notifCounter.getAndIncrement(), builder.build())
            }
        }

        @JavascriptInterface
        fun showToast(msg: String) {
            evalJs("appendLog", "[SYS] $msg", "system")
        }

        @JavascriptInterface
        fun vibrate(milliseconds: Long) {
            val clamped = milliseconds.coerceIn(1L, 3000L)
            try {
                val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                    vm.defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(clamped)
                }
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun getAppVersionInfoNative(): String {
            return runCatching {
                val cfg = updateConfigRepo.load()
                cfg.toJson().apply {
                    put("versionName", BuildConfig.VERSION_NAME)
                    put("versionCode", BuildConfig.VERSION_CODE)
                    put("packageName", packageName)
                    put("canRequestPackageInstalls", AndroidApkVerifier.canRequestPackageInstalls(this@MainActivity))
                }.toString()
            }.getOrDefault("{}")
        }

        @JavascriptInterface
        fun setAppUpdateConfigNative(configJson: String): Boolean {
            return runCatching {
                val normalized = AppUpdateConfig.normalizeConfig(configJson, updateConfigRepo.load())
                updateConfigRepo.save(normalized)
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun checkForAppUpdateNative(manual: Boolean) {
            if (manual) {
                pendingManualUpdateCheck.set(true)
            }
            if (!updateCheckRunning.compareAndSet(false, true)) return
            val initialManual = manual || pendingManualUpdateCheck.getAndSet(false)
            ioExecutor.execute {
                try {
                    val cfg = updateConfigRepo.load()
                    val result = updateHttpClient.checkForUpdate(
                        config = cfg,
                        currentVersionName = BuildConfig.VERSION_NAME,
                        currentVersionCode = BuildConfig.VERSION_CODE,
                        manual = initialManual
                    )
                    val effectiveManual = result.manual || pendingManualUpdateCheck.getAndSet(false)
                    val finalResult = if (effectiveManual != result.manual) {
                        val clearedSkip = if (effectiveManual) false else result.isSkippedVersion
                        result.copy(manual = effectiveManual, isSkippedVersion = clearedSkip)
                    } else {
                        result
                    }
                    if (finalResult.success) {
                        updateConfigRepo.markChecked(finalResult.checkedAtEpochMs)
                        lastCheckedManifest = finalResult.manifest
                    }
                    evalJs("onAppUpdateCheckResult", finalResult.toJson().toString())
                } catch (e: Exception) {
                    val effectiveManual = initialManual || pendingManualUpdateCheck.getAndSet(false)
                    val fail = AppUpdateCheckResult(
                        success = false,
                        manual = effectiveManual,
                        currentVersionName = BuildConfig.VERSION_NAME,
                        currentVersionCode = BuildConfig.VERSION_CODE,
                        errorMessage = e.message ?: "업데이트 확인 실패"
                    )
                    evalJs("onAppUpdateCheckResult", fail.toJson().toString())
                } finally {
                    updateCheckRunning.set(false)
                }
            }
        }

        @JavascriptInterface
        fun startAppUpdateDownloadNative(manifestJson: String) {
            if (!updateDownloadRunning.compareAndSet(false, true)) return
            updateCancelFlag.set(false)
            ioExecutor.execute {
                try {
                    val cfg = updateConfigRepo.load()
                    val baseForRelative = if (cfg.sourceMode == AppUpdateConfig.SOURCE_CUSTOM_MANIFEST &&
                        cfg.customManifestUrl.isNotBlank()
                    ) {
                        cfg.customManifestUrl
                    } else {
                        "${cfg.githubApiBaseUrl.trimEnd('/')}/repos/${cfg.githubRepo}/releases/latest"
                    }
                    val parsed = AppUpdateParser.parseManifestJson(
                        rawJson = manifestJson,
                        manifestBaseUrl = baseForRelative,
                        sourceMode = cfg.sourceMode,
                        allowLoopbackHttp = false,
                        sourceLabel = if (cfg.sourceMode == AppUpdateConfig.SOURCE_CUSTOM_MANIFEST) {
                            cfg.customManifestUrl
                        } else {
                            "GitHub Releases (${cfg.githubRepo})"
                        }
                    )
                    val checked = lastCheckedManifest
                    val effectiveManifest = if (checked != null &&
                        checked.apkUrl == parsed.apkUrl &&
                        checked.sha256.isNotBlank()
                    ) {
                        parsed.copy(sha256 = checked.sha256)
                    } else {
                        parsed
                    }

                    val updatesDir = File(cacheDir, "updates")
                    val downloadedApk = updateHttpClient.downloadAndVerifyApk(
                        manifest = effectiveManifest,
                        updatesDir = updatesDir,
                        sourceMode = cfg.sourceMode,
                        cancelFlag = updateCancelFlag,
                        userAgentVersion = BuildConfig.VERSION_NAME
                    ) { pct, doneBytes, totalBytes ->
                        val prog = AppUpdateProgress(
                            stage = AppUpdateProgress.STAGE_DOWNLOADING,
                            percent = pct,
                            downloadedBytes = doneBytes,
                            totalBytes = totalBytes,
                            message = "업데이트 APK 다운로드 중 ($pct%)"
                        )
                        evalJs("onAppUpdateProgress", prog.toJson().toString())
                    }

                    val verifyingProg = AppUpdateProgress(
                        stage = AppUpdateProgress.STAGE_VERIFYING,
                        percent = 100,
                        downloadedBytes = downloadedApk.length(),
                        totalBytes = downloadedApk.length(),
                        fileName = downloadedApk.name,
                        sha256Verified = effectiveManifest.sha256.isNotBlank(),
                        message = "패키지 및 서명 키 일치 검증 중..."
                    )
                    evalJs("onAppUpdateProgress", verifyingProg.toJson().toString())

                    val verify = AndroidApkVerifier.verifyDownloadedApk(
                        context = this@MainActivity,
                        apkFile = downloadedApk,
                        currentVersionCode = BuildConfig.VERSION_CODE
                    )
                    if (!verify.valid) {
                        runCatching { downloadedApk.delete() }
                        pendingVerifiedApk = null
                        val fail = AppUpdateProgress(
                            stage = AppUpdateProgress.STAGE_FAILED,
                            message = verify.errorMessage.ifBlank { "APK 검증 실패" }
                        )
                        evalJs("onAppUpdateProgress", fail.toJson().toString())
                        return@execute
                    }

                    pendingVerifiedApk = downloadedApk
                    updateConfigRepo.savePendingApk(
                        apkPath = downloadedApk.absolutePath,
                        expectedSha256 = effectiveManifest.sha256,
                        awaitUnknownSourcesPermission = false
                    )
                    val ready = AppUpdateProgress(
                        stage = AppUpdateProgress.STAGE_READY_TO_INSTALL,
                        percent = 100,
                        downloadedBytes = downloadedApk.length(),
                        totalBytes = downloadedApk.length(),
                        fileName = downloadedApk.name,
                        sha256Verified = effectiveManifest.sha256.isNotBlank(),
                        signatureVerified = verify.signatureVerified,
                        message = "무결성·서명 검증 완료"
                    )
                    evalJs("onAppUpdateProgress", ready.toJson().toString())
                    launchVerifiedApkInstall(downloadedApk)
                } catch (e: Throwable) {
                    val fail = AppUpdateProgress(
                        stage = AppUpdateProgress.STAGE_FAILED,
                        message = e.message ?: "업데이트 다운로드 실패"
                    )
                    evalJs("onAppUpdateProgress", fail.toJson().toString())
                } finally {
                    updateDownloadRunning.set(false)
                }
            }
        }

        @JavascriptInterface
        fun cancelAppUpdateDownloadNative(): Boolean {
            updateCancelFlag.set(true)
            return true
        }

        @JavascriptInterface
        fun installPendingUpdateNative(): Boolean {
            val apk = resolvePendingVerifiedApk() ?: return false
            if (!apk.exists()) return false
            launchVerifiedApkInstall(apk)
            return true
        }

        @JavascriptInterface
        fun skipAppUpdateVersionNative(versionCode: Int): Boolean {
            return runCatching {
                updateConfigRepo.setIgnoredVersionCode(versionCode.coerceAtLeast(0))
                true
            }.getOrDefault(false)
        }

        private val lastHapticAtMs = AtomicLong(0L)

        @JavascriptInterface
        fun performHapticFeedbackNative(kind: String?): Boolean {
            val now = System.currentTimeMillis()
            val prev = lastHapticAtMs.get()
            if (now - prev < 20L || !lastHapticAtMs.compareAndSet(prev, now)) {
                return false
            }
            val code = resolveHapticFeedbackCode(kind)
            runOnUiThread {
                if (!isDestroyed && !isFinishing && ::webView.isInitialized) {
                    runCatching { webView.performHapticFeedback(code) }
                }
            }
            return true
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread {
                StellaReservationService.stopServiceIfIdle(this@MainActivity)
                finish()
            }
        }
    }

    private fun launchFirstResolvableSettingsIntent(candidates: List<Intent>): Boolean {
        val chosen = candidates.firstOrNull { intent ->
            runCatching { intent.resolveActivity(packageManager) != null }.getOrDefault(false)
        } ?: return false
        runOnUiThread {
            runCatching {
                startActivity(chosen.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
        return true
    }

    companion object {
        private const val CHANNEL_ID = "stella_alerts"
        private const val STATE_PENDING_REPORT_JSON = "state_pending_report_json"
        private const val KEY_UI_DARK_THEME = "key_ui_dark_theme"
        private const val KEY_NOTIF_PROMPTED = "key_notif_prompted"
        private const val FILE_CHOOSER_REQUEST_CODE = 1001
        private const val POST_NOTIF_REQUEST_CODE = 1002
        private const val ASSET_HOST = "appassets.androidplatform.net"
        private const val APP_ASSET_URL = "https://appassets.androidplatform.net/assets/tool.html"

        @Volatile
        private var instanceRef: WeakReference<MainActivity>? = null

        fun notifyBackgroundExecutionCompleted(reportJson: String) {
            val activity = instanceRef?.get() ?: return
            if (!activity.isFinishing && !activity.isDestroyed) {
                activity.dispatchBackgroundReportToJs(reportJson)
            }
        }

        fun notifyScheduledTargetRecalibrated(targetTimestampMs: Long) {
            val activity = instanceRef?.get() ?: return
            if (!activity.isFinishing && !activity.isDestroyed && targetTimestampMs > 0L) {
                activity.evalJs("onScheduledTargetRecalibrated", targetTimestampMs)
            }
        }

        fun notifyPreWarmSyncCompleted(summaryJson: String) {
            val activity = instanceRef?.get() ?: return
            if (!activity.isFinishing && !activity.isDestroyed && activity.isPageLoaded && summaryJson.isNotBlank()) {
                activity.evalJs("onPreWarmSessionsResult", summaryJson)
            }
        }

        fun resolveHapticFeedbackCode(kind: String?, sdkInt: Int = Build.VERSION.SDK_INT): Int {
            return when (kind?.trim()?.lowercase()) {
                "tick", "tab", "switch", "chip", "step" -> HapticFeedbackConstants.CLOCK_TICK
                "confirm", "primary", "success", "apply" -> {
                    if (sdkInt >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM
                    else HapticFeedbackConstants.VIRTUAL_KEY
                }
                "reject", "danger", "error", "warn" -> {
                    if (sdkInt >= Build.VERSION_CODES.R) HapticFeedbackConstants.REJECT
                    else HapticFeedbackConstants.LONG_PRESS
                }
                "long" -> HapticFeedbackConstants.LONG_PRESS
                else -> HapticFeedbackConstants.VIRTUAL_KEY
            }
        }
    }
}

private fun AccountSecrets.hasValidCookies(): Boolean =
    phpsessid.isNotBlank()
