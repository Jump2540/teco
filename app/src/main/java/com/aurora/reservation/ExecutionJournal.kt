package com.aurora.reservation

import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Shared Korea Standard Time (Asia/Seoul) date/clock utilities so midnight boundaries
 * and DBGTA booking-window checks are invariant across device timezones.
 */
object KstClock {
    val ZONE: TimeZone = TimeZone.getTimeZone("Asia/Seoul")

    fun todayYmd(nowMs: Long = System.currentTimeMillis()): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = ZONE }
        return fmt.format(Date(nowMs))
    }

    fun formatTimestamp(nowMs: Long = System.currentTimeMillis()): String {
        val fmt = SimpleDateFormat("yyyy.MM.dd HH:mm:ss", Locale.KOREA).apply { timeZone = ZONE }
        return fmt.format(Date(nowMs))
    }

    fun formatHms(nowMs: Long = System.currentTimeMillis()): String {
        val fmt = SimpleDateFormat("HH:mm:ss", Locale.KOREA).apply { timeZone = ZONE }
        return fmt.format(Date(nowMs))
    }

    fun parseYmdToKstMidnightMs(rawDate: String): Long? {
        val clean = DbgtaHttpClient.normalizeDateYmd(rawDate).trim()
        val m = Regex("^(\\d{4})-(\\d{2})-(\\d{2})$").find(clean) ?: return null
        val y = m.groupValues[1].toIntOrNull() ?: return null
        val mo = (m.groupValues[2].toIntOrNull() ?: return null) - 1
        val d = m.groupValues[3].toIntOrNull() ?: return null
        if (mo !in 0..11 || d !in 1..31) return null
        val cal = Calendar.getInstance(ZONE).apply {
            isLenient = false
            set(y, mo, d, 0, 0, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return runCatching { cal.timeInMillis }.getOrNull()
    }

    fun daysBetweenKst(targetYmd: String, nowMs: Long = System.currentTimeMillis()): Long? {
        val targetMid = parseYmdToKstMidnightMs(targetYmd) ?: return null
        val todayMid = parseYmdToKstMidnightMs(todayYmd(nowMs)) ?: return null
        return (targetMid - todayMid) / 86_400_000L
    }
}

/**
 * Enforces live dbgta.or.kr site rules and intra-batch duplicate prevention consistently
 * across both immediate execution and background alarm execution.
 */
object BookingRuleGuard {

    data class ValidationResult(
        val valid: Boolean,
        val normalizedDate: String,
        val normalizedCourt: String,
        val normalizedTime1: String,
        val normalizedTime2: String,
        val blockReason: String = ""
    )

    private val VALID_COURTS = setOf("1코트", "2코트", "3코트", "4코트")
    private val OPERATING_SLOTS = listOf(
        "07 ~ 08", "08 ~ 09", "09 ~ 10", "10 ~ 11", "11 ~ 12",
        "12 ~ 13", "13 ~ 14", "14 ~ 15", "15 ~ 16", "16 ~ 17", "17 ~ 18"
    )

    fun validateTaskForExecution(
        rawDate: String,
        rawCourt: String,
        rawTime1: String,
        rawTime2: String,
        nowMs: Long = System.currentTimeMillis()
    ): ValidationResult {
        val normDate = DbgtaHttpClient.normalizeDateYmd(rawDate).trim()
        val rawCourtTrim = rawCourt.trim()
        val courtMatch = Regex("^([1-4])\\s*(?:코트)?$").matchEntire(rawCourtTrim)
        val normCourt = courtMatch?.let { "${it.groupValues[1]}코트" } ?: rawCourtTrim
        val normT1 = DbgtaHttpClient.normalizeSlotRange(rawTime1)
        val rawT2 = rawTime2.trim()
        val hasT2 = rawT2.isNotEmpty() && rawT2 != "선택안함"
        val normT2 = if (hasT2) DbgtaHttpClient.normalizeSlotRange(rawT2) else "선택안함"

        if (normDate.isBlank()) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "예약 날짜 누락")
        }
        val diffDays = KstClock.daysBetweenKst(normDate, nowMs)
            ?: return ValidationResult(false, normDate, normCourt, normT1, normT2, "잘못된 날짜 형식 ($rawDate)")
        if (diffDays < 0L) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "지난 이용일($normDate) — 실행 차단")
        }
        if (!VALID_COURTS.contains(normCourt)) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "잘못된 코트 번호 ($rawCourt)")
        }
        if (normT1.isBlank() || normT1 == "선택안함" || !OPERATING_SLOTS.contains(normT1)) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "운영시간(07~18시) 외 시간대 ($rawTime1)")
        }
        if (hasT2 && !OPERATING_SLOTS.contains(normT2)) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "운영시간(07~18시) 외 추가 시간대 ($rawTime2)")
        }
        if (hasT2 && normT1 == normT2) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "첫 번째 시간과 추가 시간 중복 ($normT1)")
        }
        if (normCourt == "4코트" && (normT1 == "07 ~ 08" || normT1 == "08 ~ 09" || normT2 == "07 ~ 08" || normT2 == "08 ~ 09")) {
            return ValidationResult(false, normDate, normCourt, normT1, normT2, "4코트 07~09시 고정 마감 규칙 위반")
        }
        return ValidationResult(true, normDate, normCourt, normT1, normT2, "")
    }
}

