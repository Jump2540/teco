package com.aurora.reservation

import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

internal val DEFAULT_BATCH_SLEEPER: (Long) -> Unit = { ms -> Thread.sleep(ms) }

/**
 * Orchestrates multiple parallel reservation workers per execution wave:
 * - Scout Agent: scrapes live open slots (/m/sub01_07_01.html) in parallel so fallback is instant.
 * - Striker Agents (#1..#N): staggered concurrent POST workers sharing an atomic winner claim gate.
 * - Verifier Agent: validates final booking persistence against /m/sub01_07_02.html.
 */
data class AgentSwarmConfig(
    val agentCount: Int = 1,
    val staggerMs: Long = 40L,
    val enableScout: Boolean = false,
    val maxPoolSize: Int = 12
) {
    fun normalized(): AgentSwarmConfig = copy(
        agentCount = agentCount.coerceIn(1, 4),
        staggerMs = staggerMs.coerceIn(0L, 250L),
        maxPoolSize = maxPoolSize.coerceIn(2, 24)
    )

    fun toJson(): JSONObject = JSONObject().apply {
        val norm = normalized()
        put("agentCount", norm.agentCount)
        put("staggerMs", norm.staggerMs)
        put("enableScout", norm.enableScout)
        put("maxPoolSize", norm.maxPoolSize)
    }

    companion object {
        fun fromJson(raw: String?): AgentSwarmConfig {
            if (raw.isNullOrBlank()) return AgentSwarmConfig()
            val obj = runCatching { JSONObject(raw) }.getOrNull() ?: return AgentSwarmConfig()
            return AgentSwarmConfig(
                agentCount = obj.optInt("agentCount", 1),
                staggerMs = obj.optLong("staggerMs", 40L),
                enableScout = obj.optBoolean("enableScout", obj.optInt("agentCount", 1) > 1),
                maxPoolSize = obj.optInt("maxPoolSize", 12)
            ).normalized()
        }
    }
}

data class AgentWorkerSnapshot(
    val agentId: String,
    val role: String,
    val accountName: String,
    val court: String,
    val timeSlot: String,
    val status: String,
    val message: String,
    val latencyMs: Long = 0L,
    val staggerMs: Long = 0L,
    val attempts: Int = 0
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("agentId", agentId)
        put("role", role)
        put("accountName", accountName)
        put("court", court)
        put("timeSlot", timeSlot)
        put("status", status)
        put("message", message)
        put("latencyMs", latencyMs)
        put("staggerMs", staggerMs)
        put("attempts", attempts)
    }
}

data class AgentSwarmSnapshot(
    val phase: String,
    val activeWorkers: Int,
    val completedTasks: Int,
    val totalTasks: Int,
    val agentCount: Int,
    val workers: List<AgentWorkerSnapshot>
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("phase", phase)
        put("activeWorkers", activeWorkers)
        put("completedTasks", completedTasks)
        put("totalTasks", totalTasks)
        put("agentCount", agentCount)
        put("workers", JSONArray().apply { workers.forEach { put(it.toJson()) } })
    }
}

