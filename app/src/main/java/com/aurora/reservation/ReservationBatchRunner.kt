package com.aurora.reservation

import org.json.JSONArray
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Unified batch runner delegating execution to [ParallelAgentCoordinator] while preserving
 * single-striker deterministic defaults when [agentConfig] omits multi-agent scaling.
 */
class ReservationBatchRunner(
    private val httpClient: DbgtaHttpClient,
    private val endpointDetector: ServerEndpointDetector,
    private val vault: CredentialVault,
    private val sleeper: (Long) -> Unit = { ms -> Thread.sleep(ms) },
    private val clock: () -> Long = { System.currentTimeMillis() }
) {

    data class BatchRunOutput(
        val reportJson: String,
        val updatedEndpoints: ServerEndpointConfig,
        val totalTargets: Int,
        val successCount: Int,
        val failCount: Int,
        val confirmedCount: Int = 0,
        val recoveredCount: Int = 0,
        val unconfirmedCount: Int = 0
    )

    data class FallbackCandidate(
        val court: String,
        val time1: String,
        val time2: String,
        val reason: String
    ) {
        fun key(): String = "$court|$time1|$time2"
    }

    private val coordinator = ParallelAgentCoordinator(
        httpClient = httpClient,
        endpointDetector = endpointDetector,
        vault = vault,
        sleeper = sleeper,
        clock = clock
    )

    fun runBatch(
        tasksJson: String,
        retryCount: Int,
        initialEndpoints: ServerEndpointConfig,
        agentConfig: AgentSwarmConfig = AgentSwarmConfig(),
        cancelFlag: AtomicBoolean = AtomicBoolean(false),
        onProgress: (AgentSwarmSnapshot) -> Unit = {}
    ): BatchRunOutput = coordinator.execute(
        tasksJson = tasksJson,
        retryCount = retryCount,
        initialEndpoints = initialEndpoints,
        rawConfig = agentConfig,
        cancelFlag = cancelFlag,
        onProgress = onProgress
    )

    fun preWarmTargets(
        tasksJson: String,
        initialEndpoints: ServerEndpointConfig
    ): ServerEndpointConfig {
        val tasksArray = runCatching { JSONArray(tasksJson) }.getOrNull() ?: JSONArray()
        var activeEndpoints = initialEndpoints
        if (activeEndpoints.autoDetect && !activeEndpoints.isDetectionFresh(clock())) {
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
        httpClient.warmUpConnection(activeEndpoints)

        val unique = linkedMapOf<String, String>()
        for (i in 0 until tasksArray.length()) {
            val t = tasksArray.optJSONObject(i) ?: continue
            val accountId = t.optString("accountId", "").ifBlank {
                t.optString("userId", "").ifBlank { "task_acc_$i" }
            }
            val uid = t.optString("userId", "")
            val existing = unique[accountId]
            if (existing == null || (existing.isBlank() && uid.isNotBlank())) {
                unique[accountId] = uid
            }
        }
        val accounts = unique.entries.map { it.key to it.value }
        if (accounts.isNotEmpty()) {
            val poolSize = accounts.size.coerceIn(1, 8)
            if (poolSize == 1) {
                val (accId, fallbackUid) = accounts[0]
                runCatching { httpClient.verifyOrRefreshSession(activeEndpoints, vault, accId, fallbackUid, clock()) }
            } else {
                val pool = Executors.newFixedThreadPool(poolSize)
                try {
                    pool.invokeAll(accounts.map { (accId, fallbackUid) ->
                        Callable {
                            runCatching { httpClient.verifyOrRefreshSession(activeEndpoints, vault, accId, fallbackUid, clock()) }
                        }
                    })
                } finally {
                    pool.shutdownNow()
                }
            }
        }
        return activeEndpoints
    }

    companion object {
        const val PROACTIVE_SESSION_REFRESH_AGE_MS = 20 * 60_000L
        const val EARLY_BURST_RETRY_MS = 80L
        const val STANDARD_RETRY_MS = 350L

        const val FALLBACK_NONE = "NONE"
        const val FALLBACK_SAME_TIME_OTHER_COURT = "SAME_TIME_OTHER_COURT"
        const val FALLBACK_NEAR_TIME_ANY_COURT = "NEAR_TIME_ANY_COURT"

        private val COURT_ORDER = listOf("2코트", "1코트", "3코트", "4코트")
        private val OPERATING_SLOTS = listOf(
            "07 ~ 08", "08 ~ 09", "09 ~ 10", "10 ~ 11", "11 ~ 12",
            "12 ~ 13", "13 ~ 14", "14 ~ 15", "15 ~ 16", "16 ~ 17", "17 ~ 18"
        )

        /**
         * Builds prioritized fallback (court, time1, time2) candidates from user-defined
         * [customFallbacks] first, then live open slots on dbgta.or.kr according to [fallbackPolicy].
         */
        fun buildFallbackCandidates(
            requestedCourt: String,
            requestedTime1: String,
            requestedTime2: String,
            availability: AvailableSlotsResult?,
            fallbackPolicy: String,
            triedSlotKeys: Set<String> = emptySet(),
            customFallbacks: List<FallbackCandidate> = emptyList()
        ): List<FallbackCandidate> {
            val normReqCourt = "${DbgtaHttpClient.normalizeCourtNumber(requestedCourt)}코트"
            val normT1 = DbgtaHttpClient.normalizeSlotRange(requestedTime1)
            val hasT2 = requestedTime2.isNotBlank() && requestedTime2 != "선택안함"
            val normT2 = if (hasT2) DbgtaHttpClient.normalizeSlotRange(requestedTime2) else "선택안함"
            val orderedCourts = listOf(normReqCourt) + COURT_ORDER.filter { it != normReqCourt }

            val out = mutableListOf<FallbackCandidate>()
            val seenKeys = LinkedHashSet<String>()
            fun push(c: String, t1: String, t2: String, reason: String) {
                val cand = FallbackCandidate(c, t1, t2, reason)
                val key = cand.key()
                if (!triedSlotKeys.contains(key) && seenKeys.add(key)) {
                    out.add(cand)
                }
            }

            // 0. User-configured priority fallback candidates (2순위, 3순위, 4순위...)
            customFallbacks.forEachIndexed { idx, cf ->
                val cfCourtNum = DbgtaHttpClient.normalizeCourtNumber(cf.court)
                val cfCourt = "${cfCourtNum}코트"
                val cfT1 = DbgtaHttpClient.normalizeSlotRange(cf.time1)
                val cfHasT2 = cf.time2.isNotBlank() && cf.time2 != "선택안함"
                val cfT2 = if (cfHasT2) DbgtaHttpClient.normalizeSlotRange(cf.time2) else "선택안함"
                if (cfT1.isBlank()) return@forEachIndexed
                // 4-court 07~09 slots are permanently closed/disabled by dbgta.or.kr site rules
                if (cfCourtNum == "4" && (cfT1 == "07 ~ 08" || cfT1 == "08 ~ 09" || cfT2 == "07 ~ 08" || cfT2 == "08 ~ 09")) {
                    return@forEachIndexed
                }

                // Skip only when live availability explicitly proves the date is OPEN and the slot is full
                if (availability != null && availability.success && availability.dateStatus == "OPEN") {
                    val open = availability.availableByCourt[cfCourt]
                    val slotOpen = open != null && open.contains(cfT1) && (!cfHasT2 || open.contains(cfT2))
                    if (!slotOpen) return@forEachIndexed
                }
                val rankLabel = "${idx + 2}순위 지정 대체($cfCourt $cfT1${if (cfHasT2) ",$cfT2" else ""})"
                push(cfCourt, cfT1, cfT2, cf.reason.ifBlank { rankLabel })
            }

            if (fallbackPolicy == FALLBACK_NONE || availability == null || !availability.success || availability.dateStatus != "OPEN") {
                return out
            }

            // 1. Exact requested slot(s) on other available courts
            for (c in orderedCourts) {
                if (c == normReqCourt) continue
                val open = availability.availableByCourt[c] ?: continue
                if (hasT2) {
                    if (open.contains(normT1) && open.contains(normT2)) {
                        push(c, normT1, normT2, "동일시간 타코트 대체($normReqCourt->$c)")
                    }
                } else if (open.contains(normT1)) {
                    push(c, normT1, "선택안함", "동일시간 타코트 대체($normReqCourt->$c)")
                }
            }

            // 2. Partial 1-hour rescue when 2 hours were requested
            if (hasT2) {
                for (c in orderedCourts) {
                    val open = availability.availableByCourt[c] ?: continue
                    val prefix = if (c == normReqCourt) "1타임 부분구제($c)" else "타코트 1타임 구제($c)"
                    if (open.contains(normT1)) push(c, normT1, "선택안함", "$prefix $normT1")
                    if (open.contains(normT2)) push(c, normT2, "선택안함", "$prefix $normT2")
                }
            }

            // 3. Nearest adjacent open slots across operating hours
            if (fallbackPolicy == FALLBACK_NEAR_TIME_ANY_COURT) {
                val targetIdx = OPERATING_SLOTS.indexOf(normT1).let { if (it >= 0) it else 0 }
                val byDistance = OPERATING_SLOTS.indices.sortedBy { kotlin.math.abs(it - targetIdx) }
                for (idx in byDistance) {
                    val slotA = OPERATING_SLOTS[idx]
                    val slotB = OPERATING_SLOTS.getOrNull(idx + 1)
                    for (c in orderedCourts) {
                        val open = availability.availableByCourt[c] ?: continue
                        if (hasT2 && slotB != null && open.contains(slotA) && open.contains(slotB)) {
                            push(c, slotA, slotB, "인접시간 대체($c $slotA,$slotB)")
                        }
                        if (open.contains(slotA)) {
                            push(c, slotA, "선택안함", "인접시간 1타임 대체($c $slotA)")
                        }
                    }
                }
            }

            return out
        }
    }
}
