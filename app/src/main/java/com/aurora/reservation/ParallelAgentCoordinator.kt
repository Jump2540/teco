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
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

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
    private val sleeper: (Long) -> Unit = { ms -> Thread.sleep(ms) },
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
        val fallbackUserId: String,
        val fallbackPhp: String,
        val fallbackUniq: String,
        var activeCourt: String,
        var activeTime1: String,
        var activeTime2: String,
        var fallbackUsed: Boolean = false,
        var fallbackNote: String = "",
        var winningAgent: String = "",
        val attemptsUsed: AtomicInteger = AtomicInteger(0),
        @Volatile var completed: Boolean = false,
        @Volatile var permanentStop: Boolean = false,
        @Volatile var lastResult: ReservationSendResult? = null,
        @Volatile var lastExecutedAt: String = "",
        val triedSlots: MutableSet<String> = ConcurrentHashMap.newKeySet()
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
        val nowFormatted = SimpleDateFormat("yyyy.MM.dd HH:mm:ss", Locale.KOREA).format(Date(clock()))

        var activeEndpoints = initialEndpoints
        var detectedDuringBatch = false
        if (!cancelFlag.get() && activeEndpoints.autoDetect && !activeEndpoints.isDetectionFresh(clock())) {
            val detected = endpointDetector.detect(activeEndpoints.baseUrl)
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

        val uniqueAccounts = collectUniqueTasksByAccount(tasksArray)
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

        val states = mutableListOf<TaskRuntimeState>()
        for (i in 0 until tasksArray.length()) {
            val t = tasksArray.optJSONObject(i) ?: continue
            val court = t.optString("court", "2코트").ifBlank { "2코트" }
            val time1 = t.optString("time1", "")
            val time2 = t.optString("time2", "선택안함").ifBlank { "선택안함" }
            states.add(
                TaskRuntimeState(
                    index = i,
                    accountId = resolveAccountId(t, i),
                    name = t.optString("name", ""),
                    userId = t.optString("userId", ""),
                    dateStr = t.optString("date", ""),
                    folder = t.optString("folder", "기본 그룹"),
                    requestedCourt = court,
                    requestedTime1 = time1,
                    requestedTime2 = time2,
                    fallbackPolicy = t.optString("fallbackPolicy", ReservationBatchRunner.FALLBACK_SAME_TIME_OTHER_COURT)
                        .ifBlank { ReservationBatchRunner.FALLBACK_SAME_TIME_OTHER_COURT },
                    fallbackUserId = t.optString("userId", ""),
                    fallbackPhp = t.optString("phpsessid", ""),
                    fallbackUniq = t.optString("uniqid", "").ifBlank { t.optString("uniq_id", "") },
                    activeCourt = court,
                    activeTime1 = time1,
                    activeTime2 = time2,
                    lastExecutedAt = nowFormatted
                )
            )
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
                    status = "WAITING",
                    message = if (w == 0) "즉시 발송 대기" else "+${w * config.staggerMs}ms 분산 대기",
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

        val reloginAttempted = ConcurrentHashMap.newKeySet<String>()
        val reloginLocks = ConcurrentHashMap<String, Any>()

        for (attempt in 1..safeRetry) {
            if (cancelFlag.get()) break
            val pendingStates = states.filter { !it.completed && !it.permanentStop }
            if (pendingStates.isEmpty()) break

            val roundEndpoints = activeEndpoints
            val roundOriginUrl = extractOrigin(roundEndpoints.saveUrl, roundEndpoints.baseUrl)
            val dateAvailabilityCache = ConcurrentHashMap<String, AvailableSlotsResult>()

            executeRoundParallel(
                pendingStates = pendingStates,
                endpoints = roundEndpoints,
                originUrl = roundOriginUrl,
                config = config,
                attempt = attempt,
                cancelFlag = cancelFlag,
                reloginAttempted = reloginAttempted,
                reloginLocks = reloginLocks,
                dateAvailabilityCache = dateAvailabilityCache,
                workerStates = workerStates,
                emitProgress = { emit("EXECUTING") }
            )

            if (cancelFlag.get()) break

            val sawNotFound = pendingStates.any { it.lastResult?.statusCode == 404 }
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
                val hasFastRetryTrigger = remaining.any { st ->
                    val r = st.lastResult
                    r != null && (r.isEarlyWindow || r.statusCode == -1 || r.statusCode in 500..504)
                }
                val delayMs = if (hasFastRetryTrigger) {
                    ReservationBatchRunner.EARLY_BURST_RETRY_MS
                } else {
                    ReservationBatchRunner.STANDARD_RETRY_MS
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
            val verify = verificationResults[st.index]
            var finalStatus = if (st.completed) "COMPLETED" else "FAILED"
            var serverVerified = if (st.completed) "POST_ONLY" else "FAILED"
            var matchedSummary = ""
            var responseMsg = if (cancelFlag.get() && !st.completed && lastRes == null) {
                "사용자에 의해 에이전트 중지됨"
            } else {
                lastRes?.message ?: "대기 중"
            }

            if (verify != null) {
                when (verify.status) {
                    "CONFIRMED" -> {
                        serverVerified = if (st.completed) "CONFIRMED" else "RECOVERED"
                        matchedSummary = verify.matchedSummary
                        if (!st.completed) {
                            recoveredCount++
                            responseMsg = "✓ 실서버 조회로 예약 확정 확인 (${verify.matchedSummary})"
                        } else {
                            confirmedCount++
                            val baseMsg = lastRes?.message ?: "예약 완료"
                            responseMsg = "✓ $baseMsg · 실서버 확정(${verify.fetchLatencyMs}ms)"
                        }
                        finalStatus = "COMPLETED"
                    }
                    "UNCONFIRMED" -> {
                        if (st.completed) {
                            finalStatus = "FAILED"
                            serverVerified = "UNCONFIRMED"
                            unconfirmedCount++
                            responseMsg = "⚠ ${lastRes?.message ?: "200 응답"} — 실서버 예약목록 미등재 (${verify.message})"
                        } else {
                            serverVerified = "FAILED"
                        }
                    }
                    else -> {
                        if (st.completed) serverVerified = "POST_ONLY"
                    }
                }
            }

            if (finalStatus == "COMPLETED") successCount++ else failCount++

            val rec = JSONObject().apply {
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
                put("matchedBooking", matchedSummary)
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
        reloginAttempted: MutableSet<String>,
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
                        val res = httpClient.fetchDateSlotAvailability(endpoints, d)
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

                for (w in 0 until config.agentCount) {
                    val wid = "striker_t${st.index}_w$w"
                    val role = "돌격 #${w + 1}"
                    val staggerDelay = w * config.staggerMs

                    callables.add(Callable {
                        if (staggerDelay > 0L) {
                            val abortedDuringDelay = sleepWhileWatching(staggerDelay, cancelFlag) {
                                st.completed || st.permanentStop || roundWinnerGate.get()
                            }
                            if (abortedDuringDelay) {
                                workerStates[wid] = workerStates[wid]!!.copy(
                                    status = "CANCELLED",
                                    message = "선발 에이전트 완료로 대기 생략"
                                )
                                emitProgress()
                                return@Callable
                            }
                        }

                        if (cancelFlag.get() || st.completed || st.permanentStop || roundWinnerGate.get()) {
                            workerStates[wid] = workerStates[wid]!!.copy(
                                status = "CANCELLED",
                                message = "타 에이전트 선점 종료"
                            )
                            emitProgress()
                            return@Callable
                        }

                        workerStates[wid] = workerStates[wid]!!.copy(
                            status = "RUNNING",
                            court = st.activeCourt,
                            message = "${attempt}회차 발송 중..."
                        )
                        emitProgress()

                        val res = executeOneSend(st, endpoints, originUrl, reloginAttempted, reloginLocks)
                        val curAttempts = st.attemptsUsed.incrementAndGet()

                        synchronized(st) {
                            if (st.completed || roundWinnerGate.get()) {
                                workerStates[wid] = workerStates[wid]!!.copy(
                                    status = "CANCELLED",
                                    latencyMs = res.latencyMs,
                                    attempts = curAttempts,
                                    message = "이미 선발 에이전트 확보 (${res.latencyMs}ms)"
                                )
                                emitProgress()
                                return@Callable
                            }

                            st.lastResult = res
                            st.lastExecutedAt = SimpleDateFormat("yyyy.MM.dd HH:mm:ss", Locale.KOREA).format(Date(clock()))

                            if (res.isSuccess) {
                                roundWinnerGate.set(true)
                                st.completed = true
                                st.winningAgent = "$role (+${staggerDelay}ms)"
                                workerStates[wid] = workerStates[wid]!!.copy(
                                    status = "WON",
                                    court = st.activeCourt,
                                    latencyMs = res.latencyMs,
                                    attempts = curAttempts,
                                    message = "${res.message} (${res.latencyMs}ms)"
                                )
                                emitProgress()
                                return@Callable
                            }

                            if (res.isPermanentReject) {
                                roundWinnerGate.set(true)
                                st.permanentStop = true
                                workerStates[wid] = workerStates[wid]!!.copy(
                                    status = "REJECTED",
                                    latencyMs = res.latencyMs,
                                    attempts = curAttempts,
                                    message = res.message
                                )
                                emitProgress()
                                return@Callable
                            }

                            workerStates[wid] = workerStates[wid]!!.copy(
                                status = "FAILED",
                                latencyMs = res.latencyMs,
                                attempts = curAttempts,
                                message = res.message
                            )
                        }
                        emitProgress()

                        // Trigger fallback using Scout cache (or fast on-demand GET) once per round per task
                        if (res.isSlotUnavailable &&
                            st.fallbackPolicy != ReservationBatchRunner.FALLBACK_NONE &&
                            st.dateStr.isNotBlank() &&
                            !st.completed &&
                            !cancelFlag.get() &&
                            roundFallbackGate.compareAndSet(false, true)
                        ) {
                            val availability = dateAvailabilityCache.computeIfAbsent(st.dateStr) { d ->
                                httpClient.fetchDateSlotAvailability(endpoints, d)
                            }
                            if (availability.success && availability.dateStatus == "OPEN") {
                                val candidates = ReservationBatchRunner.buildFallbackCandidates(
                                    requestedCourt = st.requestedCourt,
                                    requestedTime1 = st.requestedTime1,
                                    requestedTime2 = st.requestedTime2,
                                    availability = availability,
                                    fallbackPolicy = st.fallbackPolicy,
                                    triedSlotKeys = st.triedSlots
                                )
                                val next = candidates.firstOrNull()
                                if (next != null && !roundWinnerGate.get() && !cancelFlag.get()) {
                                    workerStates[wid] = workerStates[wid]!!.copy(
                                        status = "FALLBACK",
                                        court = next.court,
                                        timeSlot = if (next.time2 != "선택안함") "${next.time1}, ${next.time2}" else next.time1,
                                        message = next.reason
                                    )
                                    emitProgress()

                                    synchronized(st) {
                                        if (!st.completed && !roundWinnerGate.get()) {
                                            st.activeCourt = next.court
                                            st.activeTime1 = next.time1
                                            st.activeTime2 = next.time2
                                        }
                                    }

                                    if (!st.completed && !roundWinnerGate.get()) {
                                        val fbRes = executeOneSend(st, endpoints, originUrl, reloginAttempted, reloginLocks)
                                        val fbAttempts = st.attemptsUsed.incrementAndGet()
                                        synchronized(st) {
                                            if (!st.completed && !roundWinnerGate.get()) {
                                                st.lastResult = fbRes
                                                st.lastExecutedAt = SimpleDateFormat("yyyy.MM.dd HH:mm:ss", Locale.KOREA).format(Date(clock()))
                                                if (fbRes.isSuccess) {
                                                    roundWinnerGate.set(true)
                                                    st.completed = true
                                                    st.fallbackUsed = true
                                                    st.fallbackNote = next.reason
                                                    st.winningAgent = "$role · 폴백"
                                                    workerStates[wid] = workerStates[wid]!!.copy(
                                                        status = "WON",
                                                        court = st.activeCourt,
                                                        latencyMs = fbRes.latencyMs,
                                                        attempts = fbAttempts,
                                                        message = "${next.reason} 성공 (${fbRes.latencyMs}ms)"
                                                    )
                                                } else {
                                                    if (fbRes.isPermanentReject) {
                                                        roundWinnerGate.set(true)
                                                        st.permanentStop = true
                                                    }
                                                    workerStates[wid] = workerStates[wid]!!.copy(
                                                        status = "FAILED",
                                                        latencyMs = fbRes.latencyMs,
                                                        attempts = fbAttempts,
                                                        message = fbRes.message
                                                    )
                                                }
                                            }
                                        }
                                        emitProgress()
                                    }
                                }
                            }
                        }
                    })
                }
            }

            pool.invokeAll(callables).forEach { future -> runCatching { future.get() } }
        } finally {
            pool.shutdownNow()
        }
    }

    private fun executeOneSend(
        state: TaskRuntimeState,
        endpoints: ServerEndpointConfig,
        originUrl: String,
        reloginAttempted: MutableSet<String>,
        reloginLocks: ConcurrentHashMap<String, Any>
    ): ReservationSendResult {
        val courtToSend = state.activeCourt
        val t1ToSend = state.activeTime1
        val t2ToSend = state.activeTime2
        state.triedSlots.add("$courtToSend|$t1ToSend|$t2ToSend")

        val accountReloginLock = reloginLocks.computeIfAbsent(state.accountId) { Any() }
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
                } else if (reloginAttempted.add(state.accountId)) {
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
                } else if (reloginAttempted.add(state.accountId)) {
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
        val candidates = states.filter { st ->
            st.completed || (st.lastResult?.statusCode == -1 || (st.lastResult?.statusCode ?: 0) >= 500)
        }
        if (candidates.isEmpty()) return emptyMap()

        val map = ConcurrentHashMap<Int, BookingVerificationResult>()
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
        endpoints: ServerEndpointConfig
    ): BookingVerificationResult? {
        val secrets = vault.getCredentials(state.accountId)
        val php = secrets?.phpsessid?.ifBlank { null } ?: state.fallbackPhp
        val uniq = secrets?.uniqid?.ifBlank { null } ?: state.fallbackUniq
        if (php.isBlank()) return null
        return httpClient.verifyBookingOnServer(
            endpoints = endpoints,
            phpsessid = php,
            uniqid = uniq,
            targetDateStr = state.dateStr,
            targetCourt = state.activeCourt,
            targetTime1 = state.activeTime1,
            targetTime2 = state.activeTime2
        )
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
        runCatching { sleeper(totalMs) }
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