internal class ParallelAgentCoordinator(
    private val httpClient: DbgtaHttpClient,
    private val endpointDetector: ServerEndpointDetector,
    private val vault: CredentialVault,
    private val sleeper: (Long) -> Unit = DEFAULT_BATCH_SLEEPER,
    private val clock: () -> Long = { System.currentTimeMillis() }
) {

    class TaskRuntimeState(
        val index: Int,
        val accountId: String,
        val name: String,
        val userId: String,
        val dateStr: String,
        val folder: String,
        val requestedCourt: String,
        val requestedTime1: String,
        val requestedTime2: String,
        val fallbackPolicy: String,
        val customFallbacks: List<ReservationBatchRunner.FallbackCandidate> = emptyList(),
        val fallbackUserId: String,
        val fallbackPhp: String,
        val fallbackUniq: String,
        var activeCourt: String,
        var activeTime1: String,
        var activeTime2: String,
        var fallbackUsed: Boolean = false,
        var fallbackNote: String = "",
        var winningAgent: String = "",
        @Volatile var nextRoundFallback: ReservationBatchRunner.FallbackCandidate? = null,
        val attemptsUsed: AtomicInteger = AtomicInteger(0),
        @Volatile var completed: Boolean = false,
        @Volatile var ambiguousRecovered: Boolean = false,
        @Volatile var permanentStop: Boolean = false,
        @Volatile var uncertainHold: Boolean = false,
        @Volatile var uncertainHalted: Boolean = false,
        @Volatile var uncertainHaltedReason: String = "",
        @Volatile var ambiguousVerifiedResult: BookingVerificationResult? = null,
        @Volatile var lastResult: ReservationSendResult? = null,
        @Volatile var lastExecutedAt: String = "",
        val id: String = "",
        val blocked: Boolean = false,
        val blockedReason: String = "",
        val needsRecovery: Boolean = false,
        val recoveryReason: String = "",
        val triedSlots: MutableSet<String> = ConcurrentHashMap.newKeySet(),
        val verifyLock: Any = Any()
    )

    fun execute(
        tasksJson: String,
        retryCount: Int,
        initialEndpoints: ServerEndpointConfig,
        rawConfig: AgentSwarmConfig,
        cancelFlag: AtomicBoolean = AtomicBoolean(false),
        onProgress: (AgentSwarmSnapshot) -> Unit = {}
    ): ReservationBatchRunner.BatchRunOutput {
        val config = rawConfig.normalized()
        val tasksArray = runCatching { JSONArray(tasksJson) }.getOrNull() ?: JSONArray()
        val safeRetry = retryCount.coerceIn(1, 20)
        val nowMs = clock()
        val nowFormatted = KstClock.formatTimestamp(nowMs)

        val states = mutableListOf<TaskRuntimeState>()
        val seenAccountDates = mutableSetOf<String>()
        val activeTasksForPrep = JSONArray()
        for (i in 0 until tasksArray.length()) {
            val t = tasksArray.optJSONObject(i) ?: continue
            val courtRaw = t.optString("court", "2코트").ifBlank { "2코트" }
            val time1Raw = t.optString("time1", "")
            val time2Raw = t.optString("time2", "선택안함").ifBlank { "선택안함" }
            val dateRaw = t.optString("date", "")
            val accId = resolveAccountId(t, i)
            val canonicalAccId = CredentialVault.normalizeAccountId(accId)
            val displayName = t.optString("name", "")
            val ruleCheck = BookingRuleGuard.validateTaskForExecution(dateRaw, courtRaw, time1Raw, time2Raw, nowMs)
            val court = if (ruleCheck.normalizedCourt.isNotBlank()) ruleCheck.normalizedCourt else courtRaw
            val time1 = if (ruleCheck.normalizedTime1.isNotBlank()) ruleCheck.normalizedTime1 else time1Raw
            val time2 = if (ruleCheck.normalizedTime2.isNotBlank()) ruleCheck.normalizedTime2 else time2Raw
            val normDate = if (ruleCheck.normalizedDate.isNotBlank()) ruleCheck.normalizedDate else dateRaw

            val vaultStatus = if (canonicalAccId.isNotBlank()) runCatching { vault.getStatus(canonicalAccId) }.getOrNull() else null
            var taskNeedsRecovery = false
            var taskRecoveryReason = ""
            var taskBlocked = false
            var taskBlockedReason = ""
            if (vaultStatus != null && vaultStatus.decryptError) {
                taskNeedsRecovery = true
                taskRecoveryReason = vaultStatus.decryptErrorDetail.ifBlank { "Keystore 세션 복호화 실패 — 복구/재로그인 필요" }
            } else if (!ruleCheck.valid) {
                taskBlocked = true
                taskBlockedReason = ruleCheck.blockReason
            } else if (canonicalAccId.isNotBlank() && !seenAccountDates.add("$canonicalAccId|$normDate")) {
                taskBlocked = true
                val label = displayName.ifBlank { accId }
                taskBlockedReason = "동일 계정($label) · 동일 날짜($normDate) 배치 내 중복 실행 차단"
            }
            if (!taskNeedsRecovery && !taskBlocked) {
                activeTasksForPrep.put(t)
            }

            val customFallbacks = buildList {
                val fbArr = t.optJSONArray("fallbacks")
                if (fbArr != null) {
                    for (k in 0 until minOf(fbArr.length(), 3)) {
                        val fbObj = fbArr.optJSONObject(k) ?: continue
                        val fc = fbObj.optString("court", "").ifBlank { court }
                        val ft1 = fbObj.optString("time1", "")
                        val ft2 = fbObj.optString("time2", "선택안함").ifBlank { "선택안함" }
                        if (ft1.isNotBlank() && ft1 != "선택안함") {
                            add(
                                ReservationBatchRunner.FallbackCandidate(
                                    court = fc,
                                    time1 = ft1,
                                    time2 = ft2,
                                    reason = "${k + 2}순위 지정 대체($fc $ft1)"
                                )
                            )
                        }
                    }
                }
            }
            states.add(
                TaskRuntimeState(
                    index = i,
                    accountId = accId,
                    name = displayName,
                    userId = t.optString("userId", ""),
                    dateStr = normDate,
                    folder = t.optString("folder", "기본 그룹"),
                    requestedCourt = court,
                    requestedTime1 = time1,
                    requestedTime2 = time2,
                    fallbackPolicy = t.optString("fallbackPolicy", ReservationBatchRunner.FALLBACK_SAME_TIME_OTHER_COURT)
                        .ifBlank { ReservationBatchRunner.FALLBACK_SAME_TIME_OTHER_COURT },
                    customFallbacks = customFallbacks,
                    fallbackUserId = t.optString("userId", ""),
                    fallbackPhp = t.optString("phpsessid", ""),
                    fallbackUniq = t.optString("uniqid", "").ifBlank { t.optString("uniq_id", "") },
                    activeCourt = court,
                    activeTime1 = time1,
                    activeTime2 = time2,
                    permanentStop = (taskBlocked || taskNeedsRecovery),
                    lastExecutedAt = nowFormatted,
                    id = t.optString("id", ""),
                    blocked = taskBlocked,
                    blockedReason = taskBlockedReason,
                    needsRecovery = taskNeedsRecovery,
                    recoveryReason = taskRecoveryReason
                )
            )
        }

        var activeEndpoints = initialEndpoints
        val uniqueAccounts = collectUniqueTasksByAccount(activeTasksForPrep)
        val staleTasks = uniqueAccounts.filter { (accId, _) ->
            val secrets = vault.getCredentials(accId)
            secrets != null &&
                secrets.userPw.isNotBlank() &&
                (secrets.phpsessid.isBlank() ||
                    secrets.updatedAt <= 0L ||
                    (clock() - secrets.updatedAt) >= ReservationBatchRunner.PROACTIVE_SESSION_REFRESH_AGE_MS)
        }
        if (!cancelFlag.get() && staleTasks.isNotEmpty()) {
            refreshAccountsConcurrently(staleTasks, activeEndpoints)
        }

        var detectedDuringBatch = false
        if (!cancelFlag.get() && activeTasksForPrep.length() > 0 && activeEndpoints.autoDetect && !activeEndpoints.isDetectionFresh(clock())) {
            val cookieForDetect = firstAvailableCookieHeader(activeTasksForPrep)
            val detected = endpointDetector.detect(activeEndpoints.baseUrl, cookieForDetect)
            if (detected.success && detected.saveUrl.isNotBlank()) {
                activeEndpoints = activeEndpoints.copy(
                    saveUrl = detected.saveUrl,
                    scheduleUrl = detected.scheduleUrl,
                    lastDetectedTime = detected.detectedAt,
                    lastDetectedEpochMs = clock()
                )
                detectedDuringBatch = true
            }
        }

        val workerStates = ConcurrentHashMap<String, AgentWorkerSnapshot>()
        if (config.enableScout) {
            workerStates["scout_0"] = AgentWorkerSnapshot(
                agentId = "scout_0",
                role = "정찰 에이전트",
                accountName = "전체 날짜",
                court = "1~4코트",
                timeSlot = "07~18",
                status = "WAITING",
                message = "대기 중"
            )
        }
        for (st in states) {
            val slotSummary = if (st.requestedTime2 != "선택안함") "${st.requestedTime1}, ${st.requestedTime2}" else st.requestedTime1
            for (w in 0 until config.agentCount) {
                val wid = "striker_t${st.index}_w$w"
                workerStates[wid] = AgentWorkerSnapshot(
                    agentId = wid,
                    role = "돌격 #${w + 1}",
                    accountName = st.name.ifBlank { st.userId.ifBlank { "작업 ${st.index + 1}" } },
                    court = st.requestedCourt,
                    timeSlot = slotSummary,
                    status = if (st.needsRecovery || st.blocked) "REJECTED" else "WAITING",
                    message = when {
                        st.needsRecovery -> st.recoveryReason
                        st.blocked -> st.blockedReason
                        w == 0 -> "즉시 발송 대기"
                        else -> "+${w * config.staggerMs}ms 분산 대기"
                    },
                    staggerMs = w * config.staggerMs
                )
            }
        }
        workerStates["verifier_0"] = AgentWorkerSnapshot(
            agentId = "verifier_0",
            role = "실서버 검증기",
            accountName = "${states.size}개 작업",
            court = "sub01_07_02",
            timeSlot = "-",
            status = "WAITING",
            message = "발송 후 검증 대기"
        )

        fun emit(phase: String) {
            val snapshotList = workerStates.values.sortedWith(
                compareBy<AgentWorkerSnapshot>(
                    { when {
                        it.agentId.startsWith("scout") -> 0
                        it.agentId.startsWith("striker") -> 1
                        else -> 2
                    } },
                    { it.agentId }
                )
            )
            onProgress(
                AgentSwarmSnapshot(
                    phase = phase,
                    activeWorkers = snapshotList.count { it.status == "RUNNING" },
                    completedTasks = states.count { it.completed },
                    totalTasks = states.size,
                    agentCount = config.agentCount,
                    workers = snapshotList
                )
            )
        }

        emit("PREPARING")

        val reloginAttempts = ConcurrentHashMap<String, java.util.concurrent.atomic.AtomicInteger>()
        val reloginLocks = ConcurrentHashMap<String, Any>()

        for (attempt in 1..safeRetry) {
            if (cancelFlag.get()) break
            val pendingStates = states.filter { !it.completed && !it.permanentStop }
            if (pendingStates.isEmpty()) break

            val roundEndpoints = activeEndpoints
            val roundOriginUrl = extractOrigin(roundEndpoints.saveUrl, roundEndpoints.baseUrl)
            val dateAvailabilityCache = ConcurrentHashMap<String, AvailableSlotsResult>()
            val roundReloginUsed = ConcurrentHashMap.newKeySet<String>()

            executeRoundParallel(
                pendingStates = pendingStates,
                endpoints = roundEndpoints,
                originUrl = roundOriginUrl,
                config = config,
                attempt = attempt,
                cancelFlag = cancelFlag,
                reloginAttempts = reloginAttempts,
                roundReloginUsed = roundReloginUsed,
                reloginLocks = reloginLocks,
                dateAvailabilityCache = dateAvailabilityCache,
                workerStates = workerStates,
                emitProgress = { emit("EXECUTING") }
            )

            if (cancelFlag.get()) break

            val sawNotFound = pendingStates.any { it.lastResult?.statusCode == 404 }
            pendingStates.forEach { st ->
                synchronized(st) {
                    val upcoming = st.nextRoundFallback
                    st.nextRoundFallback = null
                    if (!st.completed && !st.permanentStop && upcoming != null) {
                        st.activeCourt = upcoming.court
                        st.activeTime1 = upcoming.time1
                        st.activeTime2 = upcoming.time2
                    }
                }
            }
            if (sawNotFound && activeEndpoints.autoDetect && !detectedDuringBatch && attempt < safeRetry) {
                detectedDuringBatch = true
                val detected = endpointDetector.detect(activeEndpoints.baseUrl)
                if (detected.success && detected.saveUrl.isNotBlank()) {
                    activeEndpoints = activeEndpoints.copy(
                        saveUrl = detected.saveUrl,
                        scheduleUrl = detected.scheduleUrl,
                        lastDetectedTime = detected.detectedAt,
                        lastDetectedEpochMs = clock()
                    )
                }
            }

            val remaining = states.filter { !it.completed && !it.permanentStop }
            if (remaining.isEmpty()) break

            if (attempt < safeRetry && !cancelFlag.get()) {
                val maxRetryAfterMs = remaining.maxOfOrNull { it.lastResult?.retryAfterMs ?: 0L } ?: 0L
                val hasRateLimit = remaining.any { it.lastResult?.isRateLimited == true || it.lastResult?.statusCode == 503 }
                val hasFastRetryTrigger = !hasRateLimit && remaining.any { st ->
                    val r = st.lastResult
                    r != null && !r.isAmbiguousOutcome && (r.isEarlyWindow || r.statusCode == -1)
                }
                val delayMs = when {
                    maxRetryAfterMs > 0L -> maxRetryAfterMs.coerceIn(500L, 10_000L)
                    hasRateLimit -> 1_500L
                    hasFastRetryTrigger -> ReservationBatchRunner.EARLY_BURST_RETRY_MS
                    else -> ReservationBatchRunner.STANDARD_RETRY_MS
                }
                sleepInterruptibly(delayMs, cancelFlag)
            }
        }

        emit("VERIFYING")
        workerStates["verifier_0"] = workerStates["verifier_0"]!!.copy(
            status = "RUNNING",
            message = "/m/sub01_07_02.html 실서버 내역 조회 중"
        )
        emit("VERIFYING")

        val verificationResults = verifyStatesAgainstServer(states, activeEndpoints)

        val itemsArray = JSONArray()
        var successCount = 0
        var failCount = 0
        var confirmedCount = 0
        var recoveredCount = 0
        var unconfirmedCount = 0

        for (st in states) {
            val lastRes = st.lastResult
            val verify = verificationResults[st.index] ?: st.ambiguousVerifiedResult
            var finalStatus = if (st.completed) "COMPLETED" else "FAILED"
            var serverVerified = if (st.completed && !st.ambiguousRecovered) "POST_ONLY" else "FAILED"
            var executionState = if (st.completed) "UNVERIFIED" else "FAILED"
            var matchedSummary = ""
            var responseMsg = when {
                st.needsRecovery -> st.recoveryReason
                st.blocked -> st.blockedReason
                st.uncertainHalted && st.uncertainHaltedReason.isNotBlank() -> st.uncertainHaltedReason
                cancelFlag.get() && !st.completed && lastRes == null -> "사용자에 의해 에이전트 중지됨"
                else -> lastRes?.message ?: "대기 중"
            }

            if (st.needsRecovery) {
                finalStatus = "RECOVERY_NEEDED"
                serverVerified = "RECOVERY_NEEDED"
                executionState = "RECOVERY_NEEDED"
            } else if (st.blocked) {
                finalStatus = "BLOCKED"
                serverVerified = "BLOCKED"
                executionState = "BLOCKED"
            } else if (verify != null) {
                when (verify.status) {
                    "CONFIRMED" -> {
                        serverVerified = if (st.completed && !st.ambiguousRecovered) "CONFIRMED" else "RECOVERED"
                        executionState = "SUCCEEDED"
                        matchedSummary = verify.matchedSummary
                        if (!st.completed || st.ambiguousRecovered) {
                            recoveredCount++
                            responseMsg = if (verify.partialMatch) {
                                "⚠ 일부 타임 확정 (${verify.matchedSlotsCount}/${verify.requestedSlotsCount} · ${verify.matchedSummary})"
                            } else {
                                "✓ 실서버 조회로 예약 확정 확인 (${verify.matchedSummary})"
                            }
                        } else {
                            confirmedCount++
                            val baseMsg = lastRes?.message ?: "예약 완료"
                            responseMsg = if (verify.partialMatch) {
                                "⚠ $baseMsg — 일부 타임만 확정 (${verify.matchedSlotsCount}/${verify.requestedSlotsCount})"
                            } else {
                                "✓ $baseMsg · 실서버 확정(${verify.fetchLatencyMs}ms)"
                            }
                        }
                        finalStatus = "COMPLETED"
                    }
                    "UNCONFIRMED" -> {
                        if (st.completed) {
                            finalStatus = "FAILED"
                            serverVerified = "UNCONFIRMED"
                            executionState = "FAILED"
                            unconfirmedCount++
                            responseMsg = "⚠ ${lastRes?.message ?: "200 응답"} — 실서버 예약목록 미등재 (${verify.message})"
                        } else if (cancelFlag.get()) {
                            finalStatus = "CANCELLED"
                            serverVerified = "CANCELLED"
                            executionState = "CANCELLED"
                            responseMsg = "사용자 취소 (실서버 미등재 확인)"
                        } else {
                            serverVerified = "FAILED"
                            executionState = "FAILED"
                        }
                    }
                    else -> {
                        if (st.uncertainHalted || (!st.completed && lastRes?.isAmbiguousOutcome == true)) {
                            serverVerified = "UNVERIFIED"
                            executionState = "UNVERIFIED"
                            if (st.uncertainHaltedReason.isNotBlank()) {
                                responseMsg = st.uncertainHaltedReason
                            }
                        } else if (cancelFlag.get() && !st.completed) {
                            finalStatus = "CANCELLED"
                            serverVerified = "CANCELLED"
                            executionState = "CANCELLED"
                            responseMsg = if (lastRes != null) "사용자 취소 (${lastRes.message})" else "사용자에 의해 에이전트 중지됨"
                        } else if (st.completed) {
                            serverVerified = "POST_ONLY"
                            executionState = "UNVERIFIED"
                        } else {
                            executionState = "FAILED"
                        }
                    }
                }
            } else if (st.uncertainHalted) {
                serverVerified = "UNVERIFIED"
                executionState = "UNVERIFIED"
                if (st.uncertainHaltedReason.isNotBlank()) {
                    responseMsg = st.uncertainHaltedReason
                }
            } else if (cancelFlag.get() && !st.completed) {
                finalStatus = "CANCELLED"
                serverVerified = "CANCELLED"
                executionState = "CANCELLED"
                responseMsg = if (lastRes != null) "사용자 취소 (${lastRes.message})" else "사용자에 의해 에이전트 중지됨"
            }

            if (finalStatus == "COMPLETED") successCount++ else failCount++

            val rec = JSONObject().apply {
                if (st.id.isNotBlank()) put("id", st.id)
                put("accountId", st.accountId)
                put("name", st.name)
                put("userId", st.userId)
                put("court", st.activeCourt)
                put("requestedCourt", st.requestedCourt)
                put("date", st.dateStr)
                put("time1", st.activeTime1)
                put("time2", st.activeTime2)
                put("requestedTime1", st.requestedTime1)
                put("requestedTime2", st.requestedTime2)
                put("fallbackUsed", st.fallbackUsed)
                put("fallbackNote", st.fallbackNote)
                put("winningAgent", st.winningAgent)
                put("folder", st.folder)
                put("status", finalStatus)
                put("serverVerified", serverVerified)
                put("executionState", executionState)
                put("matchedBooking", matchedSummary)
                put("partialMatch", verify?.partialMatch ?: false)
                put("responseCode", lastRes?.statusCode ?: -1)
                put("latencyMs", lastRes?.latencyMs ?: 0L)
                put("attemptsUsed", st.attemptsUsed.get())
                put("responseMsg", responseMsg)
                put("lastRun", st.lastExecutedAt)
            }
            itemsArray.put(rec)
        }

        val verMsg = "확정 ${confirmedCount + recoveredCount}건 · 미등재 ${unconfirmedCount}건"
        workerStates["verifier_0"] = workerStates["verifier_0"]!!.copy(
            status = if (failCount == 0 && states.isNotEmpty()) "WON" else "DONE",
            message = verMsg
        )
        emit(if (cancelFlag.get()) "CANCELLED" else "DONE")

        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val report = JSONObject().apply {
            put("executedAt", isoFmt.format(Date(clock())))
            put("formattedTime", nowFormatted)
            put("totalTargets", states.size)
            put("successCount", successCount)
            put("failCount", failCount)
            put("confirmedCount", confirmedCount)
            put("recoveredCount", recoveredCount)
            put("unconfirmedCount", unconfirmedCount)
            put("retryCount", safeRetry)
            put("clockSkewMs", activeEndpoints.clockSkewMs)
            put("clockUncertaintyMs", activeEndpoints.clockUncertaintyMs)
            put("agentConfig", config.toJson())
            put("agentsCount", workerStates.size)
            put("cancelled", cancelFlag.get())
            put("type", "background_alarm_execution")
            put("items", itemsArray)
        }

        return ReservationBatchRunner.BatchRunOutput(
            reportJson = report.toString(),
            updatedEndpoints = activeEndpoints,
            totalTargets = states.size,
            successCount = successCount,
            failCount = failCount,
            confirmedCount = confirmedCount,
            recoveredCount = recoveredCount,
            unconfirmedCount = unconfirmedCount
        )
    }

    private fun executeRoundParallel(
        pendingStates: List<TaskRuntimeState>,
        endpoints: ServerEndpointConfig,
        originUrl: String,
        config: AgentSwarmConfig,
        attempt: Int,
        cancelFlag: AtomicBoolean,
        reloginAttempts: ConcurrentHashMap<String, java.util.concurrent.atomic.AtomicInteger>,
        roundReloginUsed: MutableSet<String>,
        reloginLocks: ConcurrentHashMap<String, Any>,
        dateAvailabilityCache: ConcurrentHashMap<String, AvailableSlotsResult>,
        workerStates: ConcurrentHashMap<String, AgentWorkerSnapshot>,
        emitProgress: () -> Unit
    ) {
        val scoutTasksCount = if (config.enableScout) 1 else 0
        val desiredThreads = pendingStates.size * config.agentCount + scoutTasksCount
        val poolSize = desiredThreads.coerceIn(1, config.maxPoolSize)
        val pool = Executors.newFixedThreadPool(poolSize)

        try {
            val callables = mutableListOf<Callable<Unit>>()

            if (config.enableScout) {
                val distinctDates = pendingStates.map { it.dateStr }.filter { it.isNotBlank() }.distinct()
                val scoutAccId = firstAvailableAccountId(pendingStates)
                val (scoutPhp, scoutUniq) = firstAvailableCredentials(pendingStates)
                callables.add(Callable {
                    if (distinctDates.isEmpty() || cancelFlag.get()) return@Callable
                    workerStates["scout_0"] = workerStates["scout_0"]!!.copy(
                        status = "RUNNING",
                        message = "${distinctDates.size}개 일자 잔여코트 정찰 중"
                    )
                    emitProgress()
                    val t0 = clock()
                    var totalOpen = 0
                    for (d in distinctDates) {
                        if (cancelFlag.get()) break
                        val res = if (scoutAccId.isNotBlank()) {
                            httpClient.fetchDateSlotAvailabilityWithAutoRelogin(endpoints, vault, scoutAccId, d)
                        } else {
                            httpClient.fetchDateSlotAvailability(endpoints, d, scoutPhp, scoutUniq)
                        }
                        dateAvailabilityCache[d] = res
                        totalOpen += res.availableByCourt.values.sumOf { it.size }
                    }
                    val elapsed = (clock() - t0).coerceAtLeast(1L)
                    workerStates["scout_0"] = workerStates["scout_0"]!!.copy(
                        status = "DONE",
                        latencyMs = elapsed,
                        attempts = distinctDates.size,
                        message = "오픈 슬롯 ${totalOpen}개 포착 (${elapsed}ms)"
                    )
                    emitProgress()
                })
            }

            for (st in pendingStates) {
                val roundWinnerGate = AtomicBoolean(false)
                val roundFallbackGate = AtomicBoolean(false)
                val primaryLatch = CountDownLatch(config.agentCount)
                val (roundCourt, roundT1, roundT2) = synchronized(st) {
                    Triple(st.activeCourt, st.activeTime1, st.activeTime2)
                }

                for (w in 0 until config.agentCount) {
                    val wid = "striker_t${st.index}_w$w"
                    val role = "돌격 #${w + 1}"
                    val staggerDelay = w * config.staggerMs

                    callables.add(Callable {
                        var primaryReleased = false
                        fun releasePrimarySlot() {
                            if (!primaryReleased) {
                                primaryReleased = true
                                primaryLatch.countDown()
                            }
                        }
                        try {
                            if (staggerDelay > 0L) {
                                val abortedDuringDelay = sleepWhileWatching(staggerDelay, cancelFlag) {
                                    st.completed || st.permanentStop || st.uncertainHold || roundWinnerGate.get()
                                }
                                if (abortedDuringDelay) {
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "CANCELLED",
                                        message = if (st.uncertainHold || st.uncertainHalted) {
                                            "응답 불명확 확인 대기로 대기 생략"
                                        } else {
                                            "선발 에이전트 완료로 대기 생략"
                                        }
                                    )
                                    emitProgress()
                                    releasePrimarySlot()
                                    return@Callable
                                }
                            }

                            if (cancelFlag.get() || st.completed || st.permanentStop || st.uncertainHold || roundWinnerGate.get()) {
                                workerStates[wid] = workerStates[wid]!!.copy(
                                    status = "CANCELLED",
                                    message = if (st.uncertainHold || st.uncertainHalted) {
                                        "중복 방지를 위해 발송 보류"
                                    } else {
                                        "타 에이전트 선점 종료"
                                    }
                                )
                                emitProgress()
                                releasePrimarySlot()
                                return@Callable
                            }

                            workerStates[wid] = workerStates[wid]!!.copy(
                                status = "RUNNING",
                                court = roundCourt,
                                timeSlot = if (roundT2 != "선택안함") "$roundT1, $roundT2" else roundT1,
                                message = "${attempt}회차 발송 중..."
                            )
                            emitProgress()

                            val res = executeOneSend(
                                state = st,
                                courtToSend = roundCourt,
                                t1ToSend = roundT1,
                                t2ToSend = roundT2,
                                endpoints = endpoints,
                                originUrl = originUrl,
                                reloginAttempts = reloginAttempts,
                                roundReloginUsed = roundReloginUsed,
                                reloginLocks = reloginLocks
                            )
                            val curAttempts = st.attemptsUsed.incrementAndGet()

                            var verifyAmbiguousNow = false
                            synchronized(st) {
                                if (st.completed || roundWinnerGate.get()) {
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "CANCELLED",
                                        latencyMs = res.latencyMs,
                                        attempts = curAttempts,
                                        message = "이미 선발 에이전트 확보 (${res.latencyMs}ms)"
                                    )
                                    emitProgress()
                                    releasePrimarySlot()
                                    return@Callable
                                }

                                st.lastResult = res
                                st.ambiguousVerifiedResult = null
                                st.lastExecutedAt = KstClock.formatTimestamp(clock())

                                if (res.isSuccess) {
                                    roundWinnerGate.set(true)
                                    st.completed = true
                                    st.ambiguousRecovered = false
                                    st.uncertainHold = false
                                    st.activeCourt = roundCourt
                                    st.activeTime1 = roundT1
                                    st.activeTime2 = roundT2
                                    st.nextRoundFallback = null
                                    st.winningAgent = "$role (+${staggerDelay}ms)"
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "WON",
                                        court = roundCourt,
                                        timeSlot = if (roundT2 != "선택안함") "$roundT1, $roundT2" else roundT1,
                                        latencyMs = res.latencyMs,
                                        attempts = curAttempts,
                                        message = "${res.message} (${res.latencyMs}ms)"
                                    )
                                    emitProgress()
                                    releasePrimarySlot()
                                    return@Callable
                                }

                                if (res.isPermanentReject) {
                                    roundWinnerGate.set(true)
                                    st.permanentStop = true
                                    st.uncertainHold = false
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "REJECTED",
                                        latencyMs = res.latencyMs,
                                        attempts = curAttempts,
                                        message = res.message
                                    )
                                    emitProgress()
                                    releasePrimarySlot()
                                    return@Callable
                                }

                                if (res.isAmbiguousOutcome) {
                                    st.uncertainHold = true
                                    verifyAmbiguousNow = true
                                } else {
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "FAILED",
                                        latencyMs = res.latencyMs,
                                        attempts = curAttempts,
                                        message = res.message
                                    )
                                }
                            }

                            if (verifyAmbiguousNow) {
                                resolveAmbiguousOutcome(
                                    state = st,
                                    wid = wid,
                                    role = role,
                                    courtSent = roundCourt,
                                    t1Sent = roundT1,
                                    t2Sent = roundT2,
                                    sendResult = res,
                                    attemptsUsed = curAttempts,
                                    endpoints = endpoints,
                                    roundWinnerGate = roundWinnerGate,
                                    workerStates = workerStates,
                                    emitProgress = emitProgress
                                )
                                releasePrimarySlot()
                                return@Callable
                            }
                            emitProgress()
                            releasePrimarySlot()

                            val hasFallbackOption = st.customFallbacks.isNotEmpty() || st.fallbackPolicy != ReservationBatchRunner.FALLBACK_NONE
                            if (res.isSlotUnavailable &&
                                hasFallbackOption &&
                                (st.dateStr.isNotBlank() || st.customFallbacks.isNotEmpty()) &&
                                !st.completed &&
                                !st.permanentStop &&
                                !st.uncertainHold &&
                                !cancelFlag.get() &&
                                roundFallbackGate.compareAndSet(false, true)
                            ) {
                                if (config.agentCount > 1) {
                                    while (!cancelFlag.get() && !st.completed && !st.permanentStop && !st.uncertainHold) {
                                        if (primaryLatch.await(15L, TimeUnit.MILLISECONDS)) break
                                    }
                                    if (st.completed || st.permanentStop || st.uncertainHold || cancelFlag.get()) {
                                        return@Callable
                                    }
                                }

                                val cachedAvail = dateAvailabilityCache[st.dateStr]
                                val availability = if (cachedAvail != null && cachedAvail.dateStatus != "AUTH_REQUIRED") {
                                    cachedAvail
                                } else if (st.dateStr.isNotBlank() && st.fallbackPolicy != ReservationBatchRunner.FALLBACK_NONE) {
                                    httpClient.fetchDateSlotAvailabilityWithAutoRelogin(endpoints, vault, st.accountId, st.dateStr).also {
                                        dateAvailabilityCache[st.dateStr] = it
                                    }
                                } else {
                                    null
                                }
                                val candidates = ReservationBatchRunner.buildFallbackCandidates(
                                    requestedCourt = st.requestedCourt,
                                    requestedTime1 = st.requestedTime1,
                                    requestedTime2 = st.requestedTime2,
                                    availability = availability,
                                    fallbackPolicy = st.fallbackPolicy,
                                    triedSlotKeys = st.triedSlots,
                                    customFallbacks = st.customFallbacks
                                )
                                val maxFallbackBurst = minOf(candidates.size, 3)
                                for (fbIdx in 0 until maxFallbackBurst) {
                                    if (roundWinnerGate.get() || st.completed || st.permanentStop || st.uncertainHold || cancelFlag.get()) break
                                    val next = candidates[fbIdx]
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "FALLBACK",
                                        court = next.court,
                                        timeSlot = if (next.time2 != "선택안함") "${next.time1}, ${next.time2}" else next.time1,
                                        message = next.reason
                                    )
                                    emitProgress()

                                    if (st.completed || st.permanentStop || roundWinnerGate.get()) break
                                    val fbRes = executeOneSend(
                                        state = st,
                                        courtToSend = next.court,
                                        t1ToSend = next.time1,
                                        t2ToSend = next.time2,
                                        endpoints = endpoints,
                                        originUrl = originUrl,
                                        reloginAttempts = reloginAttempts,
                                        roundReloginUsed = roundReloginUsed,
                                        reloginLocks = reloginLocks
                                    )
                                    val fbAttempts = st.attemptsUsed.incrementAndGet()
                                    var stopFallbackBurst = false
                                    var verifyFallbackAmbiguous = false
                                    synchronized(st) {
                                        if (!st.completed && !roundWinnerGate.get()) {
                                            st.lastResult = fbRes
                                            st.ambiguousVerifiedResult = null
                                            st.lastExecutedAt = KstClock.formatTimestamp(clock())
                                            if (fbRes.isSuccess) {
                                                roundWinnerGate.set(true)
                                                st.completed = true
                                                st.ambiguousRecovered = false
                                                st.uncertainHold = false
                                                st.activeCourt = next.court
                                                st.activeTime1 = next.time1
                                                st.activeTime2 = next.time2
                                                st.nextRoundFallback = null
                                                st.fallbackUsed = true
                                                st.fallbackNote = next.reason
                                                st.winningAgent = "$role · 폴백"
                                                workerStates[wid] = workerStates[wid]!!.copy(
                                                    status = "WON",
                                                    court = next.court,
                                                    timeSlot = if (next.time2 != "선택안함") "${next.time1}, ${next.time2}" else next.time1,
                                                    latencyMs = fbRes.latencyMs,
                                                    attempts = fbAttempts,
                                                    message = "${next.reason} 성공 (${fbRes.latencyMs}ms)"
                                                )
                                                stopFallbackBurst = true
                                            } else if (fbRes.isPermanentReject) {
                                                roundWinnerGate.set(true)
                                                st.permanentStop = true
                                                st.nextRoundFallback = null
                                                stopFallbackBurst = true
                                                workerStates[wid] = workerStates[wid]!!.copy(
                                                    status = "REJECTED",
                                                    latencyMs = fbRes.latencyMs,
                                                    attempts = fbAttempts,
                                                    message = fbRes.message
                                                )
                                            } else if (fbRes.isAmbiguousOutcome) {
                                                st.uncertainHold = true
                                                st.nextRoundFallback = null
                                                verifyFallbackAmbiguous = true
                                                stopFallbackBurst = true
                                            } else {
                                                if (!fbRes.isSlotUnavailable) {
                                                    st.nextRoundFallback = null
                                                    stopFallbackBurst = true
                                                } else if (fbIdx == maxFallbackBurst - 1) {
                                                    val upcoming = candidates.firstOrNull {
                                                        it.key() != next.key() && !st.triedSlots.contains(it.key())
                                                    }
                                                    st.nextRoundFallback = upcoming
                                                }
                                                workerStates[wid] = workerStates[wid]!!.copy(
                                                    status = "FAILED",
                                                    latencyMs = fbRes.latencyMs,
                                                    attempts = fbAttempts,
                                                    message = fbRes.message
                                                )
                                            }
                                        } else {
                                            stopFallbackBurst = true
                                        }
                                    }
                                    if (verifyFallbackAmbiguous) {
                                        resolveAmbiguousOutcome(
                                            state = st,
                                            wid = wid,
                                            role = role,
                                            courtSent = next.court,
                                            t1Sent = next.time1,
                                            t2Sent = next.time2,
                                            sendResult = fbRes,
                                            attemptsUsed = fbAttempts,
                                            endpoints = endpoints,
                                            roundWinnerGate = roundWinnerGate,
                                            workerStates = workerStates,
                                            emitProgress = emitProgress,
                                            isFallback = true,
                                            fallbackReason = next.reason
                                        )
                                    } else {
                                        emitProgress()
                                    }
                                    if (stopFallbackBurst) break
                                }
                            }
                        } finally {
                            releasePrimarySlot()
                        }
                    })
                }
            }

            pool.invokeAll(callables).forEach { future -> runCatching { future.get() } }
        } finally {
            pool.shutdownNow()
        }
    }

    private fun resolveAmbiguousOutcome(
        state: TaskRuntimeState,
        wid: String,
        role: String,
        courtSent: String,
        t1Sent: String,
        t2Sent: String,
        sendResult: ReservationSendResult,
        attemptsUsed: Int,
        endpoints: ServerEndpointConfig,
        roundWinnerGate: AtomicBoolean,
        workerStates: ConcurrentHashMap<String, AgentWorkerSnapshot>,
        emitProgress: () -> Unit,
        isFallback: Boolean = false,
        fallbackReason: String = ""
    ): BookingVerificationResult? {
        workerStates[wid] = workerStates[wid]!!.copy(
            status = "VERIFYING",
            message = "응답 유실/오류(${sendResult.statusCode}) — 실서버 예약 여부 확인 중"
        )
        emitProgress()

        val verify = synchronized(state.verifyLock) {
            if (state.completed || state.permanentStop) {
                state.ambiguousVerifiedResult
            } else {
                verifySingleState(state, endpoints, courtSent, t1Sent, t2Sent)
            }
        }

        synchronized(state) {
            state.uncertainHold = false
            if (state.completed || state.permanentStop) {
                return verify
            }
            if (verify != null) {
                state.ambiguousVerifiedResult = verify
            }
            when (verify?.status) {
                "CONFIRMED" -> {
                    roundWinnerGate.set(true)
                    state.completed = true
                    state.ambiguousRecovered = true
                    state.activeCourt = courtSent
                    state.activeTime1 = t1Sent
                    state.activeTime2 = t2Sent
                    state.nextRoundFallback = null
                    if (isFallback) {
                        state.fallbackUsed = true
                        state.fallbackNote = fallbackReason
                        state.winningAgent = "$role · 폴백 서버확정"
                    } else {
                        state.winningAgent = "$role (서버 확정복구)"
                    }
                    workerStates[wid] = workerStates[wid]!!.copy(
                        status = "WON",
                        court = courtSent,
                        timeSlot = if (t2Sent != "선택안함") "$t1Sent, $t2Sent" else t1Sent,
                        latencyMs = sendResult.latencyMs,
                        attempts = attemptsUsed,
                        message = "응답 유실 후 실서버 확정 (${verify.matchedSummary})"
                    )
                }
                "UNCONFIRMED" -> {
                    workerStates[wid] = workerStates[wid]!!.copy(
                        status = "FAILED",
                        latencyMs = sendResult.latencyMs,
                        attempts = attemptsUsed,
                        message = "${sendResult.message} · 실서버 미등록 확인(안전 재시도 가능)"
                    )
                }
                else -> {
                    roundWinnerGate.set(true)
                    state.permanentStop = true
                    state.uncertainHalted = true
                    val detail = verify?.message?.takeIf { it.isNotBlank() } ?: "세션 또는 서버 응답 없음"
                    state.uncertainHaltedReason = "응답 유실 후 서버 확인 불가($detail) — 중복 방지를 위해 재시도 중단"
                    state.nextRoundFallback = null
                    workerStates[wid] = workerStates[wid]!!.copy(
                        status = "REJECTED",
                        latencyMs = sendResult.latencyMs,
                        attempts = attemptsUsed,
                        message = state.uncertainHaltedReason
                    )
                }
            }
        }
        emitProgress()
        return verify
    }

    private fun executeOneSend(
        state: TaskRuntimeState,
        courtToSend: String,
        t1ToSend: String,
        t2ToSend: String,
        endpoints: ServerEndpointConfig,
        originUrl: String,
        reloginAttempts: ConcurrentHashMap<String, java.util.concurrent.atomic.AtomicInteger>,
        roundReloginUsed: MutableSet<String>,
        reloginLocks: ConcurrentHashMap<String, Any>
    ): ReservationSendResult {
        state.triedSlots.add("$courtToSend|$t1ToSend|$t2ToSend")

        val accountReloginLock = reloginLocks.computeIfAbsent(state.accountId) { Any() }
        // Allow up to 2 relogins across the whole batch (at most 1 per round) so a transient network error in round 1 doesn't lock out later rounds
        fun claimReloginQuota(): Boolean {
            if (!roundReloginUsed.add(state.accountId)) return false
            val counter = reloginAttempts.computeIfAbsent(state.accountId) { java.util.concurrent.atomic.AtomicInteger(0) }
            return counter.incrementAndGet() <= 2
        }

        // Only synchronize Vault credential fetch/relogin per account so parallel strikers
        // for the same account execute HTTP POST concurrently on separate TCP/TLS sockets.
        var secrets = synchronized(accountReloginLock) { vault.getCredentials(state.accountId) }
        var php = secrets?.phpsessid?.ifBlank { null } ?: state.fallbackPhp
        var uniq = secrets?.uniqid?.ifBlank { null } ?: state.fallbackUniq
        val loginId = secrets?.userId?.ifBlank { null } ?: state.fallbackUserId
        val loginPw = secrets?.userPw.orEmpty()
        val refererUrl = DbgtaHttpClient.buildScheduleReferer(endpoints.scheduleUrl, state.dateStr)

        if (php.isBlank() && loginId.isNotBlank() && loginPw.isNotBlank()) {
            val refreshed = synchronized(accountReloginLock) {
                val cur = vault.getCredentials(state.accountId)
                if (cur?.phpsessid?.isNotBlank() == true) {
                    php = cur.phpsessid
                    uniq = cur.uniqid
                    true
                } else if (claimReloginQuota()) {
                    val relogin = httpClient.login(endpoints, loginId, loginPw)
                    if (relogin.success) {
                        php = relogin.phpsessid
                        uniq = relogin.uniqid
                        vault.updateCookies(state.accountId, php, uniq)
                        true
                    } else {
                        false
                    }
                } else {
                    false
                }
            }
            if (!refreshed && php.isBlank()) {
                return ReservationSendResult(false, -1, "세션 없음 · 자동 로그인 실패", isSessionExpired = true)
            }
        }

        val firstRes = httpClient.sendReservation(
            targetUrl = endpoints.saveUrl,
            refererUrl = refererUrl,
            originUrl = originUrl,
            phpsessid = php,
            uniqid = uniq,
            courtNumber = courtToSend,
            dateStr = state.dateStr,
            time1 = t1ToSend,
            time2 = t2ToSend
        )

        if (!firstRes.isSuccess && firstRes.isSessionExpired && loginId.isNotBlank() && loginPw.isNotBlank()) {
            val newCookies = synchronized(accountReloginLock) {
                val cur = vault.getCredentials(state.accountId)
                if (cur != null && cur.phpsessid.isNotBlank() && cur.phpsessid != php) {
                    cur.phpsessid to cur.uniqid
                } else if (claimReloginQuota()) {
                    val relogin = httpClient.login(endpoints, loginId, loginPw)
                    if (relogin.success) {
                        vault.updateCookies(state.accountId, relogin.phpsessid, relogin.uniqid)
                        relogin.phpsessid to relogin.uniqid
                    } else {
                        null
                    }
                } else {
                    null
                }
            }
            if (newCookies != null) {
                return httpClient.sendReservation(
                    targetUrl = endpoints.saveUrl,
                    refererUrl = refererUrl,
                    originUrl = originUrl,
                    phpsessid = newCookies.first,
                    uniqid = newCookies.second,
                    courtNumber = courtToSend,
                    dateStr = state.dateStr,
                    time1 = t1ToSend,
                    time2 = t2ToSend
                )
            }
        }
        return firstRes
    }

    private fun verifyStatesAgainstServer(
        states: List<TaskRuntimeState>,
        endpoints: ServerEndpointConfig
    ): Map<Int, BookingVerificationResult> {
        val map = ConcurrentHashMap<Int, BookingVerificationResult>()
        states.forEach { st ->
            st.ambiguousVerifiedResult?.let { map[st.index] = it }
        }
        val candidates = states.filter { st ->
            if (st.ambiguousVerifiedResult != null) return@filter false
            val code = st.lastResult?.statusCode ?: 0
            st.completed || st.lastResult?.isAmbiguousOutcome == true || code == -1 || code >= 500 || code in 300..399
        }
        if (candidates.isEmpty()) return map

        val poolSize = candidates.size.coerceIn(1, 8)
        if (poolSize == 1) {
            val st = candidates[0]
            verifySingleState(st, endpoints)?.let { map[st.index] = it }
            return map
        }

        val pool = Executors.newFixedThreadPool(poolSize)
        try {
            val calls = candidates.map { st ->
                Callable {
                    verifySingleState(st, endpoints)?.let { map[st.index] = it }
                }
            }
            pool.invokeAll(calls).forEach { f -> runCatching { f.get() } }
        } finally {
            pool.shutdownNow()
        }
        return map
    }

    private fun verifySingleState(
        state: TaskRuntimeState,
        endpoints: ServerEndpointConfig,
        targetCourt: String = state.activeCourt,
        targetTime1: String = state.activeTime1,
        targetTime2: String = state.activeTime2
    ): BookingVerificationResult? {
        val secrets = vault.getCredentials(state.accountId)
        var php = secrets?.phpsessid?.ifBlank { null } ?: state.fallbackPhp
        var uniq = secrets?.uniqid?.ifBlank { null } ?: state.fallbackUniq
        val loginId = secrets?.userId?.ifBlank { null } ?: state.fallbackUserId
        val loginPw = secrets?.userPw.orEmpty()

        if (php.isBlank() && loginId.isNotBlank() && loginPw.isNotBlank()) {
            val relogin = httpClient.login(endpoints, loginId, loginPw)
            if (relogin.success) {
                php = relogin.phpsessid
                uniq = relogin.uniqid
                vault.updateCookies(state.accountId, php, uniq)
            }
        }
        if (php.isBlank()) return null

        val firstVerify = httpClient.verifyBookingOnServer(
            endpoints = endpoints,
            phpsessid = php,
            uniqid = uniq,
            targetDateStr = state.dateStr,
            targetCourt = targetCourt,
            targetTime1 = targetTime1,
            targetTime2 = targetTime2
        )
        if (firstVerify.status == "UNVERIFIED" &&
            firstVerify.message.contains("세션") &&
            loginId.isNotBlank() &&
            loginPw.isNotBlank()
        ) {
            val relogin = httpClient.login(endpoints, loginId, loginPw)
            if (relogin.success) {
                vault.updateCookies(state.accountId, relogin.phpsessid, relogin.uniqid)
                return httpClient.verifyBookingOnServer(
                    endpoints = endpoints,
                    phpsessid = relogin.phpsessid,
                    uniqid = relogin.uniqid,
                    targetDateStr = state.dateStr,
                    targetCourt = targetCourt,
                    targetTime1 = targetTime1,
                    targetTime2 = targetTime2
                )
            }
        }
        return firstVerify
    }

    private fun firstAvailableCookieHeader(tasksArray: JSONArray): String {
        for (i in 0 until tasksArray.length()) {
            val t = tasksArray.optJSONObject(i) ?: continue
            val accId = resolveAccountId(t, i)
            val secrets = vault.getCredentials(accId)
            val php = secrets?.phpsessid?.ifBlank { null } ?: t.optString("phpsessid", "")
            val uniq = secrets?.uniqid?.ifBlank { null }
                ?: t.optString("uniqid", "").ifBlank { t.optString("uniq_id", "") }
            if (php.isNotBlank()) {
                return DbgtaHttpClient.buildCookieHeader(php, uniq)
            }
        }
        return ""
    }

    private fun firstAvailableAccountId(states: List<TaskRuntimeState>): String {
        for (st in states) {
            if (st.accountId.isNotBlank()) {
                val secrets = vault.getCredentials(st.accountId)
                if ((secrets?.phpsessid?.isNotBlank() == true) ||
                    (secrets?.userId?.isNotBlank() == true && secrets.userPw.isNotBlank())
                ) {
                    return st.accountId
                }
            }
        }
        return states.firstOrNull { it.accountId.isNotBlank() }?.accountId.orEmpty()
    }

    private fun firstAvailableCredentials(states: List<TaskRuntimeState>): Pair<String, String> {
        for (st in states) {
            val secrets = vault.getCredentials(st.accountId)
            val php = secrets?.phpsessid?.ifBlank { null } ?: st.fallbackPhp
            val uniq = secrets?.uniqid?.ifBlank { null } ?: st.fallbackUniq
            if (php.isNotBlank()) return php to uniq
        }
        return "" to ""
    }

    private fun sleepWhileWatching(
        totalMs: Long,
        cancelFlag: AtomicBoolean,
        shortCircuit: () -> Boolean
    ): Boolean {
        if (totalMs <= 0L) return cancelFlag.get() || shortCircuit()
        var remain = totalMs
        while (remain > 0L) {
            if (cancelFlag.get() || shortCircuit()) return true
            val step = minOf(remain, 20L)
            runCatching { sleeper(step) }
            remain -= step
        }
        return cancelFlag.get() || shortCircuit()
    }

    private fun sleepInterruptibly(totalMs: Long, cancelFlag: AtomicBoolean) {
        if (totalMs <= 0L || cancelFlag.get()) return
        if (sleeper !== DEFAULT_BATCH_SLEEPER) {
            runCatching { sleeper(totalMs) }
            return
        }
        var remain = totalMs
        while (remain > 0L) {
            if (cancelFlag.get()) return
            val step = minOf(remain, 20L)
            runCatching { sleeper(step) }
            remain -= step
        }
    }

    private fun resolveAccountId(task: JSONObject, index: Int): String =
        task.optString("accountId", "").ifBlank {
            task.optString("userId", "").ifBlank { "task_acc_$index" }
        }

    private fun collectUniqueTasksByAccount(tasksArray: JSONArray): List<Pair<String, String>> {
        val unique = linkedMapOf<String, String>()
        for (i in 0 until tasksArray.length()) {
            val t = tasksArray.optJSONObject(i) ?: continue
            val accountId = resolveAccountId(t, i)
            val fallbackUserId = t.optString("userId", "")
            val existing = unique[accountId]
            if (existing == null || (existing.isBlank() && fallbackUserId.isNotBlank())) {
                unique[accountId] = fallbackUserId
            }
        }
        return unique.entries.map { it.key to it.value }
    }

    private fun refreshAccountsConcurrently(
        accounts: List<Pair<String, String>>,
        endpoints: ServerEndpointConfig
    ) {
        val poolSize = accounts.size.coerceIn(1, 8)
        if (poolSize == 1) {
            val (accId, fallbackUid) = accounts[0]
            runCatching {
                httpClient.verifyOrRefreshSession(endpoints, vault, accId, fallbackUid, clock())
            }
            return
        }
        val pool = Executors.newFixedThreadPool(poolSize)
        try {
            val tasks = accounts.map { (accId, fallbackUid) ->
                Callable {
                    runCatching {
                        httpClient.verifyOrRefreshSession(endpoints, vault, accId, fallbackUid, clock())
                    }
                }
            }
            pool.invokeAll(tasks)
        } finally {
            pool.shutdownNow()
        }
    }

    private fun extractOrigin(saveUrl: String, fallbackBase: String): String =
        runCatching {
            val uri = URI(saveUrl)
            val portSuffix = if (uri.port != -1) ":${uri.port}" else ""
            "${uri.scheme}://${uri.host}$portSuffix"
        }.getOrDefault(fallbackBase)
}
