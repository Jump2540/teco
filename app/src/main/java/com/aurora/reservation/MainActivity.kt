package com.aurora.reservation

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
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
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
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
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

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
    private var pendingReportJson: String? = null

    private lateinit var vault: CredentialVault
    private lateinit var endpointRepo: PrefsServerEndpointRepository
    private val httpClient = DbgtaHttpClient()
    private val endpointDetector = ServerEndpointDetector()
    private val notifCounter = AtomicInteger(10000)
    private val ioExecutor: ExecutorService = Executors.newCachedThreadPool()
    private val activeBatchCancelFlags = ConcurrentHashMap<String, AtomicBoolean>()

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
        endpointRepo = PrefsServerEndpointRepository(StellaReservationService.getPrefs(this))

        setContentView(R.layout.activity_main)
        createNotificationChannel()
        requestPostNotificationsIfNeeded()

        // Only launch background foreground service when actively scheduled or configured
        StellaReservationService.startServiceIfNeeded(this)

        webView = findViewById(R.id.webView)
        configureWebView()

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
                            Toast.makeText(
                                this@MainActivity,
                                "'뒤로' 버튼을 한번 더 누르시면 종료됩니다.",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    }
                }
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntentReport(intent)
    }

    override fun onDestroy() {
        if (instanceRef?.get() === this) {
            instanceRef = null
        }
        activeBatchCancelFlags.values.forEach { it.set(true) }
        activeBatchCancelFlags.clear()
        ioExecutor.shutdownNow()
        if (::webView.isInitialized) {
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
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, false)
        }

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
                val pending = pendingReportJson
                if (!pending.isNullOrBlank()) {
                    pendingReportJson = null
                    dispatchBackgroundReportToJs(pending)
                }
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
            webView.postDelayed({ dispatchBackgroundReportToJs(reportJson) }, 350L)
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

    private fun evalJs(functionName: String, vararg args: Any?) {
        val script = JsBridgeSerializer.buildCall(functionName, *args)
        runOnUiThread {
            webView.evaluateJavascript(script, null)
        }
    }

    private fun requestPostNotificationsIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), POST_NOTIF_REQUEST_CODE)
            }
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
            lightColor = Color.parseColor("#00E676")
        }
        nm.createNotificationChannel(channel)
    }

    inner class AndroidBridge {

        @JavascriptInterface
        fun saveAccountCredentialsNative(
            accountId: String,
            userPw: String,
            phpsessid: String,
            uniqid: String
        ): Boolean {
            return runCatching {
                vault.saveCredentials(
                    accountId = accountId,
                    userPw = userPw.ifBlank { null },
                    phpsessid = phpsessid,
                    uniqid = uniqid
                )
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun getAccountCredentialStatusNative(accountId: String): String {
            return vault.getStatus(accountId).toJson().toString()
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
                vault.deleteCredentials(accountId)
                true
            }.getOrDefault(false)
        }

        @JavascriptInterface
        fun loginNative(accountId: String, idVal: String, pwVal: String) {
            ioExecutor.execute {
                val effectivePw = pwVal.ifBlank {
                    vault.getCredentials(accountId)?.userPw.orEmpty()
                }
                if (pwVal.isNotBlank() || idVal.isNotBlank()) {
                    vault.saveCredentials(
                        accountId = accountId,
                        userPw = pwVal.ifBlank { null },
                        phpsessid = null,
                        uniqid = null,
                        userId = idVal.ifBlank { null }
                    )
                }

                val endpoints = endpointRepo.load()
                val res = httpClient.login(endpoints, idVal, effectivePw)
                if (res.success) {
                    vault.updateCookies(accountId, res.phpsessid, res.uniqid)
                    val maskedPhp = CredentialVault.maskToken(res.phpsessid)
                    val maskedUniq = CredentialVault.maskToken(res.uniqid)
                    evalJs("onAutoLoginResult", accountId, true, maskedPhp, maskedUniq, "")
                } else {
                    evalJs("onAutoLoginResult", accountId, false, "", "", res.message)
                }
            }
        }

        @JavascriptInterface
        fun fetchReservationsNative(accountId: String, phpsessid: String, uniqid: String) {
            ioExecutor.execute {
                val secrets = vault.getCredentials(accountId)
                val effectivePhp = secrets?.phpsessid?.ifBlank { null } ?: phpsessid
                val effectiveUniq = secrets?.uniqid?.ifBlank { null } ?: uniqid
                if (phpsessid.isNotBlank() && secrets?.hasValidCookies() != true) {
                    vault.updateCookies(accountId, phpsessid, uniqid)
                }

                val endpoints = endpointRepo.load()
                val res = httpClient.fetchReservations(endpoints, effectivePhp, effectiveUniq)
                if (res.success) {
                    val b64 = Base64.encodeToString(
                        res.html.toByteArray(StandardCharsets.UTF_8),
                        Base64.NO_WRAP
                    )
                    evalJs("onReservationFetchResult", accountId, true, b64)
                } else {
                    evalJs("onReservationFetchResult", accountId, false, res.message)
                }
            }
        }

        @JavascriptInterface
        fun cancelReservationNative(accountId: String, deleteUrlPath: String, php: String, uniq: String) {
            ioExecutor.execute {
                val secrets = vault.getCredentials(accountId)
                val effectivePhp = secrets?.phpsessid?.ifBlank { null } ?: php
                val effectiveUniq = secrets?.uniqid?.ifBlank { null } ?: uniq

                val endpoints = endpointRepo.load()
                val res = httpClient.cancelReservation(endpoints, deleteUrlPath, effectivePhp, effectiveUniq)
                evalJs("onCancelResult", accountId, res.success, res.message)
            }
        }

        @JavascriptInterface
        fun sendReservationNative(
            requestId: String,
            accountId: String,
            targetUrl: String,
            name: String,
            date: String,
            time1: String,
            time2: String,
            attempt: Int,
            totalAttempts: Int
        ) {
            sendReservationNative(
                requestId = requestId,
                accountId = accountId,
                targetUrl = targetUrl,
                court = name,
                displayName = name,
                date = date,
                time1 = time1,
                time2 = time2,
                attempt = attempt,
                totalAttempts = totalAttempts
            )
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
            ioExecutor.execute {
                val endpoints = endpointRepo.load()
                val effectiveTargetUrl = runCatching {
                    ServerEndpointConfig.normalizeEndpointUrl(targetUrl, endpoints.saveUrl)
                }.getOrDefault(endpoints.saveUrl)

                val origin = runCatching {
                    val u = Uri.parse(effectiveTargetUrl)
                    "${u.scheme}://${u.host}"
                }.getOrDefault(endpoints.baseUrl)

                val res = httpClient.sendReservationWithAutoRelogin(
                    endpoints = endpoints,
                    vault = vault,
                    accountId = accountId,
                    targetUrl = effectiveTargetUrl,
                    originUrl = origin,
                    courtNumber = court,
                    dateStr = date,
                    time1 = time1,
                    time2 = time2,
                    allowRelogin = true
                )

                val label = displayName.ifBlank { court }
                val prefix = if (res.isSuccess) "[OK]" else "[FAIL]"
                val level = if (res.isSuccess) "success" else "error"
                evalJs(
                    "appendLog",
                    "$prefix ($attempt/$totalAttempts) $label ($court) — ${res.message} [${res.latencyMs}ms]",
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
                    res.isPermanentReject
                )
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
                val secrets = vault.getCredentials(accountId)
                val php = secrets?.phpsessid.orEmpty()
                val uniq = secrets?.uniqid.orEmpty()
                val endpoints = endpointRepo.load()
                val verify = httpClient.verifyBookingOnServer(
                    endpoints = endpoints,
                    phpsessid = php,
                    uniqid = uniq,
                    targetDateStr = dateStr,
                    targetCourt = court,
                    targetTime1 = time1,
                    targetTime2 = time2
                )
                evalJs("onBookingVerifyResult", requestId, verify.toJson().toString())
            }
        }

        @JavascriptInterface
        fun fetchDateSlotAvailabilityNative(requestId: String, dateStr: String) {
            ioExecutor.execute {
                val res = httpClient.fetchDateSlotAvailability(endpointRepo.load(), dateStr)
                evalJs("onDateAvailabilityResult", requestId, res.toJson().toString())
            }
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
                    val runner = ReservationBatchRunner(httpClient, endpointDetector, vault)
                    val updated = runner.preWarmTargets(tasksJson, endpointRepo.load())
                    endpointRepo.save(updated)
                }
            }
        }

        @JavascriptInterface
        fun pingServerNative(rawBaseUrl: String) {
            ioExecutor.execute {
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
            return result.toJson().toString()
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
                    .apply()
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
        fun runMultiAgentBatchNative(
            batchId: String,
            tasksJson: String,
            retryCount: Int,
            configJson: String
        ) {
            val cancelFlag = AtomicBoolean(false)
            activeBatchCancelFlags[batchId] = cancelFlag
            ioExecutor.execute {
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
                    activeBatchCancelFlags.remove(batchId)
                }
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
                return any
            }
            val flag = activeBatchCancelFlags[batchId] ?: return false
            flag.set(true)
            return true
        }

        @JavascriptInterface
        fun scheduleReservationNative(timestampMs: Long, tasksJson: String, retryCount: Int): Boolean =
            scheduleReservationNative(timestampMs, tasksJson, retryCount, true, "")

        @JavascriptInterface
        fun scheduleReservationNative(
            timestampMs: Long,
            tasksJson: String,
            retryCount: Int,
            bgEnabled: Boolean
        ): Boolean = scheduleReservationNative(timestampMs, tasksJson, retryCount, bgEnabled, "")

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
                promptBatteryOptimizationAndExactAlarmIfNeeded()
                true
            } catch (_: Exception) {
                false
            }
        }

        private fun promptBatteryOptimizationAndExactAlarmIfNeeded() {
            runOnUiThread {
                try {
                    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                    if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                        if (!am.canScheduleExactAlarms()) {
                            val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                                data = Uri.parse("package:$packageName")
                            }
                            startActivity(intent)
                        }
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
                JSONObject().apply {
                    put("isScheduled", prefs.getBoolean(StellaReservationService.KEY_IS_SCHEDULED, false))
                    put("bgEnabled", prefs.getBoolean(StellaReservationService.KEY_BG_ENABLED, false))
                    put("targetTimestamp", prefs.getLong(StellaReservationService.KEY_TARGET_TIMESTAMP, 0L))
                    put("tasksJson", safeTasks)
                    put("retryCount", prefs.getInt(StellaReservationService.KEY_RETRY_COUNT, 3))
                    put("agentConfigJson", prefs.getString(StellaReservationService.KEY_AGENT_CONFIG_JSON, ""))
                    put("lastReportJson", prefs.getString(StellaReservationService.KEY_LAST_REPORT_JSON, ""))
                    put("lastExecutionTime", prefs.getString(StellaReservationService.KEY_LAST_EXECUTION_TIME, ""))
                }.toString()
            }.getOrDefault("{}")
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
                    if (!downloadsDir.exists()) downloadsDir.mkdirs()
                    val destFile = FileSafety.resolveWithinDirectory(downloadsDir, safeFileName)
                    destFile.writeBytes(bytes)
                }

                runOnUiThread {
                    showSystemNotification("다운로드 완료", "다운로드 폴더에 $safeFileName 파일이 저장되었습니다.")
                    Toast.makeText(this@MainActivity, "다운로드 폴더에 '$safeFileName' 저장 완료!", Toast.LENGTH_LONG).show()
                    evalJs("appendLog", "[IO] 다운로드 폴더에 $safeFileName 파일이 성공적으로 저장되었습니다.", "success")
                }
                true
            } catch (_: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "파일 저장 실패", Toast.LENGTH_SHORT).show()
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
        fun saveImageToGallery(fileName: String, base64Data: String): Boolean {
            return try {
                val payload = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
                val bytes = android.util.Base64.decode(payload, android.util.Base64.DEFAULT)
                val safeFileName = FileSafety.sanitizeFileName(fileName, ".png", "teco_report")

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, safeFileName)
                        put(MediaStore.MediaColumns.MIME_TYPE, "image/png")
                        put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/TecoReports")
                        put(MediaStore.Images.Media.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("MediaStore Image URI 생성 실패")
                    contentResolver.openOutputStream(uri)?.use {
                        it.write(bytes)
                        it.flush()
                    }
                    values.clear()
                    values.put(MediaStore.Images.Media.IS_PENDING, 0)
                    contentResolver.update(uri, values, null, null)
                } else {
                    @Suppress("DEPRECATION")
                    val picDir = File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                        "TecoReports"
                    )
                    if (!picDir.exists()) picDir.mkdirs()
                    val destFile = FileSafety.resolveWithinDirectory(picDir, safeFileName, ".png")
                    destFile.writeBytes(bytes)
                    android.media.MediaScannerConnection.scanFile(
                        this@MainActivity,
                        arrayOf(destFile.absolutePath),
                        arrayOf("image/png"),
                        null
                    )
                }

                runOnUiThread {
                    evalJs("appendLog", "[IO] 리포트 이미지 갤러리 저장 완료: $safeFileName", "success")
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun shareImageNative(fileName: String, base64Data: String): Boolean {
            return try {
                val payload = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
                val bytes = android.util.Base64.decode(payload, android.util.Base64.DEFAULT)
                val reportsDir = File(cacheDir, "reports")
                if (!reportsDir.exists()) reportsDir.mkdirs()

                val safeFile = FileSafety.resolveWithinDirectory(reportsDir, fileName, ".png", "teco_report")
                safeFile.writeBytes(bytes)

                val contentUri = FileProvider.getUriForFile(
                    this@MainActivity,
                    "${packageName}.fileprovider",
                    safeFile
                )
                runOnUiThread {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "image/png"
                        putExtra(Intent.EXTRA_STREAM, contentUri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(shareIntent, "리포트 이미지 공유"))
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun shareFileNative(fileName: String, content: String) {
            val safeName = FileSafety.sanitizeFileName(fileName, null, "teco_export.txt")
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        action = Intent.ACTION_SEND
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, content)
                        putExtra(Intent.EXTRA_SUBJECT, safeName)
                        putExtra(Intent.EXTRA_TITLE, safeName)
                    }
                    startActivity(Intent.createChooser(intent, "파일 저장 / 공유 ($safeName)"))
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "공유 실패: ${e.message}", Toast.LENGTH_SHORT).show()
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
                    Toast.makeText(this@MainActivity, "페이지 열기 실패: ${e.message}", Toast.LENGTH_SHORT).show()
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
                    .setSmallIcon(R.mipmap.ic_launcher)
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
            runOnUiThread {
                Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
            }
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
        fun exitApp() {
            runOnUiThread {
                StellaReservationService.stopServiceIfIdle(this@MainActivity)
                finish()
            }
        }
    }

    companion object {
        private const val CHANNEL_ID = "stella_alerts"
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
    }
}

private fun AccountSecrets.hasValidCookies(): Boolean =
    phpsessid.isNotBlank()
