package com.aurora.reservation

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Foreground reservation scheduler and batch execution service.
 * Only holds WakeLock during active batch HTTP execution (always released in finally)
 * and stops itself when neither background monitoring nor a scheduled alarm is active.
 */
class StellaReservationService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private val preWarmRunning = AtomicBoolean(false)
    private val httpClient = DbgtaHttpClient()
    private val endpointDetector = ServerEndpointDetector()
    private val serviceExecutor: ExecutorService = ThreadPoolExecutor(
        1,
        2,
        30L,
        TimeUnit.SECONDS,
        LinkedBlockingQueue(8)
    ).apply { allowCoreThreadTimeOut(true) }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundSafe(createServiceNotification())

        val action = intent?.action
        if (action == ACTION_EXECUTE_SCHEDULED_BATCH) {
            executeScheduledBatchInBackground()
            return START_NOT_STICKY
        }
        if (action == ACTION_PREWARM_BATCH) {
            executePreWarmInBackground()
            return START_NOT_STICKY
        }

        val prefs = getPrefs(this)
        val isScheduled = prefs.getBoolean(KEY_IS_SCHEDULED, false)
        val targetTs = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
        val remainMs = targetTs - System.currentTimeMillis()
        if (!isScheduled || (targetTs > 0L && remainMs > FGS_PREARM_WINDOW_MS)) {
            stopForegroundCompat()
            stopSelf()
            return START_NOT_STICKY
        }

        return START_STICKY
    }

    override fun onDestroy() {
        cancelAndReleaseSource("BACKGROUND")
        preWarmRunning.set(false)
        serviceExecutor.shutdownNow()
        releaseWakeLock()
        super.onDestroy()
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onTimeout(startId: Int) {
        AndroidRuntimePolicy.recordPolicyError(
            getPrefs(this),
            "Android 포그라운드 서비스 실행 제한 시간(onTimeout) 도달로 백그라운드 대기가 중지되었습니다."
        )
        cancelAndReleaseSource("BACKGROUND")
        releaseWakeLock()
        stopForegroundCompat()
        stopSelf()
    }

    override fun onTimeout(startId: Int, fgsType: Int) {
        AndroidRuntimePolicy.recordPolicyError(
            getPrefs(this),
            "Android 15 dataSync 포그라운드 서비스 일일 한도(onTimeout, type=$fgsType)로 서비스가 중지되었습니다. 지정 시각에는 알람으로 재기동됩니다."
        )
        cancelAndReleaseSource("BACKGROUND")
        releaseWakeLock()
        stopForegroundCompat()
        stopSelf()
    }

    private fun startForegroundSafe(notification: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun stopForegroundCompat() {
        stopForeground(STOP_FOREGROUND_REMOVE)
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val serviceChannel = NotificationChannel(
            SERVICE_CHANNEL_ID,
            "TECO 백그라운드 예약 엔진",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "예약 알람 대기 및 백그라운드 자동 예약을 실행합니다."
        }
        nm.createNotificationChannel(serviceChannel)

        val alertChannel = NotificationChannel(
            ALERT_CHANNEL_ID,
            "TECO 예약 완료 알림",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "예약 실행 결과 및 완료 푸시 알림"
            enableVibration(true)
            enableLights(true)
            lightColor = Color.parseColor("#FFFFFF")
        }
        nm.createNotificationChannel(alertChannel)
    }

    private fun createServiceNotification(): Notification {
        val prefs = getPrefs(this)
        val isScheduled = prefs.getBoolean(KEY_IS_SCHEDULED, false)
        val targetTime = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)

        val contentText = if (isScheduled && targetTime > System.currentTimeMillis()) {
            val hhmmss = KstClock.formatHms(targetTime)
            "[지정 시각 $hhmmss] 정밀 자동 예약 대기 중"
        } else {
            "백그라운드 세션 감시 및 대기 가동 중"
        }

        val launchIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, SERVICE_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_teco)
            .setContentTitle("TECO 자동 예약 엔진 가동 중")
            .setContentText(contentText)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setColor(Color.parseColor("#171717"))
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .build()
    }

    private fun refreshServiceNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, createServiceNotification())
    }

    private fun acquireWakeLock(timeoutMs: Long = 120_000L) {
        try {
            if (wakeLock?.isHeld == true) return
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Teco::ReservationBatchWakeLock").apply {
                setReferenceCounted(false)
                acquire(timeoutMs)
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.let { wl ->
                if (wl.isHeld) {
                    wl.release()
                }
            }
            wakeLock = null
        } catch (_: Exception) {
        }
    }

    private fun executePreWarmInBackground() {
        if (!preWarmRunning.compareAndSet(false, true)) return

        val submitted = runCatching {
            serviceExecutor.execute {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                val preWarmWakeLock = runCatching {
                    pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Teco::PreWarmWakeLock").apply {
                        setReferenceCounted(false)
                        acquire(35_000L)
                    }
                }.getOrNull()
                try {
                    val prefs = getPrefs(this)
                    if (!prefs.getBoolean(KEY_IS_SCHEDULED, false)) {
                        return@execute
                    }
                    val snapshotRawTarget = prefs.getLong(KEY_RAW_TARGET_TIMESTAMP, 0L)
                    val tasksJson = prefs.getString(KEY_TASKS_JSON, "[]") ?: "[]"
                    val registeredAccountsJson = prefs.getString(KEY_REGISTERED_ACCOUNTS_JSON, "[]") ?: "[]"
                    val endpointRepo = PrefsServerEndpointRepository(prefs)
                    val currentEndpoints = endpointRepo.load()

                    val ping = httpClient.calibrateServerClock(currentEndpoints)
                    if (ping.success && ping.serverDateEpochMs > 0L) {
                        endpointRepo.updateClockSkew(ping.clockSkewMs, ping.clockUncertaintyMs)
                    }

                    val runner = ReservationBatchRunner(
                        httpClient = httpClient,
                        endpointDetector = endpointDetector,
                        vault = CredentialVault.create(this)
                    )
                    val summary = runner.preWarmSessionsAndSync(
                        tasksJson = tasksJson,
                        allAccountsJson = registeredAccountsJson,
                        initialEndpoints = endpointRepo.load(),
                        syncReservations = true
                    )
                    val updatedEndpoints = summary.updatedEndpoints
                    endpointRepo.save(updatedEndpoints)
                    if (updatedEndpoints.lastDetectedTime.isNotBlank()) {
                        endpointRepo.updateLastDetectedTime(
                            updatedEndpoints.lastDetectedTime,
                            updatedEndpoints.lastDetectedEpochMs.takeIf { it > 0L } ?: System.currentTimeMillis()
                        )
                    }
                    val summaryJson = summary.toJson().toString()
                    prefs.edit().putString(KEY_LAST_PREWARM_SYNC_JSON, summaryJson).apply()
                    MainActivity.notifyPreWarmSyncCompleted(summaryJson)

                    // Tighten the scheduled fire alarm timestamp if precision boundary calibration shifted it
                    // only when the armed schedule still matches the snapshot that started this pre-warm.
                    val rawTargetTs = prefs.getLong(KEY_RAW_TARGET_TIMESTAMP, 0L)
                    if (prefs.getBoolean(KEY_IS_SCHEDULED, false) &&
                        snapshotRawTarget > 0L &&
                        rawTargetTs == snapshotRawTarget &&
                        updatedEndpoints.clockSyncEnabled
                    ) {
                        val recalibratedTarget = updatedEndpoints.adjustTargetForClockSkew(rawTargetTs)
                        val prevTarget = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
                        if (recalibratedTarget > System.currentTimeMillis() + 500L &&
                            kotlin.math.abs(recalibratedTarget - prevTarget) >= 100L
                        ) {
                            prefs.edit().putLong(KEY_TARGET_TIMESTAMP, recalibratedTarget).apply()
                            registerAlarm(this, recalibratedTarget)
                            refreshServiceNotification()
                            MainActivity.notifyScheduledTargetRecalibrated(recalibratedTarget)
                        }
                    }
                } catch (_: Exception) {
                } finally {
                    preWarmRunning.set(false)
                    runCatching {
                        if (preWarmWakeLock?.isHeld == true) {
                            preWarmWakeLock.release()
                        }
                    }
                    stopServiceIfIdle(this)
                }
            }
        }
        if (submitted.isFailure) {
            preWarmRunning.set(false)
        }
    }

    private fun executeScheduledBatchInBackground() {
        val bgCancelFlag = AtomicBoolean(false)
        if (!tryAcquireBatchExecution("BACKGROUND", bgCancelFlag)) return

        val submitted = runCatching {
            serviceExecutor.execute {
                acquireWakeLock()
                try {
                    val prefs = getPrefs(this)
                    val targetTs = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
                    if (targetTs > 0L && !claimScheduledExecution(this, targetTs)) {
                        return@execute
                    }
                    if (bgCancelFlag.get()) {
                        return@execute
                    }

                    val tasksJson = prefs.getString(KEY_TASKS_JSON, "[]") ?: "[]"
                    val retryCount = prefs.getInt(KEY_RETRY_COUNT, 3)

                    val endpointRepo = PrefsServerEndpointRepository(prefs)
                    val initialEndpoints = endpointRepo.load()

                    // Eliminate OS Doze alarm wake jitter: when awakened via PREFIRE_WAKE_BUFFER_MS,
                    // warm connection within budget and yield cleanly until targetTs or cancellation.
                    val remainAtWake = targetTs - System.currentTimeMillis()
                    if (remainAtWake in 1L..6_000L && !bgCancelFlag.get()) {
                        if (remainAtWake > 1_100L) {
                            val budgetMs = (remainAtWake - 450L).coerceIn(250L, 1_000L)
                            val warmFuture = serviceExecutor.submit {
                                runCatching { httpClient.warmUpConnection(initialEndpoints, timeoutMs = budgetMs.toInt()) }
                            }
                            runCatching { warmFuture.get(budgetMs, TimeUnit.MILLISECONDS) }
                        }
                        if (!awaitTargetTimestampOrCancel(targetTs, bgCancelFlag)) {
                            return@execute
                        }
                    }
                    if (bgCancelFlag.get()) {
                        return@execute
                    }

                    prefs.edit().putBoolean(KEY_IS_SCHEDULED, false).commit()

                    val vault = CredentialVault.create(this)
                    val agentConfig = AgentSwarmConfig.fromJson(prefs.getString(KEY_AGENT_CONFIG_JSON, ""))
                    val runner = ReservationBatchRunner(
                        httpClient = httpClient,
                        endpointDetector = endpointDetector,
                        vault = vault
                    )
                    val bgRunId = "bg_${targetTs.takeIf { it > 0L } ?: System.currentTimeMillis()}"
                    val journalStore = ExecutionJournal.PrefsJournalStore(prefs)
                    ExecutionJournal.beginRun(journalStore, bgRunId, "BACKGROUND", tasksJson)

                    try {
                        val output = runner.runBatch(
                            tasksJson = tasksJson,
                            retryCount = retryCount,
                            initialEndpoints = initialEndpoints,
                            agentConfig = agentConfig,
                            cancelFlag = bgCancelFlag
                        )
                        endpointRepo.save(output.updatedEndpoints)
                        if (output.updatedEndpoints.lastDetectedTime.isNotBlank()) {
                            endpointRepo.updateLastDetectedTime(
                                output.updatedEndpoints.lastDetectedTime,
                                output.updatedEndpoints.lastDetectedEpochMs.takeIf { it > 0L } ?: System.currentTimeMillis()
                            )
                        }

                        prefs.edit()
                            .putString(KEY_LAST_REPORT_JSON, output.reportJson)
                            .putString(KEY_LAST_EXECUTION_TIME, KstClock.formatTimestamp())
                            .commit()

                        postCompletionNotification(
                            totalTargets = output.totalTargets,
                            successCount = output.successCount,
                            confirmedCount = output.confirmedCount,
                            recoveredCount = output.recoveredCount,
                            unconfirmedCount = output.unconfirmedCount,
                            failCount = output.failCount,
                            retryCount = retryCount,
                            reportJson = output.reportJson
                        )
                        MainActivity.notifyBackgroundExecutionCompleted(output.reportJson)
                    } finally {
                        ExecutionJournal.finishRun(journalStore, bgRunId)
                    }
                } finally {
                    releaseBatchExecution(bgCancelFlag)
                    releaseWakeLock()

                    val prefs = getPrefs(this)
                    val stillActive = prefs.getBoolean(KEY_IS_SCHEDULED, false)
                    if (!stillActive) {
                        stopForegroundCompat()
                        stopSelf()
                    } else {
                        refreshServiceNotification()
                    }
                }
            }
        }
        if (submitted.isFailure) {
            releaseBatchExecution(bgCancelFlag)
        }
    }

    private fun postCompletionNotification(
        totalTargets: Int,
        successCount: Int,
        confirmedCount: Int,
        recoveredCount: Int,
        unconfirmedCount: Int,
        failCount: Int,
        retryCount: Int,
        reportJson: String
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("OPEN_REPORT", true)
            putExtra("REPORT_JSON", reportJson)
        }
        val pi = PendingIntent.getActivity(
            this,
            1005,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val verifiedTotal = confirmedCount + recoveredCount
        val title = when {
            successCount == totalTargets && totalTargets > 0 -> "TECO 예약 완료 (${verifiedTotal}건 실서버 확정)"
            successCount > 0 -> "TECO 예약 부분 성공 (${successCount}/${totalTargets})"
            else -> "TECO 예약 실패 (0/${totalTargets})"
        }
        val verifyDetail = if (verifiedTotal > 0) " · 실서버 확정 ${verifiedTotal}건" else ""
        val unconfDetail = if (unconfirmedCount > 0) " · 목록 미등재 ${unconfirmedCount}건" else ""
        val summary = "총 ${totalTargets}건 중 성공 ${successCount} / 실패 ${failCount}${verifyDetail}${unconfDetail} (${retryCount}회 시도)"
        val notif = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_teco)
            .setContentTitle(title)
            .setContentText(summary)
            .setStyle(
                NotificationCompat.BigTextStyle().bigText(
                    "$summary\n탭하여 실서버 검증 결과가 포함된 상세 리포트를 확인하세요."
                )
            )
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setColor(Color.parseColor(if (successCount > 0) "#171717" else "#A61D2B"))
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()

        runCatching {
            NotificationManagerCompat.from(this).notify(COMPLETION_NOTIFICATION_ID, notif)
        }
    }

    companion object {
        const val PREF_NAME = "stella_scheduler_prefs"
        const val ACTION_EXECUTE_SCHEDULED_BATCH = "com.aurora.reservation.ACTION_EXECUTE_SCHEDULED_BATCH"
        const val ACTION_PREWARM_BATCH = "com.aurora.reservation.ACTION_PREWARM_BATCH"

        const val KEY_IS_SCHEDULED = "key_is_scheduled"
        const val KEY_BG_ENABLED = "key_bg_enabled"
        const val KEY_TARGET_TIMESTAMP = "key_target_timestamp"
        const val KEY_RAW_TARGET_TIMESTAMP = "key_raw_target_timestamp"
        const val KEY_TASKS_JSON = "key_tasks_json"
        const val KEY_REGISTERED_ACCOUNTS_JSON = "key_registered_accounts_json"
        const val KEY_LAST_PREWARM_SYNC_JSON = "key_last_prewarm_sync_json"
        const val KEY_RETRY_COUNT = "key_retry_count"
        const val KEY_AGENT_CONFIG_JSON = "key_agent_config_json"
        const val KEY_LAST_REPORT_JSON = "key_last_report_json"
        const val KEY_LAST_EXECUTION_TIME = "key_last_execution_time"
        const val KEY_CLAIMED_EXECUTION_TS = "key_claimed_execution_ts"

        private val CLAIM_LOCK = Any()
        private val EXECUTION_LOCK = Any()
        private val activeBatchRunning = AtomicBoolean(false)
        private val activeCancelFlagRef = java.util.concurrent.atomic.AtomicReference<AtomicBoolean?>(null)
        private val activeExecutionSourceRef = java.util.concurrent.atomic.AtomicReference("")

        private const val SERVICE_CHANNEL_ID = "stella_background_service"
        private const val ALERT_CHANNEL_ID = "stella_alerts"
        private const val NOTIFICATION_ID = 8888
        private const val COMPLETION_NOTIFICATION_ID = 9999
        private const val ALARM_REQUEST_CODE = 1003
        private const val PREWARM_ALARM_REQUEST_CODE = 1004
        private const val PREWARM_LEAD_MS = 35_000L
        private const val PREFIRE_WAKE_BUFFER_MS = 2_500L
        private const val FGS_PREARM_WINDOW_MS = 10 * 60_000L

        fun isBatchRunning(): Boolean = activeBatchRunning.get()

        fun getActiveExecutionSource(): String = activeExecutionSourceRef.get()

        fun tryAcquireBatchExecution(source: String, cancelFlag: AtomicBoolean): Boolean {
            synchronized(EXECUTION_LOCK) {
                if (!activeBatchRunning.compareAndSet(false, true)) return false
                activeCancelFlagRef.set(cancelFlag)
                activeExecutionSourceRef.set(source)
                return true
            }
        }

        fun releaseBatchExecution(cancelFlag: AtomicBoolean) {
            synchronized(EXECUTION_LOCK) {
                if (activeCancelFlagRef.get() === cancelFlag) {
                    activeCancelFlagRef.set(null)
                    activeExecutionSourceRef.set("")
                }
                activeBatchRunning.set(false)
            }
        }

        fun cancelActiveBatchExecution(): Boolean {
            synchronized(EXECUTION_LOCK) {
                val flag = activeCancelFlagRef.get()
                if (flag != null) {
                    flag.set(true)
                    return true
                }
                return false
            }
        }

        fun cancelAndReleaseSource(source: String) {
            synchronized(EXECUTION_LOCK) {
                if (activeExecutionSourceRef.get() == source) {
                    activeCancelFlagRef.get()?.set(true)
                    activeCancelFlagRef.set(null)
                    activeExecutionSourceRef.set("")
                    activeBatchRunning.set(false)
                }
            }
        }

        internal fun awaitTargetTimestampOrCancel(
            targetTs: Long,
            cancelFlag: AtomicBoolean,
            clock: () -> Long = { System.currentTimeMillis() },
            sleeper: (Long) -> Unit = { ms -> Thread.sleep(ms) }
        ): Boolean {
            val remainAtWake = targetTs - clock()
            if (remainAtWake !in 1L..6_000L) {
                return !cancelFlag.get()
            }
            while (!cancelFlag.get()) {
                val rem = targetTs - clock()
                if (rem <= 0L) break
                when {
                    rem > 15L -> {
                        val step = (rem - 10L).coerceAtMost(100L)
                        runCatching { sleeper(step) }
                    }
                    rem > 3L -> {
                        runCatching { sleeper((rem - 2L).coerceAtMost(2L)) }
                    }
                    else -> {
                        Thread.yield()
                    }
                }
            }
            return !cancelFlag.get()
        }

        fun getPrefs(context: Context): SharedPreferences =
            context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

        fun startServiceIfNeeded(context: Context) {
            val prefs = getPrefs(context)
            val isScheduled = prefs.getBoolean(KEY_IS_SCHEDULED, false)
            if (!isScheduled) return
            val targetTime = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
            val remainMs = targetTime - System.currentTimeMillis()
            // Avoid burning Android 15 6h daily dataSync FGS quota during long (>10m) waits;
            // AlarmManager handles the long wait and launches the service at T-35s and T-2.5s.
            if (!activeBatchRunning.get() && (targetTime <= 0L || remainMs !in 1L..FGS_PREARM_WINDOW_MS)) {
                stopServiceIfIdle(context)
                return
            }

            val intent = Intent(context, StellaReservationService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (e: Exception) {
                AndroidRuntimePolicy.recordPolicyError(
                    prefs,
                    "백그라운드 서비스 시작 제한 (${e.javaClass.simpleName}): AlarmManager 모드로 대기 유지됨"
                )
            }
        }

        fun stopServiceIfIdle(context: Context) {
            val prefs = getPrefs(context)
            val isScheduled = prefs.getBoolean(KEY_IS_SCHEDULED, false)
            val targetTime = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
            val remainMs = targetTime - System.currentTimeMillis()
            val keepRunning = isScheduled && targetTime > 0L && remainMs in 1L..FGS_PREARM_WINDOW_MS
            if (!activeBatchRunning.get() && !keepRunning) {
                runCatching {
                    context.stopService(Intent(context, StellaReservationService::class.java))
                }
            }
        }

        fun scheduleAlarm(
            context: Context,
            targetTimeMs: Long,
            tasksJson: String,
            retryCount: Int,
            bgEnabled: Boolean,
            agentConfigJson: String? = null,
            registeredAccountsJson: String = ""
        ) {
            val vault = CredentialVault.create(context)
            val scrubbedTasks = vault.scrubTasksJson(tasksJson)
            val scrubbedRegAccounts = if (registeredAccountsJson.isNotBlank()) {
                vault.scrubAccountsMetadataJson(registeredAccountsJson)
            } else {
                ""
            }

            val repo = PrefsServerEndpointRepository(getPrefs(context))
            val endpoints = repo.load()
            val rawTargetEstimate = endpoints.estimateRawTargetFromAdjusted(targetTimeMs)

            synchronized(CLAIM_LOCK) {
                cancelPendingAlarmOnly(context)

                val editor = getPrefs(context).edit()
                    .putBoolean(KEY_IS_SCHEDULED, true)
                    .putLong(KEY_TARGET_TIMESTAMP, targetTimeMs)
                    .putLong(KEY_RAW_TARGET_TIMESTAMP, rawTargetEstimate)
                    .putLong(KEY_CLAIMED_EXECUTION_TS, 0L)
                    .putString(KEY_TASKS_JSON, scrubbedTasks)
                    .putInt(KEY_RETRY_COUNT, retryCount.coerceIn(1, 20))
                    .putBoolean(KEY_BG_ENABLED, bgEnabled)
                if (scrubbedRegAccounts.isNotBlank()) {
                    editor.putString(KEY_REGISTERED_ACCOUNTS_JSON, scrubbedRegAccounts)
                }
                if (!agentConfigJson.isNullOrBlank()) {
                    editor.putString(KEY_AGENT_CONFIG_JSON, AgentSwarmConfig.fromJson(agentConfigJson).toJson().toString())
                }
                editor.commit()

                registerAlarm(context, targetTimeMs)
                registerPreWarmAlarmIfAppropriate(context, targetTimeMs, allowImmediate = true)
            }
            startServiceIfNeeded(context)
        }

        /**
         * Pure decision logic for [claimScheduledExecution], kept internal for deterministic unit tests.
         */
        internal fun evaluateScheduledClaim(
            isScheduled: Boolean,
            claimedTs: Long,
            scheduledTarget: Long,
            requestTarget: Long
        ): Pair<Boolean, Long> {
            if (requestTarget > 0L && claimedTs == requestTarget) {
                return false to claimedTs
            }
            // Guard against double execution when pre-warm shifts KEY_TARGET_TIMESTAMP slightly across clock skew
            if (!isScheduled && claimedTs > 0L &&
                (requestTarget <= 0L || kotlin.math.abs(requestTarget - claimedTs) <= 30_000L)
            ) {
                return false to claimedTs
            }
            val lockTs = maxOf(requestTarget, scheduledTarget).takeIf { it > 0L } ?: requestTarget
            return true to lockTs
        }

        /**
         * Atomically claims a scheduled execution slot for targetTimestamp so foreground JS countdown
         * and Android AlarmManager background execution never double-fire the same scheduled round.
         */
        fun claimScheduledExecution(context: Context, targetTimestamp: Long): Boolean {
            synchronized(CLAIM_LOCK) {
                val prefs = getPrefs(context)
                val isScheduled = prefs.getBoolean(KEY_IS_SCHEDULED, false)
                val claimed = prefs.getLong(KEY_CLAIMED_EXECUTION_TS, 0L)
                val scheduledTarget = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
                val (allowed, lockTs) = evaluateScheduledClaim(
                    isScheduled = isScheduled,
                    claimedTs = claimed,
                    scheduledTarget = scheduledTarget,
                    requestTarget = targetTimestamp
                )
                if (!allowed) {
                    return false
                }
                prefs.edit()
                    .putLong(KEY_CLAIMED_EXECUTION_TS, lockTs)
                    .putBoolean(KEY_IS_SCHEDULED, false)
                    .commit()
                cancelPendingAlarmOnly(context)
                return true
            }
        }

        private fun cancelPendingAlarmOnly(context: Context) {
            runCatching {
                val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
                am.cancel(createAlarmPendingIntent(context))
                am.cancel(createPreWarmPendingIntent(context))
            }
        }

        fun cancelAlarm(context: Context) {
            cancelPendingAlarmOnly(context)
            if (activeExecutionSourceRef.get() == "BACKGROUND") {
                cancelActiveBatchExecution()
            }

            synchronized(CLAIM_LOCK) {
                val prefs = getPrefs(context)
                prefs.edit()
                    .putBoolean(KEY_IS_SCHEDULED, false)
                    .putLong(KEY_TARGET_TIMESTAMP, 0L)
                    .putLong(KEY_CLAIMED_EXECUTION_TS, 0L)
                    .commit()
            }

            stopServiceIfIdle(context)
        }

        fun restoreScheduleOnBoot(context: Context, fromBootBroadcast: Boolean = false) {
            val prefs = getPrefs(context)
            if (!isBatchRunning()) {
                val recovered = ExecutionJournal.consumeInterruptedRecoveryReport(
                    ExecutionJournal.PrefsJournalStore(prefs)
                )
                if (!recovered.isNullOrBlank()) {
                    prefs.edit()
                        .putString(KEY_LAST_REPORT_JSON, recovered)
                        .putString(KEY_LAST_EXECUTION_TIME, KstClock.formatTimestamp())
                        .commit()
                }
            }
            val isScheduled = prefs.getBoolean(KEY_IS_SCHEDULED, false)
            val targetTime = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
            if (isScheduled) {
                val nowMs = System.currentTimeMillis()
                if (targetTime > nowMs) {
                    registerAlarm(context, targetTime)
                    registerPreWarmAlarmIfAppropriate(
                        context,
                        targetTime,
                        allowImmediate = !(fromBootBroadcast && Build.VERSION.SDK_INT >= 35)
                    )
                } else if (targetTime > 0L && (nowMs - targetTime) <= 15_000L &&
                    prefs.getLong(KEY_CLAIMED_EXECUTION_TS, 0L) != targetTime
                ) {
                    // Android 15 (API 35) prohibits BOOT_COMPLETED receivers from starting dataSync FGS;
                    // use immediate AlarmManager fallback when starting FGS from boot is restricted.
                    val launched = if (!(fromBootBroadcast && Build.VERSION.SDK_INT >= 35)) {
                        runCatching {
                            val fireIntent = Intent(context, StellaReservationService::class.java).apply {
                                action = ACTION_EXECUTE_SCHEDULED_BATCH
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                context.startForegroundService(fireIntent)
                            } else {
                                context.startService(fireIntent)
                            }
                            true
                        }.getOrDefault(false)
                    } else {
                        false
                    }
                    if (!launched) {
                        registerAlarm(context, nowMs + 200L)
                    }
                    return
                } else {
                    val missedReason = if (fromBootBroadcast) {
                        "기기 재부팅 또는 업데이트 중 예약 시각이 경과했습니다."
                    } else {
                        "앱 종료 또는 재부팅 중 예약 시각이 경과했습니다."
                    }
                    val escapedMissed = org.json.JSONObject.quote(missedReason)
                    val missedMsg = """{"totalTargets":0,"successCount":0,"failCount":1,"confirmedCount":0,"recoveredCount":0,"unconfirmedCount":0,"targetTimestamp":$targetTime,"missedByRebootOrUpdate":true,"items":[],"error":$escapedMissed}"""
                    prefs.edit()
                        .putBoolean(KEY_IS_SCHEDULED, false)
                        .putString(KEY_LAST_REPORT_JSON, missedMsg)
                        .apply()
                }
            }
            if (!(fromBootBroadcast && Build.VERSION.SDK_INT >= 35)) {
                startServiceIfNeeded(context)
            }
        }

        fun recordPolicyBlockedSchedule(context: Context, reason: String) {
            val prefs = getPrefs(context)
            val targetTime = prefs.getLong(KEY_TARGET_TIMESTAMP, 0L)
            val escapedReason = org.json.JSONObject.quote(reason)
            val reportMsg = """{"totalTargets":0,"successCount":0,"failCount":1,"confirmedCount":0,"recoveredCount":0,"unconfirmedCount":0,"targetTimestamp":$targetTime,"missedByPolicyRestriction":true,"items":[],"error":$escapedReason}"""
            prefs.edit()
                .putBoolean(KEY_IS_SCHEDULED, false)
                .putString(KEY_LAST_REPORT_JSON, reportMsg)
                .apply()
        }

        private fun createAlarmPendingIntent(context: Context): PendingIntent {
            val intent = Intent(context, StellaAlarmReceiver::class.java).apply {
                action = StellaAlarmReceiver.ACTION_EXECUTE_ALARM
            }
            return PendingIntent.getBroadcast(
                context,
                ALARM_REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun createPreWarmPendingIntent(context: Context): PendingIntent {
            val intent = Intent(context, StellaAlarmReceiver::class.java).apply {
                action = StellaAlarmReceiver.ACTION_PREWARM_ALARM
            }
            return PendingIntent.getBroadcast(
                context,
                PREWARM_ALARM_REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun registerPreWarmAlarmIfAppropriate(
            context: Context,
            targetTimeMs: Long,
            allowImmediate: Boolean = false
        ) {
            val nowMs = System.currentTimeMillis()
            val triggerAt = targetTimeMs - PREWARM_LEAD_MS
            if (triggerAt <= nowMs + 5_000L) {
                if (allowImmediate && (targetTimeMs - nowMs) >= 12_000L) {
                    val warmIntent = Intent(context, StellaReservationService::class.java).apply {
                        action = ACTION_PREWARM_BATCH
                    }
                    runCatching {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            context.startForegroundService(warmIntent)
                        } else {
                            context.startService(warmIntent)
                        }
                    }
                }
                return
            }

            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = createPreWarmPendingIntent(context)
            val canExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.canScheduleExactAlarms()
            } else {
                true
            }
            try {
                if (canExact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
                }
            } catch (_: Exception) {
            }
        }

        private fun registerAlarm(context: Context, targetTimeMs: Long) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = createAlarmPendingIntent(context)
            val nowMs = System.currentTimeMillis()
            val wakeTriggerMs = if (targetTimeMs - nowMs > 5_000L) {
                (targetTimeMs - PREFIRE_WAKE_BUFFER_MS).coerceAtLeast(nowMs + 100L)
            } else {
                targetTimeMs
            }

            val canExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.canScheduleExactAlarms()
            } else {
                true
            }
            val prefs = getPrefs(context)

            if (canExact) {
                try {
                    val showIntent = PendingIntent.getActivity(
                        context,
                        0,
                        Intent(context, MainActivity::class.java),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    am.setAlarmClock(AlarmManager.AlarmClockInfo(wakeTriggerMs, showIntent), pi)
                    AndroidRuntimePolicy.recordAlarmMode(prefs, "ALARM_CLOCK")
                    return
                } catch (se: SecurityException) {
                    AndroidRuntimePolicy.recordAlarmMode(
                        prefs,
                        "SECURITY_FALLBACK",
                        "정밀 알람 등록 거부(${se.message ?: "SecurityException"})"
                    )
                }
            }

            try {
                if (canExact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, wakeTriggerMs, pi)
                    AndroidRuntimePolicy.recordAlarmMode(prefs, "EXACT_ALLOW_IDLE")
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, wakeTriggerMs, pi)
                    AndroidRuntimePolicy.recordAlarmMode(
                        prefs,
                        "INEXACT_FALLBACK",
                        "정확한 알람 권한이 없어 비정밀 Doze 폴백으로 예약됨"
                    )
                }
            } catch (e: Exception) {
                AndroidRuntimePolicy.recordAlarmMode(
                    prefs,
                    "FAILED",
                    "알람 등록 실패 (${e.javaClass.simpleName}: ${e.message ?: "오류"})"
                )
            }
        }
    }
}