/**
 * Durable crash/force-kill journal persisted synchronously before network transmission starts.
 * If the process dies mid-batch, the next app launch detects the unfinished run and transitions
 * affected tasks into RECOVERY_NEEDED rather than silently forgetting or blind-resending.
 */
object ExecutionJournal {
    const val KEY_ACTIVE_JOURNAL_JSON = "key_active_exec_journal_json"

    interface JournalStore {
        fun getString(key: String): String?
        fun putStringCommit(key: String, value: String)
        fun removeCommit(key: String)
    }

    class PrefsJournalStore(private val prefs: SharedPreferences) : JournalStore {
        override fun getString(key: String): String? = prefs.getString(key, null)
        override fun putStringCommit(key: String, value: String) {
            prefs.edit().putString(key, value).commit()
        }
        override fun removeCommit(key: String) {
            prefs.edit().remove(key).commit()
        }
    }

    private val JOURNAL_LOCK = Any()

    fun beginRun(
        store: JournalStore,
        runId: String,
        source: String,
        tasksJson: String,
        nowMs: Long = System.currentTimeMillis()
    ) {
        val input = runCatching { JSONArray(tasksJson) }.getOrNull() ?: JSONArray()
        val summaryItems = JSONArray()
        for (i in 0 until input.length()) {
            val t = input.optJSONObject(i) ?: continue
            summaryItems.put(JSONObject().apply {
                put("id", t.optString("id", ""))
                put("accountId", t.optString("accountId", ""))
                put("userId", t.optString("userId", ""))
                put("name", t.optString("name", ""))
                put("date", t.optString("date", ""))
                put("court", t.optString("court", ""))
                put("time1", t.optString("time1", ""))
                put("time2", t.optString("time2", "선택안함"))
            })
        }
        val payload = JSONObject().apply {
            put("runId", runId)
            put("source", source)
            put("phase", "RUNNING")
            put("startedAtMs", nowMs)
            put("startedAt", KstClock.formatTimestamp(nowMs))
            put("items", summaryItems)
        }.toString()
        synchronized(JOURNAL_LOCK) {
            store.putStringCommit(KEY_ACTIVE_JOURNAL_JSON, payload)
        }
    }

    fun updatePhase(store: JournalStore, runId: String, phase: String, nowMs: Long = System.currentTimeMillis()) {
        synchronized(JOURNAL_LOCK) {
            val raw = store.getString(KEY_ACTIVE_JOURNAL_JSON) ?: return
            val obj = runCatching { JSONObject(raw) }.getOrNull() ?: return
            if (obj.optString("runId", "") != runId) return
            obj.put("phase", phase)
            obj.put("updatedAtMs", nowMs)
            store.putStringCommit(KEY_ACTIVE_JOURNAL_JSON, obj.toString())
        }
    }

    fun finishRun(store: JournalStore, runId: String) {
        synchronized(JOURNAL_LOCK) {
            val raw = store.getString(KEY_ACTIVE_JOURNAL_JSON) ?: return
            val obj = runCatching { JSONObject(raw) }.getOrNull()
            if (obj == null || obj.optString("runId", "") == runId) {
                store.removeCommit(KEY_ACTIVE_JOURNAL_JSON)
            }
        }
    }

    fun consumeInterruptedRecoveryReport(store: JournalStore, nowMs: Long = System.currentTimeMillis()): String? {
        synchronized(JOURNAL_LOCK) {
            val raw = store.getString(KEY_ACTIVE_JOURNAL_JSON) ?: return null
            store.removeCommit(KEY_ACTIVE_JOURNAL_JSON)
            val obj = runCatching { JSONObject(raw) }.getOrNull() ?: return null
            val items = obj.optJSONArray("items") ?: JSONArray()
            if (items.length() == 0) return null

            val reportItems = JSONArray()
            for (i in 0 until items.length()) {
                val it = items.optJSONObject(i) ?: continue
                reportItems.put(JSONObject().apply {
                    put("id", it.optString("id", ""))
                    put("accountId", it.optString("accountId", ""))
                    put("userId", it.optString("userId", ""))
                    put("name", it.optString("name", ""))
                    put("date", it.optString("date", ""))
                    put("court", it.optString("court", ""))
                    put("time1", it.optString("time1", ""))
                    put("time2", it.optString("time2", "선택안함"))
                    put("status", "RECOVERY_NEEDED")
                    put("serverVerified", "RECOVERY_NEEDED")
                    put("executionState", "RECOVERY_NEEDED")
                    put("responseMsg", "실행 도중 앱 종료/강제 중단 감지 — 실서버 확인 후 복구 필요")
                })
            }
            return JSONObject().apply {
                put("runId", obj.optString("runId", ""))
                put("source", obj.optString("source", ""))
                put("needsRecovery", true)
                put("recoveredFromCrash", true)
                put("executedAt", obj.optString("startedAt", ""))
                put("formattedTime", KstClock.formatTimestamp(nowMs))
                put("totalTargets", reportItems.length())
                put("successCount", 0)
                put("failCount", reportItems.length())
                put("confirmedCount", 0)
                put("recoveredCount", 0)
                put("unconfirmedCount", 0)
                put("error", "이전 예약 실행(${obj.optString("startedAt", "직전")}) 도중 프로세스가 종료되었습니다. 중복 예약을 막기 위해 자동 재전송하지 않았으니 실서버 내역을 확인하세요.")
                put("items", reportItems)
            }.toString()
        }
    }
}
