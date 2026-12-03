package com.aurora.reservation

import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.UUID

data class LoginResult(
    val success: Boolean,
    val phpsessid: String = "",
    val uniqid: String = "",
    val message: String = ""
)

data class FetchResult(
    val success: Boolean,
    val statusCode: Int,
    val html: String = "",
    val message: String = ""
)

data class CancelResult(
    val success: Boolean,
    val statusCode: Int,
    val message: String = ""
)

data class ReservationSendResult(
    val isSuccess: Boolean,
    val statusCode: Int,
    val message: String,
    val isSessionExpired: Boolean = false,
    val latencyMs: Long = 0L,
    val isSlotUnavailable: Boolean = false,
    val isEarlyWindow: Boolean = false,
    val isPermanentReject: Boolean = false
)

data class PingResult(
    val success: Boolean,
    val baseUrl: String,
    val statusCode: Int,
    val latencyMs: Long,
    val serverDateEpochMs: Long,
    val clockSkewMs: Long,
    val message: String,
    val clockUncertaintyMs: Long = 500L
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("success", success)
        put("baseUrl", baseUrl)
        put("statusCode", statusCode)
        put("latencyMs", latencyMs)
        put("serverDateEpochMs", serverDateEpochMs)
        put("clockSkewMs", clockSkewMs)
        put("clockUncertaintyMs", clockUncertaintyMs)
        put("message", message)
    }
}

data class AvailableSlotsResult(
    val success: Boolean,
    val dateStr: String,
    val dateStatus: String,
    val availableByCourt: Map<String, List<String>>,
    val takenCount: Int,
    val latencyMs: Long,
    val message: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("success", success)
        put("dateStr", dateStr)
        put("dateStatus", dateStatus)
        val courtsObj = JSONObject()
        availableByCourt.forEach { (court, times) ->
            courtsObj.put(court, org.json.JSONArray(times))
        }
        put("courts", courtsObj)
        put("takenCount", takenCount)
        put("latencyMs", latencyMs)
        put("message", message)
    }
}

data class BookingVerificationResult(
    val status: String,
    val confirmedOnServer: Boolean,
    val fetchLatencyMs: Long,
    val matchedSummary: String,
    val rawRowsCount: Int,
    val message: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("status", status)
        put("confirmedOnServer", confirmedOnServer)
        put("fetchLatencyMs", fetchLatencyMs)
        put("matchedSummary", matchedSummary)
        put("rawRowsCount", rawRowsCount)
        put("message", message)
    }
}

data class ParsedReservationRow(
    val date: String,
    val rowText: String,
    val courtTimes: Map<String, List<String>>,
    val hasCancelLink: Boolean
)

/**
 * Shared HTTP client unifying all reservation network operations under the active
 * ServerEndpointConfig and HttpCharsetDecoder instead of hardcoded URLs/charsets.
 */
