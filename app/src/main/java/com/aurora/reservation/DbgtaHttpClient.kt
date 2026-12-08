package com.aurora.reservation

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.InputStream
import java.io.OutputStreamWriter
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketException
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLEncoder
import java.net.UnknownHostException
import java.nio.charset.StandardCharsets
import java.security.cert.CertificateException
import java.util.UUID
import javax.net.ssl.SSLException
import javax.net.ssl.SSLHandshakeException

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
    val message: String = "",
    val isSessionExpired: Boolean = false
)

data class CancelResult(
    val success: Boolean,
    val statusCode: Int,
    val message: String = "",
    val isSessionExpired: Boolean = false
)

data class ReservationSendResult(
    val isSuccess: Boolean,
    val statusCode: Int,
    val message: String,
    val isSessionExpired: Boolean = false,
    val latencyMs: Long = 0L,
    val isSlotUnavailable: Boolean = false,
    val isEarlyWindow: Boolean = false,
    val isPermanentReject: Boolean = false,
    val isAmbiguousOutcome: Boolean = false,
    val retryAfterMs: Long = 0L,
    val isRateLimited: Boolean = false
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
    val message: String,
    val matchedSlotsCount: Int = 0,
    val requestedSlotsCount: Int = 0,
    val partialMatch: Boolean = false
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("status", status)
        put("confirmedOnServer", confirmedOnServer)
        put("fetchLatencyMs", fetchLatencyMs)
        put("matchedSummary", matchedSummary)
        put("rawRowsCount", rawRowsCount)
        put("message", message)
        put("matchedSlotsCount", matchedSlotsCount)
        put("requestedSlotsCount", requestedSlotsCount)
        put("partialMatch", partialMatch)
    }
}

data class ParsedReservationRow(
    val date: String,
    val rowText: String,
    val courtTimes: Map<String, List<String>>,
    val hasCancelLink: Boolean,
    val isCancelled: Boolean = false,
    val cancelHref: String? = null
)

data class PreWarmReservationItem(
    val date: String,
    val courtStr: String,
    val status: String,
    val deleteUrl: String? = null,
    val hours: Int = 1
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("date", date)
        put("courtStr", courtStr)
        put("status", status)
        if (!deleteUrl.isNullOrBlank()) put("deleteUrl", deleteUrl) else put("deleteUrl", JSONObject.NULL)
        put("hours", hours)
    }
}

data class PreWarmSessionOutcome(
    val accountId: String,
    val userId: String = "",
    val name: String = "",
    val isTarget: Boolean = false,
    val status: String, // VALID | EXPIRED | DECRYPT_ERROR | MISSING | NETWORK_ERROR
    val refreshed: Boolean = false,
    val decryptError: Boolean = false,
    val hasSession: Boolean = false,
    val hasPassword: Boolean = false,
    val reservationsSynced: Boolean = false,
    val reservations: List<PreWarmReservationItem> = emptyList(),
    val activeBookedDates: List<String> = emptyList(),
    val latencyMs: Long = 0L,
    val message: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("accountId", accountId)
        put("userId", userId)
        put("name", name)
        put("isTarget", isTarget)
        put("status", status)
        put("refreshed", refreshed)
        put("decryptError", decryptError)
        put("hasSession", hasSession)
        put("hasPassword", hasPassword)
        put("reservationsSynced", reservationsSynced)
        put("reservations", JSONArray().apply { reservations.forEach { put(it.toJson()) } })
        put("activeBookedDates", JSONArray().apply { activeBookedDates.forEach { put(it) } })
        put("latencyMs", latencyMs)
        put("message", message)
    }
}

data class SessionProbeOutcome(
    val status: String, // VALID | EXPIRED | MISSING | MALFORMED | NETWORK_ERROR
    val latencyMs: Long = 0L,
    val statusCode: Int = -1,
    val updatedPhp: String = "",
    val updatedUniq: String = "",
    val message: String = ""
)

data class SessionIntegrityReport(
    val accountId: String,
    val status: String, // VALID | EXPIRED | DECRYPT_ERROR | MALFORMED | MISSING | NETWORK_ERROR
    val vaultIntact: Boolean,
    val decryptError: Boolean,
    val tokenFormatValid: Boolean,
    val hasSession: Boolean,
    val hasUniqid: Boolean,
    val hasPassword: Boolean,
    val autoReloginReady: Boolean,
    val serverVerified: Boolean,
    val staleByAge: Boolean,
    val cookieRotated: Boolean,
    val updatedAtMs: Long,
    val latencyMs: Long,
    val maskedSession: String,
    val score: Int,
    val message: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("accountId", accountId)
        put("status", status)
        put("vaultIntact", vaultIntact)
        put("decryptError", decryptError)
        put("tokenFormatValid", tokenFormatValid)
        put("hasSession", hasSession)
        put("hasUniqid", hasUniqid)
        put("hasPassword", hasPassword)
        put("autoReloginReady", autoReloginReady)
        put("serverVerified", serverVerified)
        put("staleByAge", staleByAge)
        put("cookieRotated", cookieRotated)
        put("updatedAtMs", updatedAtMs)
        put("latencyMs", latencyMs)
        put("maskedSession", maskedSession)
        put("score", score)
        put("message", message)
    }
}

/**
 * Shared HTTP client unifying all reservation network operations under the active
 * ServerEndpointConfig and HttpCharsetDecoder instead of hardcoded URLs/charsets.
 */
class DbgtaHttpClient(
    private val allowLoopbackHttp: Boolean = false,
    private val connectTimeoutMs: Int = 8000,
    private val readTimeoutMs: Int = 8000
) {

    fun login(
        endpoints: ServerEndpointConfig,
        userId: String,
        userPw: String,
        onStage: ((String, Int) -> Unit)? = null
    ): LoginResult {
        val cleanId = userId.trim()
        if (cleanId.isBlank() || userPw.isBlank()) {
            return LoginResult(false, message = "아이디와 비밀번호가 필요합니다.")
        }
        return try {
            var php = ""
            var uniq = ""

            onStage?.invoke("CONNECTING", 25)
            withOneStaleSocketRetry { forceClose ->
                val initConn = openConnection(endpoints.loginPageUrl(), "GET", forceClose)
                initConn.instanceFollowRedirects = true
                val initCode = initConn.responseCode
                extractCookies(initConn.headerFields, php, uniq).let {
                    php = it.first
                    uniq = it.second
                }
                initConn.disconnect()
                if (initCode == 403 || initCode >= 500) {
                    return LoginResult(false, message = "로그인 페이지 응답 오류 (${classifyHttpStatusMessage(initCode)})")
                }
            }

            onStage?.invoke("AUTHENTICATING", 60)
            val postConn = openConnection(endpoints.loginCheckUrl(), "POST").apply {
                instanceFollowRedirects = false
                doOutput = true
                setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                setRequestProperty("Referer", endpoints.loginPageUrl())
                if (php.isNotEmpty() || uniq.isNotEmpty()) {
                    setRequestProperty("Cookie", buildCookieHeader(php, uniq))
                }
            }
            val encodedId = URLEncoder.encode(cleanId, "EUC-KR")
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

            if (postCode >= 400) {
                val errAlert = extractJsAlert(postBody)
                return LoginResult(false, message = errAlert ?: classifyHttpStatusMessage(postCode))
            }

            val postAlert = extractJsAlert(postBody)
            if (postBody.contains("일치하지") ||
                (postBody.contains("alert(") && (postBody.contains("비밀번호") || postBody.contains("아이디") || postBody.contains("회원"))) ||
                postBody.contains("history.go(-1)") ||
                postBody.contains("history.back")
            ) {
                return LoginResult(
                    false,
                    message = postAlert ?: "회원 정보가 일치하지 않습니다. (아이디/비밀번호 확인)"
                )
            }

            onStage?.invoke("VERIFYING", 85)
            val loggedIn = php.isNotEmpty() && checkSessionActive(endpoints, php, uniq) { extraPhp, extraUniq ->
                if (extraPhp.isNotEmpty()) php = extraPhp
                if (extraUniq.isNotEmpty()) uniq = extraUniq
            }
            if (loggedIn && php.isNotEmpty()) {
                LoginResult(true, php, uniq, "로그인 성공")
            } else {
                LoginResult(false, message = postAlert ?: "로그인 실패: 세션을 확인할 수 없습니다.")
            }
        } catch (e: Exception) {
            LoginResult(false, message = classifyNetworkException(e, afterBodySent = false))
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
            var code = -1
            var html = ""
            withOneStaleSocketRetry { forceClose ->
                var currentUrl = endpoints.reservationListUrl()
                var hops = 0
                while (true) {
                    val conn = openConnection(currentUrl, "GET", forceClose).apply {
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
                        if (loc.contains("login", ignoreCase = true)) {
                            return FetchResult(false, code, message = "세션 만료 (로그인 필요)", isSessionExpired = true)
                        }
                        currentUrl = endpoints.resolveSameHostPath(loc, requireHttps = !allowLoopbackHttp)
                        hops++
                        continue
                    }
                    html = readResponseBody(conn, code)
                    conn.disconnect()
                    break
                }
            }

            if (code in 200..299) {
                val looksRejected = isLoginRequiredHtml(html) ||
                    html.contains("history.back", ignoreCase = true) ||
                    html.contains("history.go(-1)", ignoreCase = true)
                val parsedRows = parseReservationRowsFromHtml(html)
                val hasExplicitEmpty = html.contains("예약 내역이 없습니다") ||
                    html.contains("예약내역이 없습니다") ||
                    html.contains("등록된 예약이 없습니다") ||
                    html.contains("등록된 예약 내역이 없습니다") ||
                    html.contains("조회된 내역이 없습니다")
                val hasReservationContent = parsedRows.isNotEmpty() ||
                    hasExplicitEmpty ||
                    html.contains("예약 내역") ||
                    html.contains("예약내역") ||
                    html.contains("등록된 예약") ||
                    html.contains("조회된 내역") ||
                    html.contains("schedule_body", ignoreCase = true)
                if (looksRejected && !hasReservationContent) {
                    return FetchResult(false, code, html, extractJsAlert(html) ?: "세션 만료 (로그인 필요)", isSessionExpired = true)
                }
                if (!hasReservationContent && !html.contains("<table", ignoreCase = true)) {
                    return FetchResult(false, code, html, "서버 HTML 구조 변경 또는 비정상 응답")
                }
                FetchResult(true, code, html, "조회 완료")
            } else {
                val expired = (code == 401 || code == 403)
                FetchResult(false, code, html, classifyHttpStatusMessage(code), isSessionExpired = expired)
            }
        } catch (e: Exception) {
            FetchResult(false, -1, message = classifyNetworkException(e, afterBodySent = false))
        }
    }

    fun cancelReservation(
        endpoints: ServerEndpointConfig,
        deleteUrlPath: String,
        phpsessid: String,
        uniqid: String
    ): CancelResult {
        if (phpsessid.isBlank()) {
            return CancelResult(false, -1, "세션 쿠키(PHPSESSID)가 없습니다.", isSessionExpired = true)
        }
        return try {
            var currentUrl = endpoints.resolveSameHostPath(
                deleteUrlPath,
                requireHttps = !allowLoopbackHttp
            )
            var hops = 0
            var code: Int
            var body: String

            while (true) {
                val conn = openConnection(currentUrl, "GET").apply {
                    instanceFollowRedirects = false
                    setRequestProperty("Referer", endpoints.reservationListUrl())
                    setRequestProperty("Cookie", buildCookieHeader(phpsessid, uniqid))
                }
                code = conn.responseCode
                if (code in 300..399) {
                    val loc = conn.getHeaderField("Location") ?: conn.getHeaderField("location") ?: ""
                    body = readResponseBody(conn, code)
                    conn.disconnect()
                    if (loc.contains("login", ignoreCase = true) || isLoginRequiredHtml(body)) {
                        return CancelResult(false, code, extractJsAlert(body) ?: "세션 만료 (로그인 필요)", isSessionExpired = true)
                    }
                    if (loc.isNotBlank() && hops < 2 && body.isBlank()) {
                        currentUrl = endpoints.resolveSameHostPath(loc, requireHttps = !allowLoopbackHttp)
                        hops++
                        continue
                    }
                    break
                }
                body = readResponseBody(conn, code)
                conn.disconnect()
                break
            }

            if (code !in 200..399) {
                val expired = (code == 401 || code == 403)
                return CancelResult(false, code, classifyHttpStatusMessage(code), isSessionExpired = expired)
            }
            if (isLoginRequiredHtml(body)) {
                return CancelResult(false, code, extractJsAlert(body) ?: "세션 만료 (로그인 필요)", isSessionExpired = true)
            }
            val failure = analyzeServerFailure(body)
            if (failure != null) {
                CancelResult(false, code, failure.message, isSessionExpired = failure.isSessionExpired)
            } else {
                CancelResult(true, code, extractJsAlert(body) ?: "취소 요청 완료")
            }
        } catch (e: Exception) {
            CancelResult(false, -1, classifyNetworkException(e, afterBodySent = false))
        }
    }

    private fun reloginAndSave(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String
    ): Pair<String, String>? {
        val canonical = CredentialVault.normalizeAccountId(accountId)
        val secrets = vault.getCredentials(canonical) ?: return null
        val loginId = secrets.userId.trim()
        val loginPw = secrets.userPw
        if (loginId.isBlank() || loginPw.isBlank()) return null
        val relogin = login(endpoints, loginId, loginPw)
        if (!relogin.success) return null
        vault.saveCredentials(
            accountId = canonical,
            userPw = null,
            phpsessid = relogin.phpsessid,
            uniqid = relogin.uniqid,
            userId = loginId
        )
        return relogin.phpsessid to relogin.uniqid
    }

    fun fetchReservationsWithAutoRelogin(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        fallbackPhp: String = "",
        fallbackUniq: String = ""
    ): FetchResult {
        val canonical = CredentialVault.normalizeAccountId(accountId)
        val secrets = vault.getCredentials(canonical)
        var php = secrets?.phpsessid?.ifBlank { null } ?: fallbackPhp
        var uniq = secrets?.uniqid?.ifBlank { null } ?: fallbackUniq
        if (php.isBlank()) {
            val refreshed = reloginAndSave(endpoints, vault, canonical)
                ?: return FetchResult(false, -1, message = "세션 없음 · 로그인 필요", isSessionExpired = true)
            php = refreshed.first
            uniq = refreshed.second
        }
        val first = fetchReservations(endpoints, php, uniq)
        if (!first.success && first.isSessionExpired) {
            val refreshed = reloginAndSave(endpoints, vault, canonical) ?: return first
            return fetchReservations(endpoints, refreshed.first, refreshed.second)
        }
        return first
    }

    fun cancelReservationWithAutoRelogin(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        deleteUrlPath: String,
        fallbackPhp: String = "",
        fallbackUniq: String = ""
    ): CancelResult {
        val canonical = CredentialVault.normalizeAccountId(accountId)
        val secrets = vault.getCredentials(canonical)
        var php = secrets?.phpsessid?.ifBlank { null } ?: fallbackPhp
        var uniq = secrets?.uniqid?.ifBlank { null } ?: fallbackUniq
        if (php.isBlank()) {
            val refreshed = reloginAndSave(endpoints, vault, canonical)
                ?: return CancelResult(false, -1, "세션 없음 · 로그인 필요", isSessionExpired = true)
            php = refreshed.first
            uniq = refreshed.second
        }
        val first = cancelReservation(endpoints, deleteUrlPath, php, uniq)
        if (!first.success && first.isSessionExpired) {
            val refreshed = reloginAndSave(endpoints, vault, canonical) ?: return first
            return cancelReservation(endpoints, deleteUrlPath, refreshed.first, refreshed.second)
        }
        return first
    }

    fun verifyBookingOnServerWithAutoRelogin(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        targetDateStr: String,
        targetCourt: String,
        targetTime1: String,
        targetTime2: String
    ): BookingVerificationResult {
        val canonical = CredentialVault.normalizeAccountId(accountId)
        val secrets = vault.getCredentials(canonical)
        var php = secrets?.phpsessid.orEmpty()
        var uniq = secrets?.uniqid.orEmpty()
        if (php.isBlank()) {
            val refreshed = reloginAndSave(endpoints, vault, canonical)
                ?: return BookingVerificationResult("UNVERIFIED", false, 0L, "", 0, "세션 쿠키 없음")
            php = refreshed.first
            uniq = refreshed.second
        }
        val first = verifyBookingOnServer(endpoints, php, uniq, targetDateStr, targetCourt, targetTime1, targetTime2)
        if (first.status == "UNVERIFIED" && first.message.contains("세션")) {
            val refreshed = reloginAndSave(endpoints, vault, canonical) ?: return first
            return verifyBookingOnServer(endpoints, refreshed.first, refreshed.second, targetDateStr, targetCourt, targetTime1, targetTime2)
        }
        return first
    }

    fun fetchDateSlotAvailabilityWithAutoRelogin(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        dateStr: String
    ): AvailableSlotsResult {
        val canonical = CredentialVault.normalizeAccountId(accountId)
        val secrets = canonical.takeIf { it.isNotBlank() }?.let { vault.getCredentials(it) }
        val php = secrets?.phpsessid.orEmpty()
        val uniq = secrets?.uniqid.orEmpty()
        val first = fetchDateSlotAvailability(endpoints, dateStr, php, uniq)
        if (first.dateStatus == "AUTH_REQUIRED" && canonical.isNotBlank()) {
            val refreshed = reloginAndSave(endpoints, vault, canonical) ?: return first
            return fetchDateSlotAvailability(endpoints, dateStr, refreshed.first, refreshed.second)
        }
        return first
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
                    .toByteArray(HttpCharsetDecoder.LEGACY_KOREAN_CHARSET)
            }
        } catch (e: Exception) {
            return ReservationSendResult(false, -1, e.message ?: "날짜/시간 형식 오류")
        }

        val requestStartedMs = System.currentTimeMillis()
        var requestBodySent = false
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
                        "application/x-www-form-urlencoded; charset=euc-kr"
                    }
                )
            }
            conn.outputStream.use {
                requestBodySent = true
                it.write(payloadBytes)
                it.flush()
            }

            val code = conn.responseCode
            val redirectLocation = if (code in 300..399) {
                conn.getHeaderField("Location") ?: conn.getHeaderField("location") ?: ""
            } else {
                ""
            }
            val retryAfterMs = if (code == 429 || code == 503) {
                parseRetryAfterMs(conn.getHeaderField("Retry-After"))
            } else {
                0L
            }
            val body = readResponseBody(conn, code)
            conn.disconnect()
            val elapsedMs = (System.currentTimeMillis() - requestStartedMs).coerceAtLeast(1L)

            if (code !in 200..399) {
                val ambiguousHttp = code in 500..599
                val expired = (code == 401 || code == 403)
                val rateLimited = (code == 429)
                return ReservationSendResult(
                    isSuccess = false,
                    statusCode = code,
                    message = "${classifyHttpStatusMessage(code)} (${elapsedMs}ms)",
                    isSessionExpired = expired,
                    latencyMs = elapsedMs,
                    isAmbiguousOutcome = ambiguousHttp,
                    retryAfterMs = retryAfterMs,
                    isRateLimited = rateLimited
                )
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
            val elapsedMs = (System.currentTimeMillis() - requestStartedMs).coerceAtLeast(1L)
            val sentToWire = requestBodySent && !isPreSendTransportError(e)
            ReservationSendResult(
                isSuccess = false,
                statusCode = -1,
                message = classifyNetworkException(e, afterBodySent = sentToWire),
                latencyMs = elapsedMs,
                isAmbiguousOutcome = sentToWire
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

        if (!firstRes.isSuccess && firstRes.isSessionExpired && !firstRes.isAmbiguousOutcome && allowRelogin && loginId.isNotBlank() && loginPw.isNotBlank() && claimReloginBudget()) {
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

    fun warmUpConnection(endpoints: ServerEndpointConfig, timeoutMs: Int = 4500): PingResult =
        pingSample(endpoints, timeoutMs = timeoutMs.coerceIn(250, 4500))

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
                vault.saveCredentials(
                    accountId = accountId,
                    userPw = null,
                    phpsessid = relogin.phpsessid,
                    uniqid = relogin.uniqid,
                    userId = loginId
                )
                return true
            }
            return false
        }

        return php.isNotEmpty() && checkSessionActive(endpoints, php, uniq)
    }

    private fun formatPreWarmReservationItems(
        rows: List<ParsedReservationRow>,
        todayYmd: String
    ): Pair<List<PreWarmReservationItem>, List<String>> {
        val items = mutableListOf<PreWarmReservationItem>()
        val activeDates = linkedSetOf<String>()
        for (row in rows) {
            val courtStr = if (row.courtTimes.isNotEmpty()) {
                row.courtTimes.entries.joinToString(", ") { (court, times) ->
                    if (court == "ANY") times.joinToString(", ") else "$court(${times.joinToString(", ")})"
                }
            } else {
                row.rowText
            }
            val parsedHours = row.courtTimes.values.flatten().sumOf { slot ->
                parseStartEndHours(slot)?.let { (s, e) -> (e - s).coerceAtLeast(1) } ?: 1
            }.let { total -> if (total > 0) total else if (row.isCancelled) 0 else 1 }
            val status = when {
                row.isCancelled -> "취소"
                row.hasCancelLink && row.date >= todayYmd -> "예약중"
                row.date < todayYmd -> "이용완료"
                else -> "예약완료"
            }
            if (!row.isCancelled && row.date.isNotBlank() && row.date >= todayYmd &&
                (row.hasCancelLink || status == "예약중" || status == "예약완료" || status == "예약확정")
            ) {
                activeDates.add(row.date)
            }
            items.add(
                PreWarmReservationItem(
                    date = row.date,
                    courtStr = courtStr,
                    status = status,
                    deleteUrl = row.cancelHref,
                    hours = parsedHours
                )
            )
        }
        return items to activeDates.toList()
    }

    /**
     * Full pre-schedule verification and fresh reservation history sync for a single account.
     * Probes live server sessions even for recent tokens, auto-relogins when stale or expired,
     * preserves existing Vault state on transient network failures, and returns parsed bookings.
     */
    fun verifyRefreshAndSyncSession(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        fallbackUserId: String = "",
        displayName: String = "",
        isTarget: Boolean = false,
        nowMs: Long = System.currentTimeMillis(),
        maxSessionAgeMs: Long = 15 * 60_000L,
        syncReservations: Boolean = true
    ): PreWarmSessionOutcome {
        val cleanFallbackUid = fallbackUserId.trim()
        val canonical = CredentialVault.normalizeAccountId(accountId).ifBlank {
            if (cleanFallbackUid.isNotEmpty()) "uid_$cleanFallbackUid" else accountId.trim()
        }
        val uidCanonical = if (cleanFallbackUid.isNotEmpty()) CredentialVault.normalizeAccountId("uid_$cleanFallbackUid") else ""

        val primaryStatus = vault.getStatus(canonical)
        if (primaryStatus.decryptError) {
            return PreWarmSessionOutcome(
                accountId = accountId.ifBlank { canonical },
                userId = cleanFallbackUid,
                name = displayName,
                isTarget = isTarget,
                status = "DECRYPT_ERROR",
                decryptError = true,
                message = primaryStatus.decryptErrorDetail.ifBlank { "Keystore 복호화 오류 — 보안 볼트 복구 필요" }
            )
        }

        val effectiveVaultKey = if (
            vault.getCredentials(canonical) == null &&
            uidCanonical.isNotEmpty() &&
            uidCanonical != canonical &&
            vault.getCredentials(uidCanonical) != null
        ) {
            if (vault.getStatus(uidCanonical).decryptError) {
                return PreWarmSessionOutcome(
                    accountId = accountId.ifBlank { canonical },
                    userId = cleanFallbackUid,
                    name = displayName,
                    isTarget = isTarget,
                    status = "DECRYPT_ERROR",
                    decryptError = true,
                    message = "Keystore 복호화 오류 — 보안 볼트 복구 필요"
                )
            }
            uidCanonical
        } else {
            canonical
        }

        val effectiveStatus = vault.getStatus(effectiveVaultKey)
        val secrets = vault.getCredentials(effectiveVaultKey)
        var php = secrets?.phpsessid?.trim().orEmpty()
        var uniq = secrets?.uniqid?.trim().orEmpty()
        val loginId = secrets?.userId?.trim()?.ifBlank { null } ?: cleanFallbackUid
        val loginPw = secrets?.userPw.orEmpty()
        val autoReloginReady = loginId.isNotBlank() && loginPw.isNotBlank()
        val hasPassword = effectiveStatus.hasPassword || autoReloginReady
        val staleByAge = secrets == null ||
            secrets.updatedAt <= 0L ||
            (nowMs - secrets.updatedAt) >= maxSessionAgeMs

        var refreshed = false
        var verifiedStatus: String
        var totalLatencyMs = 0L
        var statusMessage: String

        if (php.isNotEmpty() && isValidCookieToken(php, minLen = 6)) {
            val probe = probeSessionDetailed(endpoints, php, uniq)
            totalLatencyMs += probe.latencyMs
            when (probe.status) {
                "VALID" -> {
                    val rotated = (probe.updatedPhp.isNotEmpty() && probe.updatedPhp != php) ||
                        (probe.updatedUniq.isNotEmpty() && probe.updatedUniq != uniq)
                    if (rotated) {
                        php = probe.updatedPhp.ifBlank { php }
                        uniq = probe.updatedUniq.ifBlank { uniq }
                        vault.updateCookies(effectiveVaultKey, php, uniq)
                        refreshed = true
                    }
                    if (staleByAge && autoReloginReady) {
                        val relogin = login(endpoints, loginId, loginPw)
                        if (relogin.success) {
                            php = relogin.phpsessid
                            uniq = relogin.uniqid
                            vault.saveCredentials(
                                accountId = effectiveVaultKey,
                                userPw = null,
                                phpsessid = php,
                                uniqid = uniq,
                                userId = loginId
                            )
                            refreshed = true
                            verifiedStatus = "VALID"
                            statusMessage = "선제 재로그인 세션 갱신 완료"
                        } else {
                            verifiedStatus = "VALID"
                            statusMessage = probe.message.ifBlank { "실서버 세션 인증 정상" }
                        }
                    } else {
                        verifiedStatus = "VALID"
                        statusMessage = if (rotated) "실서버 검증 및 쿠키 자동 갱신 완료" else probe.message.ifBlank { "실서버 세션 인증 정상" }
                    }
                }
                "EXPIRED" -> {
                    if (autoReloginReady) {
                        val relogin = login(endpoints, loginId, loginPw)
                        if (relogin.success) {
                            php = relogin.phpsessid
                            uniq = relogin.uniqid
                            vault.saveCredentials(
                                accountId = effectiveVaultKey,
                                userPw = null,
                                phpsessid = php,
                                uniqid = uniq,
                                userId = loginId
                            )
                            refreshed = true
                            verifiedStatus = "VALID"
                            statusMessage = "만료 세션 자동 재로그인 복구 완료"
                        } else {
                            verifiedStatus = "EXPIRED"
                            statusMessage = "만료 세션 재로그인 실패: ${relogin.message}"
                        }
                    } else {
                        verifiedStatus = "EXPIRED"
                        statusMessage = probe.message.ifBlank { "실서버 세션 만료 (비밀번호 미등록)" }
                    }
                }
                "NETWORK_ERROR" -> {
                    verifiedStatus = "NETWORK_ERROR"
                    statusMessage = probe.message.ifBlank { "실서버 통신 불가 · 기존 세션 보존" }
                }
                else -> {
                    if (autoReloginReady) {
                        val relogin = login(endpoints, loginId, loginPw)
                        if (relogin.success) {
                            php = relogin.phpsessid
                            uniq = relogin.uniqid
                            vault.saveCredentials(
                                accountId = effectiveVaultKey,
                                userPw = null,
                                phpsessid = php,
                                uniqid = uniq,
                                userId = loginId
                            )
                            refreshed = true
                            verifiedStatus = "VALID"
                            statusMessage = "세션 재발급 완료"
                        } else {
                            verifiedStatus = "EXPIRED"
                            statusMessage = "재로그인 실패: ${relogin.message}"
                        }
                    } else {
                        verifiedStatus = "EXPIRED"
                        statusMessage = probe.message.ifBlank { "세션 토큰 손상 · 재로그인 필요" }
                    }
                }
            }
        } else if (autoReloginReady) {
            val relogin = login(endpoints, loginId, loginPw)
            if (relogin.success) {
                php = relogin.phpsessid
                uniq = relogin.uniqid
                vault.saveCredentials(
                    accountId = effectiveVaultKey,
                    userPw = null,
                    phpsessid = php,
                    uniqid = uniq,
                    userId = loginId
                )
                refreshed = true
                verifiedStatus = "VALID"
                statusMessage = "자동 로그인으로 새 세션 발급 완료"
            } else {
                verifiedStatus = "EXPIRED"
                statusMessage = "자동 로그인 실패: ${relogin.message}"
            }
        } else {
            verifiedStatus = if (php.isEmpty()) "MISSING" else "EXPIRED"
            statusMessage = if (php.isEmpty()) "세션 쿠키 및 로그인 정보 미등록" else "세션 토큰 손상 · 재로그인 필요"
        }

        if (!syncReservations || verifiedStatus != "VALID") {
            return PreWarmSessionOutcome(
                accountId = accountId.ifBlank { effectiveVaultKey },
                userId = loginId,
                name = displayName,
                isTarget = isTarget,
                status = verifiedStatus,
                refreshed = refreshed,
                decryptError = false,
                hasSession = verifiedStatus == "VALID" || php.isNotEmpty(),
                hasPassword = hasPassword,
                reservationsSynced = false,
                latencyMs = totalLatencyMs,
                message = statusMessage
            )
        }

        val fetchStarted = System.currentTimeMillis()
        var fetchRes = fetchReservations(endpoints, php, uniq)
        if (!fetchRes.success && fetchRes.isSessionExpired && autoReloginReady) {
            val relogin = login(endpoints, loginId, loginPw)
            if (relogin.success) {
                php = relogin.phpsessid
                uniq = relogin.uniqid
                vault.saveCredentials(
                    accountId = effectiveVaultKey,
                    userPw = null,
                    phpsessid = php,
                    uniqid = uniq,
                    userId = loginId
                )
                refreshed = true
                fetchRes = fetchReservations(endpoints, php, uniq)
            } else {
                totalLatencyMs += (System.currentTimeMillis() - fetchStarted).coerceAtLeast(0L)
                return PreWarmSessionOutcome(
                    accountId = accountId.ifBlank { effectiveVaultKey },
                    userId = loginId,
                    name = displayName,
                    isTarget = isTarget,
                    status = "EXPIRED",
                    refreshed = refreshed,
                    decryptError = false,
                    hasSession = true,
                    hasPassword = hasPassword,
                    reservationsSynced = false,
                    latencyMs = totalLatencyMs,
                    message = "예약 조회 중 세션 만료 · 재로그인 실패: ${relogin.message}"
                )
            }
        }
        totalLatencyMs += (System.currentTimeMillis() - fetchStarted).coerceAtLeast(0L)

        if (!fetchRes.success) {
            val finalSt = if (fetchRes.isSessionExpired) "EXPIRED" else "VALID"
            return PreWarmSessionOutcome(
                accountId = accountId.ifBlank { effectiveVaultKey },
                userId = loginId,
                name = displayName,
                isTarget = isTarget,
                status = finalSt,
                refreshed = refreshed,
                decryptError = false,
                hasSession = finalSt == "VALID",
                hasPassword = hasPassword,
                reservationsSynced = false,
                latencyMs = totalLatencyMs,
                message = if (fetchRes.isSessionExpired) fetchRes.message else "$statusMessage · 예약 동기화 보류 (${fetchRes.message})"
            )
        }

        val rows = parseReservationRowsFromHtml(fetchRes.html)
        val (mappedItems, activeDates) = formatPreWarmReservationItems(rows, KstClock.todayYmd(nowMs))
        return PreWarmSessionOutcome(
            accountId = accountId.ifBlank { effectiveVaultKey },
            userId = loginId,
            name = displayName,
            isTarget = isTarget,
            status = "VALID",
            refreshed = refreshed,
            decryptError = false,
            hasSession = true,
            hasPassword = hasPassword,
            reservationsSynced = true,
            reservations = mappedItems,
            activeBookedDates = activeDates,
            latencyMs = totalLatencyMs,
            message = "$statusMessage · 예약 ${mappedItems.size}건 동기화 완료"
        )
    }

    private fun checkSessionActive(
        endpoints: ServerEndpointConfig,
        phpsessid: String,
        uniqid: String,
        onCookiesUpdated: ((String, String) -> Unit)? = null
    ): Boolean {
        val probe = probeSessionDetailed(endpoints, phpsessid, uniqid)
        if (probe.updatedPhp.isNotEmpty() || probe.updatedUniq.isNotEmpty()) {
            onCookiesUpdated?.invoke(probe.updatedPhp.ifBlank { phpsessid }, probe.updatedUniq.ifBlank { uniqid })
        }
        return probe.status == "VALID"
    }

    /**
     * Performs a read-only, non-mutating multi-step authentication check against the target server,
     * distinguishing server-confirmed session expiration from malformed cookies and transport errors.
     */
    fun probeSessionDetailed(
        endpoints: ServerEndpointConfig,
        phpsessid: String,
        uniqid: String
    ): SessionProbeOutcome {
        val cleanPhp = phpsessid.trim()
        val cleanUniq = uniqid.trim()
        if (cleanPhp.isEmpty()) {
            return SessionProbeOutcome("MISSING", message = "저장된 PHPSESSID 토큰이 없습니다.")
        }
        if (!isValidCookieToken(cleanPhp, minLen = 6) || (cleanUniq.isNotEmpty() && !isValidCookieToken(cleanUniq, minLen = 1))) {
            return SessionProbeOutcome("MALFORMED", message = "세션 토큰 형식이 손상되었거나 유효하지 않은 문자가 포함되었습니다.")
        }
        val started = System.currentTimeMillis()
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(endpoints.indexPageUrl(), allowLoopbackHttp)
            val conn = openConnection(safeUrl, "GET").apply {
                instanceFollowRedirects = true
                connectTimeout = 4500
                readTimeout = 4500
                setRequestProperty("Referer", endpoints.mobileRootUrl())
                setRequestProperty("Cookie", buildCookieHeader(cleanPhp, cleanUniq))
            }
            val code = conn.responseCode
            val (nextPhp, nextUniq) = extractCookies(conn.headerFields, cleanPhp, cleanUniq)
            val body = readResponseBody(conn, code)
            conn.disconnect()

            val hasLogoutMarker = body.contains("logout.php", ignoreCase = true) || body.contains("로그아웃")
            if (code in 200..299 && hasLogoutMarker && !isLoginRequiredHtml(body)) {
                val lat = (System.currentTimeMillis() - started).coerceAtLeast(0L)
                return SessionProbeOutcome("VALID", lat, code, nextPhp, nextUniq, "실서버 로그인 세션 활성 확인")
            }

            // Fallback probe against member-only reservation list (/m/sub01_07_02.html)
            val resvUrl = ServerEndpointConfig.normalizeAndValidateUrl(endpoints.reservationListUrl(), allowLoopbackHttp)
            val resvConn = openConnection(resvUrl, "GET").apply {
                instanceFollowRedirects = false
                connectTimeout = 4500
                readTimeout = 4500
                setRequestProperty("Referer", endpoints.mobileRootUrl())
                setRequestProperty("Cookie", buildCookieHeader(nextPhp, nextUniq))
            }
            val resvCode = resvConn.responseCode
            val resvLoc = resvConn.getHeaderField("Location") ?: ""
            val (finalPhp, finalUniq) = extractCookies(resvConn.headerFields, nextPhp, nextUniq)
            val resvBody = readResponseBody(resvConn, resvCode)
            resvConn.disconnect()
            val lat = (System.currentTimeMillis() - started).coerceAtLeast(0L)

            if (resvCode == 401 || resvCode == 403 || (resvCode in 300..399 && resvLoc.contains("login", ignoreCase = true))) {
                return SessionProbeOutcome("EXPIRED", lat, resvCode, finalPhp, finalUniq, "실서버 세션 만료됨 (재로그인 필요)")
            }
            if (resvCode in 500..599) {
                return SessionProbeOutcome("NETWORK_ERROR", lat, resvCode, finalPhp, finalUniq, classifyHttpStatusMessage(resvCode))
            }
            if (resvCode in 200..299 && !isLoginRequiredHtml(resvBody) && !resvBody.contains("history.back", ignoreCase = true)) {
                return SessionProbeOutcome("VALID", lat, resvCode, finalPhp, finalUniq, "실서버 회원 전용 예약 조회 접근 확인")
            }
            SessionProbeOutcome("EXPIRED", lat, resvCode, finalPhp, finalUniq, extractJsAlert(resvBody) ?: "실서버 인증 세션이 만료되었습니다.")
        } catch (e: Exception) {
            val lat = (System.currentTimeMillis() - started).coerceAtLeast(0L)
            SessionProbeOutcome("NETWORK_ERROR", lat, -1, message = classifyNetworkException(e, afterBodySent = false))
        }
    }

    /**
     * Audits Vault Keystore encryption health, cookie format/pairing/TTL, auto-relogin readiness,
     * and live server authentication for a registered account without losing credentials on network errors.
     */
    fun inspectAccountSessionIntegrity(
        endpoints: ServerEndpointConfig,
        vault: CredentialVault,
        accountId: String,
        fallbackPhp: String = "",
        fallbackUniq: String = "",
        probeServer: Boolean = true,
        nowMs: Long = System.currentTimeMillis(),
        staleThresholdMs: Long = 12 * 3600_000L
    ): SessionIntegrityReport {
        val canonical = CredentialVault.normalizeAccountId(accountId).ifBlank { accountId.trim() }
        val status = vault.getStatus(canonical)
        val secrets = if (!status.decryptError) vault.getCredentials(canonical) else null
        val effectivePhp = secrets?.phpsessid?.trim().orEmpty().ifBlank { fallbackPhp.trim() }
        val effectiveUniq = secrets?.uniqid?.trim().orEmpty().ifBlank { fallbackUniq.trim() }
        val hasPassword = status.hasPassword || secrets?.userPw?.isNotBlank() == true
        val autoReloginReady = hasPassword && (secrets?.userId?.isNotBlank() == true)
        val updatedAtMs = secrets?.updatedAt ?: status.updatedAtMs
        val staleByAge = updatedAtMs > 0L && (nowMs - updatedAtMs) >= staleThresholdMs
        val hasSession = effectivePhp.isNotEmpty()
        val hasUniqid = effectiveUniq.isNotEmpty()
        val masked = CredentialVault.maskToken(effectivePhp).ifBlank { status.maskedSession }

        if (status.decryptError) {
            return SessionIntegrityReport(
                accountId = accountId,
                status = "DECRYPT_ERROR",
                vaultIntact = false,
                decryptError = true,
                tokenFormatValid = false,
                hasSession = false,
                hasUniqid = false,
                hasPassword = false,
                autoReloginReady = false,
                serverVerified = false,
                staleByAge = false,
                cookieRotated = false,
                updatedAtMs = 0L,
                latencyMs = 0L,
                maskedSession = "",
                score = 0,
                message = status.decryptErrorDetail.ifBlank { "Android Keystore 복호화 오류 — 보안 볼트 복구 필요" }
            )
        }

        if (!hasSession) {
            return SessionIntegrityReport(
                accountId = accountId,
                status = "MISSING",
                vaultIntact = true,
                decryptError = false,
                tokenFormatValid = false,
                hasSession = false,
                hasUniqid = hasUniqid,
                hasPassword = hasPassword,
                autoReloginReady = autoReloginReady,
                serverVerified = false,
                staleByAge = false,
                cookieRotated = false,
                updatedAtMs = updatedAtMs,
                latencyMs = 0L,
                maskedSession = "",
                score = if (hasPassword) 30 else 0,
                message = if (hasPassword) "세션 쿠키 없음 (자동 로그인 발급 가능)" else "세션 쿠키 및 로그인 정보 미등록"
            )
        }

        val tokenFormatValid = isValidCookieToken(effectivePhp, minLen = 6) &&
            (!hasUniqid || isValidCookieToken(effectiveUniq, minLen = 1))
        if (!tokenFormatValid) {
            return SessionIntegrityReport(
                accountId = accountId,
                status = "MALFORMED",
                vaultIntact = true,
                decryptError = false,
                tokenFormatValid = false,
                hasSession = true,
                hasUniqid = hasUniqid,
                hasPassword = hasPassword,
                autoReloginReady = autoReloginReady,
                serverVerified = false,
                staleByAge = staleByAge,
                cookieRotated = false,
                updatedAtMs = updatedAtMs,
                latencyMs = 0L,
                maskedSession = masked,
                score = 20,
                message = "쿠키 토큰 형식 이상 (공백·구분자 포함 또는 길이 부족) — 재발급 권장"
            )
        }

        if (!probeServer) {
            val baseScore = 40 + (if (hasUniqid) 20 else 0) + (if (hasPassword) 20 else 0) + (if (!staleByAge) 20 else 5)
            return SessionIntegrityReport(
                accountId = accountId,
                status = "VALID",
                vaultIntact = true,
                decryptError = false,
                tokenFormatValid = true,
                hasSession = true,
                hasUniqid = hasUniqid,
                hasPassword = hasPassword,
                autoReloginReady = autoReloginReady,
                serverVerified = false,
                staleByAge = staleByAge,
                cookieRotated = false,
                updatedAtMs = updatedAtMs,
                latencyMs = 0L,
                maskedSession = masked,
                score = baseScore.coerceIn(0, 100),
                message = if (hasUniqid) "로컬 Keystore·토큰 형식 무결성 정상" else "로컬 토큰 정상 (uniq_id 미확인)"
            )
        }

        val probe = probeSessionDetailed(endpoints, effectivePhp, effectiveUniq)
        val rotated = (probe.updatedPhp.isNotEmpty() && probe.updatedPhp != effectivePhp) ||
            (probe.updatedUniq.isNotEmpty() && probe.updatedUniq != effectiveUniq)
        if (probe.status == "VALID" && rotated && canonical.isNotBlank()) {
            vault.updateCookies(
                canonical,
                probe.updatedPhp.ifBlank { effectivePhp },
                probe.updatedUniq.ifBlank { effectiveUniq }
            )
        }

        return when (probe.status) {
            "VALID" -> {
                val finalPhp = probe.updatedPhp.ifBlank { effectivePhp }
                val finalHasUniq = hasUniqid || probe.updatedUniq.isNotEmpty()
                val score = 60 + (if (finalHasUniq) 20 else 10) + (if (hasPassword) 20 else 5)
                SessionIntegrityReport(
                    accountId = accountId,
                    status = "VALID",
                    vaultIntact = true,
                    decryptError = false,
                    tokenFormatValid = true,
                    hasSession = true,
                    hasUniqid = finalHasUniq,
                    hasPassword = hasPassword,
                    autoReloginReady = autoReloginReady,
                    serverVerified = true,
                    staleByAge = false,
                    cookieRotated = rotated,
                    updatedAtMs = if (rotated) nowMs else updatedAtMs,
                    latencyMs = probe.latencyMs,
                    maskedSession = CredentialVault.maskToken(finalPhp).ifBlank { masked },
                    score = score.coerceIn(0, 100),
                    message = if (rotated) "실서버 세션 검증 및 쿠키 자동 갱신 완료 (${probe.latencyMs}ms)" else "실서버 세션 인증 정상 (${probe.latencyMs}ms)"
                )
            }
            "EXPIRED" -> SessionIntegrityReport(
                accountId = accountId,
                status = "EXPIRED",
                vaultIntact = true,
                decryptError = false,
                tokenFormatValid = true,
                hasSession = true,
                hasUniqid = hasUniqid,
                hasPassword = hasPassword,
                autoReloginReady = autoReloginReady,
                serverVerified = true,
                staleByAge = true,
                cookieRotated = false,
                updatedAtMs = updatedAtMs,
                latencyMs = probe.latencyMs,
                maskedSession = masked,
                score = if (hasPassword) 25 else 10,
                message = probe.message
            )
            else -> SessionIntegrityReport(
                accountId = accountId,
                status = "NETWORK_ERROR",
                vaultIntact = true,
                decryptError = false,
                tokenFormatValid = true,
                hasSession = true,
                hasUniqid = hasUniqid,
                hasPassword = hasPassword,
                autoReloginReady = autoReloginReady,
                serverVerified = false,
                staleByAge = staleByAge,
                cookieRotated = false,
                updatedAtMs = updatedAtMs,
                latencyMs = probe.latencyMs,
                maskedSession = masked,
                score = 55,
                message = "실서버 통신 확인 불가 (${probe.message}) · 기존 볼트 세션 보존"
            )
        }
    }

    fun ping(endpoints: ServerEndpointConfig): PingResult = pingSample(endpoints)

    private fun pingSample(
        endpoints: ServerEndpointConfig,
        nowProvider: () -> Long = { System.currentTimeMillis() },
        timeoutMs: Int = 4500
    ): PingResult {
        val target = endpoints.scheduleUrl
        val started = nowProvider()
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(target, allowLoopbackHttp)
            var code = -1
            var serverDate = 0L
            withOneStaleSocketRetry { forceClose ->
                val conn = openConnection(safeUrl, "GET", forceClose).apply {
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                    instanceFollowRedirects = false
                }
                code = conn.responseCode
                serverDate = conn.getHeaderFieldDate("Date", 0L)
                conn.disconnect()
            }
            val finished = nowProvider()
            val latency = (finished - started).coerceAtLeast(1L)

            val midpointLocal = started + (latency / 2L)
            val skew = if (serverDate > 0L) (serverDate + 500L) - midpointLocal else 0L
            val ok = code in 200..399 || code == 405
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
                    "응답 오류 (${classifyHttpStatusMessage(code)}, ${latency}ms)"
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
                message = classifyNetworkException(e, afterBodySent = false)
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
        val probeTimeout = if (safeMax > 1) 2200 else 4500
        val budgetStarted = nowProvider()
        val first = pingSample(endpoints, nowProvider, probeTimeout)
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
            if ((nowProvider() - budgetStarted) >= 12_000L) break
            if (sampleDelayMs > 0L) {
                runCatching { sleeper(sampleDelayMs) }
            }
            val sample = pingSample(endpoints, nowProvider, probeTimeout)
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
        dateStr: String,
        phpsessid: String = "",
        uniqid: String = ""
    ): AvailableSlotsResult {
        val started = System.currentTimeMillis()
        val url = buildScheduleReferer(endpoints.scheduleUrl, dateStr).trimEnd('&')
        return try {
            val safeUrl = ServerEndpointConfig.normalizeAndValidateUrl(url, allowLoopbackHttp)
            var code = -1
            var html = ""
            withOneStaleSocketRetry { forceClose ->
                val conn = openConnection(safeUrl, "GET", forceClose).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    instanceFollowRedirects = true
                    setRequestProperty("Referer", endpoints.mobileRootUrl())
                    if (phpsessid.isNotBlank()) {
                        setRequestProperty("Cookie", buildCookieHeader(phpsessid, uniqid))
                    }
                }
                code = conn.responseCode
                html = readResponseBody(conn, code)
                conn.disconnect()
            }
            val latency = (System.currentTimeMillis() - started).coerceAtLeast(1L)
            if (code !in 200..299) {
                val status = if (code == 401 || code == 403) "AUTH_REQUIRED" else "ERROR"
                return AvailableSlotsResult(false, dateStr, status, emptyMap(), 0, latency, classifyHttpStatusMessage(code))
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
                classifyNetworkException(e, afterBodySent = false)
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
        if (isLoginRequiredHtml(html)) {
            return BookingVerificationResult("UNVERIFIED", false, latency, "", 0, "실조회 세션 만료")
        }
        val hasEmptyNotice = html.contains("예약 내역이 없습니다") ||
            html.contains("예약내역이 없습니다") ||
            html.contains("등록된 예약이 없습니다") ||
            html.contains("등록된 예약 내역이 없습니다") ||
            html.contains("조회된 내역이 없습니다")
        if (hasEmptyNotice) {
            return BookingVerificationResult("UNCONFIRMED", false, latency, "", 0, "예약 목록에 미등재 (예약 내역 없음)")
        }

        val rows = parseReservationRowsFromHtml(html)
        val activeRows = rows.filter { !it.isCancelled }
        val wantedCount = listOf(targetTime1, targetTime2)
            .map { it.trim() }
            .filter { it.isNotEmpty() && it != "선택안함" }
            .size
            .coerceAtLeast(1)
        val bestMatch = activeRows
            .map { row -> row to countMatchedRequestedSlots(row, targetDateStr, targetCourt, targetTime1, targetTime2) }
            .filter { (_, matchedCnt) -> matchedCnt > 0 }
            .maxByOrNull { (_, matchedCnt) -> matchedCnt }
        if (bestMatch != null) {
            val (matched, matchedCnt) = bestMatch
            val partial = matchedCnt < wantedCount
            val summary = "${matched.date} · ${matched.rowText}".take(120)
            val msg = if (partial) {
                "실서버 일부 타임 확정 (${matchedCnt}/${wantedCount}타임, ${latency}ms)"
            } else {
                "실서버 예약 확정 확인 (${latency}ms)"
            }
            return BookingVerificationResult(
                status = "CONFIRMED",
                confirmedOnServer = true,
                fetchLatencyMs = latency,
                matchedSummary = summary,
                rawRowsCount = rows.size,
                message = msg,
                matchedSlotsCount = matchedCnt,
                requestedSlotsCount = wantedCount,
                partialMatch = partial
            )
        }
        if (rows.isEmpty()) {
            return BookingVerificationResult(
                status = "UNVERIFIED",
                confirmedOnServer = false,
                fetchLatencyMs = latency,
                matchedSummary = "",
                rawRowsCount = 0,
                message = "예약확인 페이지 테이블 미검출"
            )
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

    private inline fun <T> withOneStaleSocketRetry(block: (forceConnectionClose: Boolean) -> T): T {
        return try {
            block(false)
        } catch (e: Exception) {
            if (e is EOFException || (e is SocketException && e !is ConnectException)) {
                block(true)
            } else {
                throw e
            }
        }
    }

    private fun openConnection(urlStr: String, method: String, forceClose: Boolean = false): HttpURLConnection {
        val conn = URL(urlStr).openConnection() as HttpURLConnection
        conn.requestMethod = method
        conn.connectTimeout = connectTimeoutMs.coerceAtLeast(100)
        conn.readTimeout = readTimeoutMs.coerceAtLeast(100)
        conn.setRequestProperty("User-Agent", USER_AGENT)
        conn.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        conn.setRequestProperty("Accept-Language", "ko-KR,ko;q=0.9,en-US;q=0.8")
        conn.setRequestProperty("Connection", if (forceClose) "close" else "keep-alive")
        return conn
    }

    private fun readResponseBody(conn: HttpURLConnection, statusCode: Int): String {
        val stream = if (statusCode < 400) conn.inputStream else conn.errorStream
        val bytes = readBoundedBytes(stream)
        return HttpCharsetDecoder.decode(bytes, conn.contentType)
    }

    companion object {
        const val USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0"
        const val MAX_RESPONSE_BYTES = 2 * 1024 * 1024

        fun readBoundedBytes(stream: InputStream?, maxBytes: Int = MAX_RESPONSE_BYTES): ByteArray {
            if (stream == null) return ByteArray(0)
            return stream.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                var total = 0
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) {
                        if (read < 0) break else continue
                    }
                    val allowed = (maxBytes - total).coerceAtMost(read)
                    if (allowed <= 0) break
                    out.write(buf, 0, allowed)
                    total += allowed
                    if (total >= maxBytes) break
                }
                out.toByteArray()
            }
        }

        fun parseRetryAfterMs(headerValue: String?): Long {
            val raw = headerValue?.trim().orEmpty()
            val sec = raw.toLongOrNull() ?: return 0L
            return (sec.coerceAtLeast(1L) * 1000L).coerceIn(500L, 10_000L)
        }

        fun classifyHttpStatusMessage(code: Int): String = when (code) {
            400 -> "HTTP 400 잘못된 요청"
            401 -> "HTTP 401 인증 만료/권한 없음"
            403 -> "HTTP 403 접근 거부/세션 제한"
            404 -> "HTTP 404 경로 없음"
            408 -> "HTTP 408 요청 시간 초과"
            429 -> "HTTP 429 요청 제한(잠시 후 재시도)"
            500 -> "HTTP 500 서버 내부 오류"
            502 -> "HTTP 502 게이트웨이 오류"
            503 -> "HTTP 503 서버 점검/일시 과부하"
            504 -> "HTTP 504 게이트웨이 시간 초과"
            else -> "HTTP $code"
        }

        private fun isPreSendTransportError(t: Throwable): Boolean {
            var cur: Throwable? = t
            var depth = 0
            while (cur != null && depth++ < 6) {
                if (cur is UnknownHostException || cur is SSLException || cur is CertificateException || cur is ConnectException) {
                    return true
                }
                cur = cur.cause
            }
            return false
        }

        fun classifyNetworkException(e: Throwable, afterBodySent: Boolean = false): String {
            var cur: Throwable? = e
            var depth = 0
            while (cur != null && depth++ < 6) {
                when (cur) {
                    is UnknownHostException ->
                        return "DNS 조회 실패 · 인터넷 연결 또는 도메인을 확인하세요"
                    is SSLHandshakeException, is SSLException, is CertificateException ->
                        return "TLS/HTTPS 보안 연결 또는 인증서 검증 실패"
                    is SocketTimeoutException -> {
                        val msg = cur.message?.lowercase().orEmpty()
                        return when {
                            msg.contains("connect") -> "서버 접속 시간 초과"
                            afterBodySent -> "요청 전송 후 응답 시간 초과 (실서버 반영 확인 필요)"
                            else -> "서버 응답 시간 초과"
                        }
                    }
                    is ConnectException ->
                        return "서버 연결 거부 또는 오프라인 상태"
                    is EOFException ->
                        return if (afterBodySent) "요청 전송 후 서버 응답 유실 (연결 끊김)" else "서버 응답 수신 중 연결 끊김"
                    is SocketException ->
                        return "네트워크 전환 또는 소켓 연결 끊김"
                }
                cur = cur.cause
            }
            return e.message?.takeIf { it.isNotBlank() } ?: "네트워크 오류 (${e.javaClass.simpleName})"
        }

        private val PHPSESSID_REGEX = Regex("PHPSESSID=([^;\\s,]+)")
        private val UNIQ_ID_REGEX = Regex("uniq_id=([^;\\s,]+)")
        private val SAFE_COOKIE_TOKEN_REGEX = Regex("^[A-Za-z0-9._~:/+%=-]+$")
        private val JS_ALERT_REGEX = Regex("""alert\s*\(\s*(['"])(.*?)\1\s*\)""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))

        fun isValidCookieToken(rawValue: String, minLen: Int = 6): Boolean {
            val v = rawValue.trim()
            if (v.length < minLen || v.length > 512) return false
            return SAFE_COOKIE_TOKEN_REGEX.matches(v)
        }

        private fun sanitizeCookieValue(rawValue: String): String {
            val v = rawValue.trim()
            return if (SAFE_COOKIE_TOKEN_REGEX.matches(v)) v else ""
        }

        fun buildCookieHeader(phpsessid: String, uniqid: String): String = buildString {
            val cleanPhp = sanitizeCookieValue(phpsessid)
            val cleanUniq = sanitizeCookieValue(uniqid)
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

        fun isLoginRequiredHtml(html: String): Boolean {
            if (html.isBlank()) return false
            val alert = extractJsAlert(html)
            val target = alert ?: html
            return target.contains("로그인 후") ||
                target.contains("로그인한") ||
                target.contains("로그인이") ||
                target.contains("로그인을") ||
                target.contains("로그인 하") ||
                target.contains("회원만 예약") ||
                html.contains("login_check.php", ignoreCase = true) ||
                html.contains("name=\"passwd\"", ignoreCase = true)
        }

        private fun isExplicitReservationSuccess(text: String): Boolean {
            if (text.isBlank()) return false
            val positive = listOf(
                "예약이 완료", "예약완료", "예약이 신청", "예약 신청이 완료", "신청 완료", "예약 성공",
                "예약되었습니다", "신청되었습니다", "등록되었습니다", "접수되었습니다", "정상 처리"
            )
            val negativeGuards = listOf("이미", "불가", "할수없", "할 수 없", "마감", "완료된 시간", "실패", "오류")
            return positive.any { text.contains(it) } && negativeGuards.none { text.contains(it) }
        }

        fun analyzeServerFailure(responseBody: String): ServerFailureAnalysis? {
            if (responseBody.isBlank()) return null
            val alertText = extractJsAlert(responseBody)
            val inspectTarget = alertText ?: responseBody

            if (isExplicitReservationSuccess(inspectTarget)) {
                return null
            }

            val sessionKeywords = listOf(
                "일치하지", "로그인", "회원만", "세션 만료", "세션이 만료"
            )
            if (sessionKeywords.any { inspectTarget.contains(it) }) {
                return ServerFailureAnalysis(
                    message = alertText ?: "세션 만료 또는 로그인 필요",
                    isSessionExpired = true
                )
            }

            val rejectKeywords = listOf(
                "올바르지 않은", "잘못된 접근", "권한이 없",
                "이미 예약", "이미 신청", "마감", "예약되어", "예약 완료된", "다른 시간",
                "할수없", "할 수 없", "불가", "초과", "중복", "제한",
                "신청 기간", "가능한 시간이 아니", "예약 기간이",
                "도봉구민", "날짜를 선택", "시간을 선택", "실패", "오류", "준비중", "생성되지 않았"
            )
            val hasHistoryBack = responseBody.contains("history.back", ignoreCase = true) ||
                responseBody.contains("history.go(-1)", ignoreCase = true)

            if (rejectKeywords.any { inspectTarget.contains(it) } || hasHistoryBack) {
                val slotTaken = inspectTarget.contains("이미 예약") ||
                    inspectTarget.contains("이미 신청") ||
                    inspectTarget.contains("마감") ||
                    inspectTarget.contains("예약되어") ||
                    inspectTarget.contains("다른 시간") ||
                    inspectTarget.contains("완료된 시간")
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
        private val SHORT_DATE_TOKEN_REGEX = Regex("(?:^|\\D)(\\d{2})[-./](\\d{1,2})[-./](\\d{1,2})(?:\\D|$)")
        private val KOREAN_DATE_TOKEN_REGEX = Regex("(\\d{4})년\\s*(\\d{1,2})월\\s*(\\d{1,2})일")
        private val TIME_RANGE_REGEX = Regex("(\\d{1,2})\\s*(?::\\d{2})?\\s*[~-]\\s*(\\d{1,2})(?::\\d{2})?")

        fun normalizeSlotRange(rawTime: String): String {
            val trimmed = rawTime.trim()
            val rangeMatch = TIME_RANGE_REGEX.find(trimmed)
            if (rangeMatch != null) {
                val s = rangeMatch.groupValues[1].padStart(2, '0')
                val e = rangeMatch.groupValues[2].padStart(2, '0')
                return "$s ~ $e"
            }
            val singleMatch = SINGLE_HOUR_REGEX.matchEntire(trimmed)
            val startH = singleMatch?.groupValues?.getOrNull(1)?.toIntOrNull()
            if (startH != null && startH in 0..23) {
                val s = startH.toString().padStart(2, '0')
                val e = (startH + 1).toString().padStart(2, '0')
                return "$s ~ $e"
            }
            return trimmed
        }

        fun normalizeDateYmd(rawDate: String): String {
            DATE_TOKEN_REGEX.find(rawDate)?.let { m ->
                return String.format(
                    "%s-%02d-%02d",
                    m.groupValues[1],
                    m.groupValues[2].toIntOrNull() ?: 1,
                    m.groupValues[3].toIntOrNull() ?: 1
                )
            }
            KOREAN_DATE_TOKEN_REGEX.find(rawDate)?.let { m ->
                return String.format(
                    "%s-%02d-%02d",
                    m.groupValues[1],
                    m.groupValues[2].toIntOrNull() ?: 1,
                    m.groupValues[3].toIntOrNull() ?: 1
                )
            }
            SHORT_DATE_TOKEN_REGEX.find(rawDate)?.let { m ->
                return String.format(
                    "20%s-%02d-%02d",
                    m.groupValues[1],
                    m.groupValues[2].toIntOrNull() ?: 1,
                    m.groupValues[3].toIntOrNull() ?: 1
                )
            }
            return rawDate.trim()
        }

        private fun hasDateToken(text: String): Boolean =
            DATE_TOKEN_REGEX.containsMatchIn(text) ||
                KOREAN_DATE_TOKEN_REGEX.containsMatchIn(text) ||
                SHORT_DATE_TOKEN_REGEX.containsMatchIn(text)

        fun parseScheduleAvailability(
            html: String,
            dateStr: String,
            latencyMs: Long = 0L
        ): AvailableSlotsResult {
            val formMatch = SCHEDULE_FORM_REGEX.find(html)
            val fallbackCheckboxesPresent = formMatch == null && CHECKBOX_INPUT_REGEX.containsMatchIn(html)
            if (formMatch == null && !fallbackCheckboxesPresent) {
                val hasKnownClosed = (html.contains("예약") && html.contains("종료")) ||
                    html.contains("마감") ||
                    html.contains("휴관")
                val status = when {
                    isLoginRequiredHtml(html) -> "AUTH_REQUIRED"
                    html.contains("준비중") -> "PREPARING"
                    hasKnownClosed -> "CLOSED"
                    else -> "LAYOUT_CHANGED"
                }
                val msg = when (status) {
                    "AUTH_REQUIRED" -> "세션 만료 · 로그인 후 조회 가능"
                    "PREPARING" -> "아직 오픈되지 않은 날짜입니다 (준비중)"
                    "CLOSED" -> "예약 가능한 폼이 없습니다"
                    else -> "예약 페이지 HTML 구조 변경 또는 비정상 응답"
                }
                return AvailableSlotsResult(status != "LAYOUT_CHANGED", dateStr, status, emptyMap(), 0, latencyMs, msg)
            }

            val formHtml = formMatch?.value ?: html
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
                val plainCells = cells.map {
                    HTML_TAG_REGEX.replace(it, " ").replace("&nbsp;", " ").replace(Regex("\\s+"), " ").trim()
                }
                val dateColIdx = plainCells.indexOfFirst { hasDateToken(it) }
                if (dateColIdx < 0) continue
                val normDate = normalizeDateYmd(plainCells[dateColIdx])

                val courtTimes = linkedMapOf<String, List<String>>()
                if (dateColIdx >= 0 && cells.size >= dateColIdx + 6) {
                    for (cn in 1..4) {
                        val txt = plainCells[dateColIdx + cn]
                        val times = TIME_RANGE_REGEX.findAll(txt).map {
                            "${it.groupValues[1].padStart(2, '0')} ~ ${it.groupValues[2].padStart(2, '0')}"
                        }.toList()
                        if (times.isNotEmpty()) {
                            courtTimes["${cn}코트"] = times
                        }
                    }
                } else {
                    val bodyJoined = plainCells.filterIndexed { idx, _ -> idx != dateColIdx }.joinToString(" ")
                    val times = TIME_RANGE_REGEX.findAll(bodyJoined).map {
                        "${it.groupValues[1].padStart(2, '0')} ~ ${it.groupValues[2].padStart(2, '0')}"
                    }.toList()
                    val courtMatch = Regex("([1-4])\\s*코트|코트\\s*([1-4])").find(bodyJoined)
                    val detectedCn = courtMatch?.groupValues?.getOrNull(1)?.ifBlank { null }
                        ?: courtMatch?.groupValues?.getOrNull(2)?.ifBlank { null }
                    if (detectedCn != null) {
                        courtTimes["${detectedCn}코트"] = times
                    } else if (times.isNotEmpty()) {
                        courtTimes["ANY"] = times
                    }
                }

                val plainRow = plainCells.joinToString(" | ")
                val actionHtml = if (dateColIdx >= 0 && cells.size >= dateColIdx + 6) cells[dateColIdx + 5] else cells.last()
                val actionPlain = HTML_TAG_REGEX.replace(actionHtml, " ").replace("&nbsp;", " ").trim()
                val actionHrefMatch = Regex("<a\\b[^>]*href\\s*=\\s*[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE).find(actionHtml)
                    ?: Regex("<a\\b[^>]*href\\s*=\\s*[\"']([^\"']*?(?:del|delete)[^\"']*)[\"']", RegexOption.IGNORE_CASE).find(rowHtml)
                val hasActiveAnchor = actionHrefMatch != null ||
                    Regex("<a\\b[^>]*>", RegexOption.IGNORE_CASE).containsMatchIn(actionHtml)
                val hasCancelWord = rowHtml.contains("취소") || rowHtml.contains("delete", ignoreCase = true) || rowHtml.contains("del", ignoreCase = true)
                val hasCancel = hasActiveAnchor && hasCancelWord
                val cancelHref = if (hasCancel) actionHrefMatch?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() } else null
                val isCancelled = !hasActiveAnchor && (actionPlain.contains("취소") || plainRow.contains("취소완료") || plainRow.contains("예약취소"))
                rows.add(ParsedReservationRow(normDate, plainRow, courtTimes, hasCancel, isCancelled, cancelHref))
            }
            return rows
        }

        private val SINGLE_HOUR_REGEX = Regex("^(\\d{1,2})(?::00|시)?$")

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

        fun countMatchedRequestedSlots(
            row: ParsedReservationRow,
            targetDateStr: String,
            targetCourt: String,
            time1: String,
            time2: String
        ): Int {
            if (normalizeDateYmd(row.date) != normalizeDateYmd(targetDateStr)) return 0
            val courtKey = "${normalizeCourtNumber(targetCourt)}코트"
            val candidateTimes = row.courtTimes[courtKey] ?: row.courtTimes["ANY"]
            if (candidateTimes == null) {
                return if (row.courtTimes.isEmpty() && (row.rowText.contains(courtKey) || row.rowText.contains(normalizeSlotRange(time1)))) 1 else 0
            }
            val wantedTimes = listOf(time1, time2)
                .map { it.trim() }
                .filter { it.isNotEmpty() && it != "선택안함" }
            if (wantedTimes.isEmpty()) return if (candidateTimes.isNotEmpty()) 1 else 0
            return wantedTimes.count { w ->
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

        fun matchesBookingRow(
            row: ParsedReservationRow,
            targetDateStr: String,
            targetCourt: String,
            time1: String,
            time2: String
        ): Boolean = countMatchedRequestedSlots(row, targetDateStr, targetCourt, time1, time2) > 0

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
            val cleanDate = normalizeDateYmd(dateStr)
            val parts = cleanDate.trim().split(Regex("[-./]"))
            require(parts.size == 3) { "잘못된 날짜 형식: $dateStr" }
            val y = parts[0].trim()
            val mInt = parts[1].trim().toIntOrNull() ?: throw IllegalArgumentException("잘못된 월: $dateStr")
            val dInt = parts[2].trim().toIntOrNull() ?: throw IllegalArgumentException("잘못된 일: $dateStr")
            val m = String.format("%02d", mInt)
            val d = String.format("%02d", dInt)

            val cn = normalizeCourtNumber(court)
            val times = listOf(time1.trim(), time2.trim())
                .filter { it.isNotEmpty() && it != "선택안함" }
                .map { normalizeSlotRange(it) }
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
                "$key=${URLEncoder.encode(value, HttpCharsetDecoder.LEGACY_KOREAN_CHARSET.name())}"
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
                out.write(part.toByteArray(HttpCharsetDecoder.LEGACY_KOREAN_CHARSET))
            }
            out.write("--$boundary--\r\n".toByteArray(HttpCharsetDecoder.LEGACY_KOREAN_CHARSET))
            return out.toByteArray()
        }

        fun buildScheduleReferer(scheduleUrl: String, dateStr: String): String {
            val parts = normalizeDateYmd(dateStr).trim().split(Regex("[-./]"))
            if (parts.size != 3) return scheduleUrl
            val y = parts[0].trim()
            val m = parts[1].trim().toIntOrNull()?.let { String.format("%02d", it) } ?: return scheduleUrl
            val d = parts[2].trim().toIntOrNull()?.let { String.format("%02d", it) } ?: return scheduleUrl
            val sep = if (scheduleUrl.contains("?")) "&" else "?"
            return "${scheduleUrl}${sep}ptype=list&code=schedule&year=$y&month=$m&day_c=$d&"
        }
    }
}