class DbgtaHttpClient(
    private val allowLoopbackHttp: Boolean = false
) {

    fun login(endpoints: ServerEndpointConfig, userId: String, userPw: String): LoginResult {
        if (userId.isBlank() || userPw.isBlank()) {
            return LoginResult(false, message = "아이디와 비밀번호가 필요합니다.")
        }
        return try {
            var php = ""
            var uniq = ""

            val initConn = openConnection(endpoints.loginPageUrl(), "GET")
            initConn.instanceFollowRedirects = true
            initConn.responseCode
            extractCookies(initConn.headerFields, php, uniq).let {
                php = it.first
                uniq = it.second
            }
            initConn.disconnect()

            val postConn = openConnection(endpoints.loginCheckUrl(), "POST").apply {
                instanceFollowRedirects = false
                doOutput = true
                setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                setRequestProperty("Referer", endpoints.loginPageUrl())
                if (php.isNotEmpty() || uniq.isNotEmpty()) {
                    setRequestProperty("Cookie", buildCookieHeader(php, uniq))
                }
            }
            val encodedId = URLEncoder.encode(userId, "EUC-KR")
            val encodedPw = URLEncoder.encode(userPw, "EUC-KR")
            val formBody = "id=$encodedId&passwd=$encodedPw&prev="
            OutputStreamWriter(postConn.outputStream, HttpCharsetDecoder.LEGACY_KOREAN_CHARSET).use {
                it.write(formBody)
                it.flush()
            }

            val postCode = postConn.responseCode
            extractCookies(postConn.headerFields, php, uniq).let {
                php = it.first
                uniq = it.second
            }
            val postBody = readResponseBody(postConn, postCode)
            postConn.disconnect()

            if (postBody.contains("일치하지") ||
                postBody.contains("alert(") && postBody.contains("비밀번호") ||
                postBody.contains("history.go(-1)") ||
                postBody.contains("history.back")
            ) {
                return LoginResult(false, message = "회원 정보가 일치하지 않습니다. (아이디/비밀번호 확인)")
            }

            val verifyConn = openConnection(endpoints.indexPageUrl(), "GET").apply {
                instanceFollowRedirects = true
                setRequestProperty("Referer", endpoints.loginPageUrl())
                if (php.isNotEmpty() || uniq.isNotEmpty()) {
                    setRequestProperty("Cookie", buildCookieHeader(php, uniq))
                }
            }
            val verifyCode = verifyConn.responseCode
            extractCookies(verifyConn.headerFields, php, uniq).let {
                php = it.first
                uniq = it.second
            }
            val verifyBody = readResponseBody(verifyConn, verifyCode)
            verifyConn.disconnect()

            val loggedIn = verifyBody.contains("logout.php") || verifyBody.contains("uniq_id=")
            if (loggedIn && php.isNotEmpty()) {
                LoginResult(true, php, uniq, "로그인 성공")
            } else {
                LoginResult(false, message = "로그인 실패: 세션을 확인할 수 없습니다.")
            }
        } catch (e: Exception) {
            LoginResult(false, message = e.message ?: "네트워크 연결 오류")
        }
    }

    fun fetchReservations(
        endpoints: ServerEndpointConfig,
        phpsessid: String,
        uniqid: String
    ): FetchResult {
        if (phpsessid.isBlank()) {
            return FetchResult(false, -1, message = "세션 쿠키(PHPSESSID)가 비어 있습니다.")
        }
        return try {
            var currentUrl = endpoints.reservationListUrl()
            var hops = 0
            var code: Int
            var html: String

            while (true) {
                val conn = openConnection(currentUrl, "GET").apply {
                    instanceFollowRedirects = false
                    setRequestProperty("Referer", endpoints.mobileRootUrl())
                    setRequestProperty("Cookie", buildCookieHeader(phpsessid, uniqid))
                }
                code = conn.responseCode
                if (code in 300..399 && hops < 3) {
                    val loc = conn.getHeaderField("Location") ?: conn.getHeaderField("location")
                    conn.disconnect()
                    if (loc.isNullOrBlank()) {
                        return FetchResult(false, code, message = "리다이렉트 경로가 비어 있습니다.")
                    }
                    currentUrl = endpoints.resolveSameHostPath(loc, requireHttps = !allowLoopbackHttp)
                    hops++
                    continue
                }
                html = readResponseBody(conn, code)
                conn.disconnect()
                break
            }

            if (code in 200..299) {
                FetchResult(true, code, html, "조회 완료")
            } else {
                FetchResult(false, code, message = "HTTP $code")
            }
        } catch (e: Exception) {
            FetchResult(false, -1, message = e.message ?: "네트워크 오류")
        }
    }

    fun cancelReservation(
        endpoints: ServerEndpointConfig,
        deleteUrlPath: String,
        phpsessid: String,
        uniqid: String
    ): CancelResult {
        if (phpsessid.isBlank()) {
            return CancelResult(false, -1, "세션 쿠키(PHPSESSID)가 없습니다.")
        }
        return try {
            val safeTargetUrl = endpoints.resolveSameHostPath(
                deleteUrlPath,
                requireHttps = !allowLoopbackHttp
            )
            val conn = openConnection(safeTargetUrl, "GET").apply {
                instanceFollowRedirects = false
                setRequestProperty("Referer", endpoints.reservationListUrl())
                setRequestProperty("Cookie", buildCookieHeader(phpsessid, uniqid))
            }
            val code = conn.responseCode
            val body = readResponseBody(conn, code)
            conn.disconnect()

            if (code !in 200..399) {
                return CancelResult(false, code, "HTTP $code")
            }
            val failureReason = detectServerFailure(body)
            if (failureReason != null) {
                CancelResult(false, code, failureReason)
            } else {
                CancelResult(true, code, "취소 요청 완료")
            }
        } catch (e: Exception) {
            CancelResult(false, -1, e.message ?: "네트워크 오류")
        }
    }

    fun sendReservation(
        targetUrl: String,
        refererUrl: String,
        originUrl: String,
        phpsessid: String,
        uniqid: String,
        courtNumber: String,
        dateStr: String,
        time1: String,
        time2: String,
        useMultipart: Boolean = true
    ): ReservationSendResult {
        if (phpsessid.isBlank()) {
            return ReservationSendResult(false, -1, "세션 쿠키(PHPSESSID)가 없습니다.")
        }
        val boundary = if (useMultipart) {
            "----TecoFormBoundary${UUID.randomUUID().toString().replace("-", "")}"
        } else {
            ""
        }
        val payloadBytes = try {
            if (useMultipart) {
                buildReservationMultipartBody(boundary, courtNumber, dateStr, time1, time2)
            } else {
                buildReservationPostBody(courtNumber, dateStr, time1, time2)
                    .toByteArray(StandardCharsets.UTF_8)
            }
        } catch (e: Exception) {
            return ReservationSendResult(false, -1, e.message ?: "날짜/시간 형식 오류")
        }

        val requestStartedMs = System.currentTimeMillis()
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(targetUrl, allowLoopbackHttp)
            val conn = openConnection(safeUrl, "POST").apply {
                instanceFollowRedirects = false
                doOutput = true
                setFixedLengthStreamingMode(payloadBytes.size)
                setRequestProperty("Referer", refererUrl)
                setRequestProperty("Origin", originUrl)
                setRequestProperty("Cookie", buildCookieHeader(phpsessid, uniqid))
                setRequestProperty(
                    "Content-Type",
                    if (useMultipart) {
                        "multipart/form-data; boundary=$boundary"
                    } else {
                        "application/x-www-form-urlencoded; charset=UTF-8"
                    }
                )
            }
            conn.outputStream.use {
                it.write(payloadBytes)
                it.flush()
            }

            val code = conn.responseCode
            val redirectLocation = if (code in 300..399) {
                conn.getHeaderField("Location") ?: conn.getHeaderField("location") ?: ""
            } else {
                ""
            }
            val body = readResponseBody(conn, code)
            conn.disconnect()
            val elapsedMs = (System.currentTimeMillis() - requestStartedMs).coerceAtLeast(1L)

            if (code !in 200..399) {
                return ReservationSendResult(false, code, "HTTP $code (${elapsedMs}ms)", latencyMs = elapsedMs)
            }
            if (redirectLocation.contains("login", ignoreCase = true) ||
                body.contains("login_check.php", ignoreCase = true) ||
                body.contains("name=\"passwd\"", ignoreCase = true)
            ) {
                return ReservationSendResult(
                    isSuccess = false,
                    statusCode = code,
                    message = "세션 만료 (로그인 필요)",
                    isSessionExpired = true,
                    latencyMs = elapsedMs
                )
            }

            val failure = analyzeServerFailure(body)
            if (failure != null) {
                return ReservationSendResult(
                    isSuccess = false,
                    statusCode = code,
                    message = failure.message,
                    isSessionExpired = failure.isSessionExpired,
                    latencyMs = elapsedMs,
                    isSlotUnavailable = failure.isSlotUnavailable,
                    isEarlyWindow = failure.isEarlyWindow,
                    isPermanentReject = failure.isPermanentReject
                )
            }

            val alertMsg = extractJsAlert(body)
            val okMsg = when {
                !alertMsg.isNullOrBlank() -> alertMsg
                redirectLocation.isNotBlank() -> "리다이렉트 ($code -> ${redirectLocation.substringAfterLast('/')})"
                code == 200 -> "서버 200 응답 (실조회 확인 대기)"
                else -> "서버 응답 ($code)"
            }
            ReservationSendResult(true, code, okMsg, latencyMs = elapsedMs)
        } catch (e: Exception) {
            ReservationSendResult(
                isSuccess = false,
                statusCode = -1,
                message = e.message ?: "네트워크 오류",
                latencyMs = (System.currentTimeMillis() - requestStartedMs).coerceAtLeast(1L)
            )
        }
    }

    /**
     * Executes a reservation POST and automatically performs at most one Vault-backed
     * re-login + immediate retry if the session is missing or reported as expired.
     */
    fun sendReservationWithAutoRelogin(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        targetUrl: String,
        originUrl: String,
        courtNumber: String,
        dateStr: String,
        time1: String,
        time2: String,
        fallbackUserId: String = "",
        fallbackPhp: String = "",
        fallbackUniq: String = "",
        allowRelogin: Boolean = true,
        claimReloginBudget: () -> Boolean = { true }
    ): ReservationSendResult {
        val secrets = vault.getCredentials(accountId)
        var php = secrets?.phpsessid?.ifBlank { null } ?: fallbackPhp
        var uniq = secrets?.uniqid?.ifBlank { null } ?: fallbackUniq
        val loginId = secrets?.userId?.ifBlank { null } ?: fallbackUserId
        val loginPw = secrets?.userPw.orEmpty()
        val refererUrl = buildScheduleReferer(endpoints.scheduleUrl, dateStr)

        if (php.isBlank() && allowRelogin && loginId.isNotBlank() && loginPw.isNotBlank() && claimReloginBudget()) {
            val relogin = login(endpoints, loginId, loginPw)
            if (!relogin.success) {
                return ReservationSendResult(false, -1, "세션 없음 · 자동 로그인 실패: ${relogin.message}", isSessionExpired = true)
            }
            php = relogin.phpsessid
            uniq = relogin.uniqid
            vault.updateCookies(accountId, php, uniq)
        }

        val firstRes = sendReservation(
            targetUrl = targetUrl,
            refererUrl = refererUrl,
            originUrl = originUrl,
            phpsessid = php,
            uniqid = uniq,
            courtNumber = courtNumber,
            dateStr = dateStr,
            time1 = time1,
            time2 = time2
        )

        if (!firstRes.isSuccess && firstRes.isSessionExpired && allowRelogin && loginId.isNotBlank() && loginPw.isNotBlank() && claimReloginBudget()) {
            val relogin = login(endpoints, loginId, loginPw)
            if (!relogin.success) {
                return ReservationSendResult(
                    false,
                    firstRes.statusCode,
                    "${firstRes.message} (자동 재로그인 실패: ${relogin.message})",
                    isSessionExpired = true
                )
            }
            vault.updateCookies(accountId, relogin.phpsessid, relogin.uniqid)
            return sendReservation(
                targetUrl = targetUrl,
                refererUrl = refererUrl,
                originUrl = originUrl,
                phpsessid = relogin.phpsessid,
                uniqid = relogin.uniqid,
                courtNumber = courtNumber,
                dateStr = dateStr,
                time1 = time1,
                time2 = time2
            )
        }
        return firstRes
    }

    fun warmUpConnection(endpoints: ServerEndpointConfig): PingResult = ping(endpoints)

    /**
     * Checks whether the account's PHP session is still active on the server or proactively
     * refreshes stale/expired cookies via Vault auto-login before the reservation window opens.
     */
    fun verifyOrRefreshSession(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        fallbackUserId: String = "",
        nowMs: Long = System.currentTimeMillis(),
        maxSessionAgeMs: Long = 15 * 60_000L
    ): Boolean {
        val secrets = vault.getCredentials(accountId)
        val php = secrets?.phpsessid?.trim().orEmpty()
        val uniq = secrets?.uniqid?.trim().orEmpty()
        val loginId = secrets?.userId?.ifBlank { null } ?: fallbackUserId
        val loginPw = secrets?.userPw.orEmpty()

        val staleByAge = secrets == null ||
            secrets.updatedAt <= 0L ||
            (nowMs - secrets.updatedAt) >= maxSessionAgeMs

        if (php.isNotEmpty() && !staleByAge && checkSessionActive(endpoints, php, uniq)) {
            return true
        }

        if (loginId.isNotBlank() && loginPw.isNotBlank()) {
            val relogin = login(endpoints, loginId, loginPw)
            if (relogin.success) {
                vault.updateCookies(accountId, relogin.phpsessid, relogin.uniqid)
                return true
            }
            return false
        }

        return php.isNotEmpty() && checkSessionActive(endpoints, php, uniq)
    }

    private fun checkSessionActive(
        endpoints: ServerEndpointConfig,
        phpsessid: String,
        uniqid: String
    ): Boolean {
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(endpoints.indexPageUrl(), allowLoopbackHttp)
            val conn = openConnection(safeUrl, "GET").apply {
                instanceFollowRedirects = true
                connectTimeout = 4500
                readTimeout = 4500
                setRequestProperty("Referer", endpoints.mobileRootUrl())
                setRequestProperty("Cookie", buildCookieHeader(phpsessid, uniqid))
            }
            val code = conn.responseCode
            val body = readResponseBody(conn, code)
            conn.disconnect()
            code in 200..299 && (body.contains("logout.php") || body.contains("uniq_id="))
        } catch (_: Exception) {
            false
        }
    }

    fun ping(endpoints: ServerEndpointConfig): PingResult = pingSample(endpoints)

    private fun pingSample(
        endpoints: ServerEndpointConfig,
        nowProvider: () -> Long = { System.currentTimeMillis() }
    ): PingResult {
        val target = endpoints.scheduleUrl
        val started = nowProvider()
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(target, allowLoopbackHttp)
            val conn = openConnection(safeUrl, "GET").apply {
                connectTimeout = 4500
                readTimeout = 4500
                instanceFollowRedirects = false
            }
            val code = conn.responseCode
            val finished = nowProvider()
            val latency = (finished - started).coerceAtLeast(1L)
            val serverDate = conn.getHeaderFieldDate("Date", 0L)
            conn.disconnect()

            val midpointLocal = started + (latency / 2L)
            val skew = if (serverDate > 0L) (serverDate + 500L) - midpointLocal else 0L
            val ok = code in 200..405
            PingResult(
                success = ok,
                baseUrl = endpoints.baseUrl,
                statusCode = code,
                latencyMs = latency,
                serverDateEpochMs = serverDate,
                clockSkewMs = skew,
                clockUncertaintyMs = 500L + (latency / 2L),
                message = if (ok) {
                    val skewInfo = if (serverDate > 0L) ", 서버 시차 ${skew}ms (±${500L + latency / 2L}ms)" else ""
                    "HTTP $code (${latency}ms$skewInfo)"
                } else {
                    "응답 오류 (HTTP $code, ${latency}ms)"
                }
            )
        } catch (e: Exception) {
            PingResult(
                success = false,
                baseUrl = endpoints.baseUrl,
                statusCode = -1,
                latencyMs = (nowProvider() - started).coerceAtLeast(1L),
                serverDateEpochMs = 0L,
                clockSkewMs = 0L,
                clockUncertaintyMs = 500L,
                message = e.message ?: "네트워크 연결 실패"
            )
        }
    }

    /**
     * Samples the HTTP Date header across up to [maxSamples] fast probes to locate
     * the exact millisecond boundary where server seconds flip (reducing 1s quantization
     * error from ±500ms down to ~±35-80ms).
     */
    fun calibrateServerClock(
        endpoints: ServerEndpointConfig,
        maxSamples: Int = 8,
        sampleDelayMs: Long = 140L,
        sleeper: (Long) -> Unit = { ms -> Thread.sleep(ms) },
        nowProvider: () -> Long = { System.currentTimeMillis() }
    ): PingResult {
        val safeMax = maxSamples.coerceIn(1, 12)
        val first = pingSample(endpoints, nowProvider)
        if (!first.success || first.serverDateEpochMs <= 0L || safeMax == 1) {
            return first
        }

        val latencies = mutableListOf(first.latencyMs)
        var prevDate = first.serverDateEpochMs
        var prevMid = first.serverDateEpochMs - first.clockSkewMs + 500L
        val firstMid = prevMid
        var lastSameDateMid = prevMid
        var lastPing = first

        for (i in 2..safeMax) {
            if (sampleDelayMs > 0L) {
                runCatching { sleeper(sampleDelayMs) }
            }
            val sample = pingSample(endpoints, nowProvider)
            lastPing = sample
            if (!sample.success || sample.serverDateEpochMs <= 0L) continue
            latencies.add(sample.latencyMs)
            val sampleMid = sample.serverDateEpochMs - sample.clockSkewMs + 500L

            if (sample.serverDateEpochMs > prevDate) {
                val boundaryLocalMs = (prevMid + sampleMid) / 2L
                val halfWindow = ((sampleMid - prevMid) / 2L).coerceAtLeast(10L)
                val medianLat = latencies.sorted()[latencies.size / 2]
                val uncertainty = (halfWindow + (medianLat / 4L)).coerceAtMost(500L)
                val exactSkew = sample.serverDateEpochMs - boundaryLocalMs
                return PingResult(
                    success = true,
                    baseUrl = endpoints.baseUrl,
                    statusCode = sample.statusCode,
                    latencyMs = medianLat,
                    serverDateEpochMs = sample.serverDateEpochMs,
                    clockSkewMs = exactSkew,
                    clockUncertaintyMs = uncertainty,
                    message = "정밀 초경계 교정 완료: ${exactSkew}ms (±${uncertainty}ms, RTT ${medianLat}ms)"
                )
            }
            prevDate = sample.serverDateEpochMs
            prevMid = sampleMid
            lastSameDateMid = sampleMid
        }

        val span = (lastSameDateMid - firstMid).coerceIn(0L, 950L)
        val narrowedUncertainty = ((1000L - span) / 2L + (latencies.minOrNull() ?: 50L) / 2L).coerceIn(40L, 500L)
        val midpointWindow = (firstMid + lastSameDateMid) / 2L
        val narrowedSkew = (first.serverDateEpochMs + 500L) - midpointWindow
        val medianLat = latencies.sorted()[latencies.size / 2]
        return PingResult(
            success = lastPing.success,
            baseUrl = endpoints.baseUrl,
            statusCode = lastPing.statusCode,
            latencyMs = medianLat,
            serverDateEpochMs = first.serverDateEpochMs,
            clockSkewMs = narrowedSkew,
            clockUncertaintyMs = narrowedUncertainty,
            message = "서버 시차 ${narrowedSkew}ms (±${narrowedUncertainty}ms, RTT ${medianLat}ms)"
        )
    }

    /**
     * Fetches the live dbgta schedule form page for a specific date and parses open
     * court+time checkboxes vs taken/disabled slots.
     */
    fun fetchDateSlotAvailability(
        endpoints: ServerEndpointConfig,
        dateStr: String
    ): AvailableSlotsResult {
        val started = System.currentTimeMillis()
        val url = buildScheduleReferer(endpoints.scheduleUrl, dateStr).trimEnd('&')
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(url, allowLoopbackHttp)
            val conn = openConnection(safeUrl, "GET").apply {
                connectTimeout = 5000
                readTimeout = 5000
                instanceFollowRedirects = true
                setRequestProperty("Referer", endpoints.mobileRootUrl())
            }
            val code = conn.responseCode
            val html = readResponseBody(conn, code)
            conn.disconnect()
            val latency = (System.currentTimeMillis() - started).coerceAtLeast(1L)
            if (code !in 200..299) {
                return AvailableSlotsResult(false, dateStr, "ERROR", emptyMap(), 0, latency, "HTTP $code")
            }
            parseScheduleAvailability(html, dateStr, latency)
        } catch (e: Exception) {
            AvailableSlotsResult(
                false,
                dateStr,
                "ERROR",
                emptyMap(),
                0,
                (System.currentTimeMillis() - started).coerceAtLeast(1L),
                e.message ?: "조회 실패"
            )
        }
    }

    /**
     * Verifies against /m/sub01_07_02.html whether the target date/court/time reservation
     * actually landed in the server database after POST submission.
     */
    fun verifyBookingOnServer(
        endpoints: ServerEndpointConfig,
        phpsessid: String,
        uniqid: String,
        targetDateStr: String,
        targetCourt: String,
        targetTime1: String,
        targetTime2: String
    ): BookingVerificationResult {
        if (phpsessid.isBlank()) {
            return BookingVerificationResult("UNVERIFIED", false, 0L, "", 0, "세션 쿠키 없음")
        }
        val started = System.currentTimeMillis()
        val fetchRes = fetchReservations(endpoints, phpsessid, uniqid)
        val latency = (System.currentTimeMillis() - started).coerceAtLeast(1L)
        if (!fetchRes.success) {
            return BookingVerificationResult("UNVERIFIED", false, latency, "", 0, fetchRes.message)
        }
        val html = fetchRes.html
        if (html.contains("로그인 후") || html.contains("login_check.php")) {
            return BookingVerificationResult("UNVERIFIED", false, latency, "", 0, "실조회 세션 만료")
        }
        if (html.contains("예약 내역이 없습니다") ||
            html.contains("등록된 예약이 없습니다") ||
            html.contains("등록된 예약 내역이 없습니다") ||
            html.contains("조회된 내역이 없습니다")
        ) {
            return BookingVerificationResult("UNCONFIRMED", false, latency, "", 0, "예약 목록에 미등재 (예약 내역 없음)")
        }

        val rows = parseReservationRowsFromHtml(html)
        val matched = rows.firstOrNull { row ->
            matchesBookingRow(row, targetDateStr, targetCourt, targetTime1, targetTime2)
        }
        if (matched != null) {
            val summary = "${matched.date} · ${matched.rowText}".take(120)
            return BookingVerificationResult("CONFIRMED", true, latency, summary, rows.size, "실서버 예약 확정 확인 (${latency}ms)")
        }
        return BookingVerificationResult(
            status = "UNCONFIRMED",
            confirmedOnServer = false,
            fetchLatencyMs = latency,
            matchedSummary = "",
            rawRowsCount = rows.size,
            message = "예약확인 목록(${rows.size}건)에서 해당 내역 미확인"
        )
    }

    private fun openConnection(urlStr: String, method: String): HttpURLConnection {
        val conn = URL(urlStr).openConnection() as HttpURLConnection
        conn.requestMethod = method
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.setRequestProperty("User-Agent", USER_AGENT)
        conn.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        conn.setRequestProperty("Accept-Language", "ko-KR,ko;q=0.9,en-US;q=0.8")
        conn.setRequestProperty("Connection", "keep-alive")
        return conn
    }

    private fun readResponseBody(conn: HttpURLConnection, statusCode: Int): String {
        val stream = if (statusCode < 400) conn.inputStream else conn.errorStream
        val bytes = stream?.use { BufferedInputStream(it).readBytes() } ?: ByteArray(0)
        return HttpCharsetDecoder.decode(bytes, conn.contentType)
    }

    companion object {
        const val USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0"

        private val PHPSESSID_REGEX = Regex("PHPSESSID=([^;\\s,]+)")
        private val UNIQ_ID_REGEX = Regex("uniq_id=([^;\\s,]+)")
        private val JS_ALERT_REGEX = Regex("""alert\s*\(\s*(['"])(.*?)\1\s*\)""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))

        fun buildCookieHeader(phpsessid: String, uniqid: String): String = buildString {
            val cleanPhp = phpsessid.trim()
            val cleanUniq = uniqid.trim()
            if (cleanPhp.isNotEmpty()) {
                append("PHPSESSID=").append(cleanPhp)
            }
            if (cleanUniq.isNotEmpty()) {
                if (isNotEmpty()) append("; ")
                append("uniq_id=").append(cleanUniq)
            }
        }

        fun extractCookies(
            headers: Map<String?, List<String>>,
            currentPhp: String,
            currentUniq: String
        ): Pair<String, String> {
            var php = currentPhp
            var uniq = currentUniq
            for ((key, values) in headers) {
                if (key != null && key.equals("Set-Cookie", ignoreCase = true)) {
                    for (cookie in values) {
                        PHPSESSID_REGEX.find(cookie)?.groupValues?.getOrNull(1)?.let { php = it }
                        UNIQ_ID_REGEX.find(cookie)?.groupValues?.getOrNull(1)?.let { uniq = it }
                    }
                }
            }
            return php to uniq
        }

        data class ServerFailureAnalysis(
            val message: String,
            val isSessionExpired: Boolean,
            val isSlotUnavailable: Boolean = false,
            val isEarlyWindow: Boolean = false,
            val isPermanentReject: Boolean = false
        )

        fun extractJsAlert(responseBody: String): String? {
            val raw = JS_ALERT_REGEX.find(responseBody)?.groupValues?.getOrNull(2)?.trim() ?: return null
            return raw.replace("\\n", " ").replace(Regex("\\s+"), " ").ifBlank { null }
        }

        fun analyzeServerFailure(responseBody: String): ServerFailureAnalysis? {
            if (responseBody.isBlank()) return null
            val alertText = extractJsAlert(responseBody)
            val inspectTarget = alertText ?: responseBody

            val sessionKeywords = listOf("일치하지", "로그인 후 이용", "로그인 후 사용", "로그인이 필요", "로그인을", "로그인 하", "세션 만료", "세션이 만료")
            if (sessionKeywords.any { inspectTarget.contains(it) }) {
                return ServerFailureAnalysis(
                    message = alertText ?: "세션 만료 또는 로그인 필요",
                    isSessionExpired = true
                )
            }

            val rejectKeywords = listOf(
                "올바르지 않은", "잘못된 접근", "권한이 없",
                "이미 예약", "마감", "할수없습니다", "불가",
                "초과", "중복", "신청 기간", "가능한 시간이 아니", "예약 기간이",
                "도봉구민", "날짜를 선택", "시간을 선택", "실패", "오류", "준비중"
            )
            if (rejectKeywords.any { inspectTarget.contains(it) }) {
                val slotTaken = inspectTarget.contains("이미 예약") || inspectTarget.contains("마감")
                val earlyWindow = inspectTarget.contains("신청 기간") ||
                    inspectTarget.contains("가능한 시간이 아니") ||
                    inspectTarget.contains("예약 기간이") ||
                    inspectTarget.contains("준비중")
                val permanent = inspectTarget.contains("도봉구민") ||
                    inspectTarget.contains("중복") ||
                    inspectTarget.contains("7일") ||
                    inspectTarget.contains("2시간 이상") ||
                    inspectTarget.contains("초과")
                return ServerFailureAnalysis(
                    message = alertText ?: when {
                        slotTaken -> "이미 예약되었거나 마감됨"
                        earlyWindow -> "예약 오픈 전 또는 신청 가능 시간 외"
                        else -> "서버 거부 또는 예약 불가"
                    },
                    isSessionExpired = false,
                    isSlotUnavailable = slotTaken,
                    isEarlyWindow = earlyWindow,
                    isPermanentReject = permanent
                )
            }
            return null
        }

        private val SCHEDULE_FORM_REGEX = Regex("<form[^>]*name=[\"']?frm[\"']?[\\s\\S]*?</form>", RegexOption.IGNORE_CASE)
        private val CHECKBOX_INPUT_REGEX = Regex("<input[^>]+name=[\"']?c([1-4])_t1[\"']?[^>]*>", RegexOption.IGNORE_CASE)
        private val INPUT_VALUE_REGEX = Regex("value=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE)
        private val HTML_TAG_REGEX = Regex("<[^>]+>")
        private val TR_REGEX = Regex("<tr[^>]*>([\\s\\S]*?)</tr>", RegexOption.IGNORE_CASE)
        private val TD_REGEX = Regex("<t[dh][^>]*>([\\s\\S]*?)</t[dh]>", RegexOption.IGNORE_CASE)
        private val DATE_TOKEN_REGEX = Regex("(\\d{4})[-./](\\d{1,2})[-./](\\d{1,2})")
        private val TIME_RANGE_REGEX = Regex("(\\d{2})\\s*(?::\\d{2})?\\s*[~-]\\s*(\\d{2})(?::\\d{2})?")

        fun normalizeSlotRange(rawTime: String): String {
            val m = TIME_RANGE_REGEX.find(rawTime) ?: return rawTime.trim()
            return "${m.groupValues[1]} ~ ${m.groupValues[2]}"
        }

        fun normalizeDateYmd(rawDate: String): String {
            val m = DATE_TOKEN_REGEX.find(rawDate) ?: return rawDate.trim()
            return String.format(
                "%s-%02d-%02d",
                m.groupValues[1],
                m.groupValues[2].toIntOrNull() ?: 1,
                m.groupValues[3].toIntOrNull() ?: 1
            )
        }

        fun parseScheduleAvailability(
            html: String,
            dateStr: String,
            latencyMs: Long = 0L
        ): AvailableSlotsResult {
            val formMatch = SCHEDULE_FORM_REGEX.find(html)
            if (formMatch == null) {
                val status = when {
                    html.contains("준비중") -> "PREPARING"
                    html.contains("예약") && html.contains("종료") -> "CLOSED"
                    else -> "CLOSED"
                }
                val msg = if (status == "PREPARING") "아직 오픈되지 않은 날짜입니다 (준비중)" else "예약 가능한 폼이 없습니다"
                return AvailableSlotsResult(true, dateStr, status, emptyMap(), 0, latencyMs, msg)
            }

            val formHtml = formMatch.value
            val available = linkedMapOf(
                "1코트" to mutableListOf<String>(),
                "2코트" to mutableListOf(),
                "3코트" to mutableListOf(),
                "4코트" to mutableListOf()
            )
            for (m in CHECKBOX_INPUT_REGEX.findAll(formHtml)) {
                val tag = m.value
                if (tag.contains("disabled", ignoreCase = true)) continue
                val courtNum = m.groupValues[1]
                val valMatch = INPUT_VALUE_REGEX.find(tag) ?: continue
                val slotVal = normalizeSlotRange(valMatch.groupValues[1])
                available["${courtNum}코트"]?.let { list ->
                    if (!list.contains(slotVal)) list.add(slotVal)
                }
            }
            val takenCount = Regex("class=[\"']schedule_check[\"']", RegexOption.IGNORE_CASE)
                .findAll(formHtml)
                .count()
            val totalOpen = available.values.sumOf { it.size }
            val dateStatus = if (totalOpen > 0) "OPEN" else "FULL"
            return AvailableSlotsResult(
                success = true,
                dateStr = dateStr,
                dateStatus = dateStatus,
                availableByCourt = available,
                takenCount = takenCount,
                latencyMs = latencyMs,
                message = "예약 가능 슬롯 ${totalOpen}개 (${latencyMs}ms)"
            )
        }

        fun parseReservationRowsFromHtml(html: String): List<ParsedReservationRow> {
            val rows = mutableListOf<ParsedReservationRow>()
            for (tr in TR_REGEX.findAll(html)) {
                val rowHtml = tr.groupValues[1]
                val cells = TD_REGEX.findAll(rowHtml).map { it.groupValues[1] }.toList()
                if (cells.size < 2) continue
                val firstText = HTML_TAG_REGEX.replace(cells[0], " ").replace("&nbsp;", " ").replace(Regex("\\s+"), " ").trim()
                if (!DATE_TOKEN_REGEX.containsMatchIn(firstText)) continue
                val normDate = normalizeDateYmd(firstText)

                val courtTimes = linkedMapOf<String, List<String>>()
                if (cells.size >= 6) {
                    for (cn in 1..4) {
                        val txt = HTML_TAG_REGEX.replace(cells[cn], " ").replace("&nbsp;", " ").trim()
                        val times = TIME_RANGE_REGEX.findAll(txt).map { "${it.groupValues[1]} ~ ${it.groupValues[2]}" }.toList()
                        if (times.isNotEmpty()) {
                            courtTimes["${cn}코트"] = times
                        }
                    }
                } else {
                    val bodyJoined = cells.drop(1).joinToString(" ") {
                        HTML_TAG_REGEX.replace(it, " ").replace("&nbsp;", " ")
                    }
                    val times = TIME_RANGE_REGEX.findAll(bodyJoined).map { "${it.groupValues[1]} ~ ${it.groupValues[2]}" }.toList()
                    val courtMatch = Regex("([1-4])\\s*코트|코트\\s*([1-4])").find(bodyJoined)
                    val detectedCn = courtMatch?.groupValues?.getOrNull(1)?.ifBlank { null }
                        ?: courtMatch?.groupValues?.getOrNull(2)?.ifBlank { null }
                    if (detectedCn != null) {
                        courtTimes["${detectedCn}코트"] = times
                    } else if (times.isNotEmpty()) {
                        courtTimes["ANY"] = times
                    }
                }

                val plainRow = cells.joinToString(" | ") {
                    HTML_TAG_REGEX.replace(it, " ").replace("&nbsp;", " ").replace(Regex("\\s+"), " ").trim()
                }
                val hasCancel = rowHtml.contains("취소") || rowHtml.contains("delete", ignoreCase = true) || rowHtml.contains("del", ignoreCase = true)
                rows.add(ParsedReservationRow(normDate, plainRow, courtTimes, hasCancel))
            }
            return rows
        }

        private val SINGLE_HOUR_REGEX = Regex("^(\\d{1,2})(?:시)?$")

        fun parseStartEndHours(rawSlot: String): Pair<Int, Int>? {
            val rangeMatch = TIME_RANGE_REGEX.find(rawSlot)
            if (rangeMatch != null) {
                val s = rangeMatch.groupValues[1].toIntOrNull() ?: return null
                val e = rangeMatch.groupValues[2].toIntOrNull() ?: return null
                return s to e
            }
            val singleMatch = SINGLE_HOUR_REGEX.find(rawSlot.trim()) ?: return null
            val h = singleMatch.groupValues[1].toIntOrNull() ?: return null
            return h to (h + 1)
        }

        fun matchesBookingRow(
            row: ParsedReservationRow,
            targetDateStr: String,
            targetCourt: String,
            time1: String,
            time2: String
        ): Boolean {
            if (normalizeDateYmd(row.date) != normalizeDateYmd(targetDateStr)) return false
            val courtKey = "${normalizeCourtNumber(targetCourt)}코트"
            val candidateTimes = row.courtTimes[courtKey] ?: row.courtTimes["ANY"]
            if (candidateTimes == null) {
                return row.courtTimes.isEmpty() && (row.rowText.contains(courtKey) || row.rowText.contains(normalizeSlotRange(time1)))
            }
            val wantedTimes = listOf(time1, time2)
                .map { it.trim() }
                .filter { it.isNotEmpty() && it != "선택안함" }
            if (wantedTimes.isEmpty()) return candidateTimes.isNotEmpty()
            return wantedTimes.any outer@{ w ->
                val normW = normalizeSlotRange(w)
                val wSpan = parseStartEndHours(w)
                candidateTimes.any inner@{ c ->
                    if (c == normW) return@inner true
                    val cSpan = parseStartEndHours(c)
                    wSpan != null && cSpan != null &&
                        (cSpan.first == wSpan.first || (cSpan.first <= wSpan.first && wSpan.second <= cSpan.second))
                }
            }
        }

        fun detectServerFailure(responseBody: String): String? =
            analyzeServerFailure(responseBody)?.message

        fun normalizeCourtNumber(rawCourt: String): String {
            val digits = rawCourt.filter { it.isDigit() }
            return if (digits in listOf("1", "2", "3", "4")) digits else "2"
        }

        fun buildReservationFieldList(
            court: String,
            dateStr: String,
            time1: String,
            time2: String
        ): List<Pair<String, String>> {
            val parts = dateStr.trim().split(Regex("[-./]"))
            require(parts.size == 3) { "잘못된 날짜 형식: $dateStr" }
            val y = parts[0].trim()
            val mInt = parts[1].trim().toIntOrNull() ?: throw IllegalArgumentException("잘못된 월: $dateStr")
            val dInt = parts[2].trim().toIntOrNull() ?: throw IllegalArgumentException("잘못된 일: $dateStr")
            val m = String.format("%02d", mInt)
            val d = String.format("%02d", dInt)

            val cn = normalizeCourtNumber(court)
            val times = listOf(time1.trim(), time2.trim())
                .filter { it.isNotEmpty() && it != "선택안함" }
                .distinct()
            require(times.isNotEmpty()) { "최소 1개 이상의 예약 시간대가 필요합니다." }

            // Live dbgta.or.kr/m/sub01_07_01.html chk_num(event) serializes selected court's times with trailing ','
            // into c{cn}_t1_value (leaving other courts empty) alongside repeated checkbox parameters c{cn}_t1=...
            val trailingCommaValue = times.joinToString(",") + ","
            val fields = mutableListOf(
                "ptype" to "list",
                "code" to "schedule",
                "year" to y,
                "month" to m,
                "day_c" to d,
                "c1_t1_value" to if (cn == "1") trailingCommaValue else "",
                "c2_t1_value" to if (cn == "2") trailingCommaValue else "",
                "c3_t1_value" to if (cn == "3") trailingCommaValue else "",
                "c4_t1_value" to if (cn == "4") trailingCommaValue else ""
            )
            times.forEach { t -> fields.add("c${cn}_t1" to t) }
            fields.add("x" to "87")
            fields.add("y" to "30")
            return fields
        }

        fun buildReservationPostBody(
            court: String,
            dateStr: String,
            time1: String,
            time2: String
        ): String = buildReservationFieldList(court, dateStr, time1, time2)
            .joinToString("&") { (key, value) ->
                "$key=${URLEncoder.encode(value, "UTF-8")}"
            }

        fun buildReservationMultipartBody(
            boundary: String,
            court: String,
            dateStr: String,
            time1: String,
            time2: String
        ): ByteArray {
            val fields = buildReservationFieldList(court, dateStr, time1, time2)
            val out = ByteArrayOutputStream()
            for ((name, value) in fields) {
                val part = "--$boundary\r\n" +
                    "Content-Disposition: form-data; name=\"$name\"\r\n\r\n" +
                    "$value\r\n"
                out.write(part.toByteArray(StandardCharsets.UTF_8))
            }
            out.write("--$boundary--\r\n".toByteArray(StandardCharsets.UTF_8))
            return out.toByteArray()
        }

        fun buildScheduleReferer(scheduleUrl: String, dateStr: String): String {
            val parts = dateStr.trim().split(Regex("[-./]"))
            if (parts.size != 3) return scheduleUrl
            val y = parts[0].trim()
            val m = parts[1].trim().toIntOrNull()?.let { String.format("%02d", it) } ?: return scheduleUrl
            val d = parts[2].trim().toIntOrNull()?.let { String.format("%02d", it) } ?: return scheduleUrl
            return "$scheduleUrl?ptype=list&code=schedule&year=$y&month=$m&day_c=$d&"
        }
    }
}
