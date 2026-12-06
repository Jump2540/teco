package com.aurora.reservation

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Automatically detects the reservation submit action URL from the booking page
 * form markup and measures genuine HTTP reachability and latency.
 */
class ServerEndpointDetector(
    private val allowLoopbackHttp: Boolean = false
) {

    data class DetectResult(
        val success: Boolean,
        val baseUrl: String,
        val saveUrl: String,
        val scheduleUrl: String,
        val latencyMs: Long,
        val responseCode: Int,
        val detectedFormAction: String = "",
        val detectedAt: String = "",
        val message: String = ""
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("success", success)
            put("baseUrl", baseUrl)
            put("saveUrl", saveUrl)
            put("scheduleUrl", scheduleUrl)
            put("latencyMs", latencyMs)
            put("responseCode", responseCode)
            put("detectedFormAction", detectedFormAction)
            put("detectedAt", detectedAt)
            put("message", message)
        }
    }

    fun detect(rawBaseUrl: String, cookieHeader: String = ""): DetectResult {
        val started = System.currentTimeMillis()
        val nowStr = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.KOREA).apply {
            timeZone = KstClock.ZONE
        }.format(Date())

        val normalizedBase = try {
            ServerEndpointConfig.normalizeAndValidateUrl(rawBaseUrl, allowLoopbackHttp)
        } catch (e: Exception) {
            return DetectResult(
                success = false,
                baseUrl = rawBaseUrl,
                saveUrl = "",
                scheduleUrl = "",
                latencyMs = System.currentTimeMillis() - started,
                responseCode = -1,
                detectedAt = nowStr,
                message = e.message ?: "유효하지 않은 URL입니다."
            )
        }

        val scheduleUrl = "$normalizedBase/m/sub01_07_01.html"
        return try {
            val htmlConn = (URL(scheduleUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 4500
                readTimeout = 4500
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", DbgtaHttpClient.USER_AGENT)
                if (cookieHeader.isNotBlank()) {
                    setRequestProperty("Cookie", cookieHeader)
                }
            }
            val code = htmlConn.responseCode
            val stream = if (code < 400) htmlConn.inputStream else htmlConn.errorStream
            val bodyBytes = DbgtaHttpClient.readBoundedBytes(stream)
            val html = HttpCharsetDecoder.decode(bodyBytes, htmlConn.contentType)
            htmlConn.disconnect()

            if (code >= 400) {
                val elapsed = System.currentTimeMillis() - started
                return DetectResult(
                    success = false,
                    baseUrl = normalizedBase,
                    saveUrl = "$normalizedBase/m/sub01_07_01_save.php",
                    scheduleUrl = scheduleUrl,
                    latencyMs = elapsed,
                    responseCode = code,
                    detectedAt = nowStr,
                    message = "예약 페이지 응답 오류 (${DbgtaHttpClient.classifyHttpStatusMessage(code)}, ${elapsed}ms)"
                )
            }

            var detectedAction = extractFormAction(html)
            if (detectedAction.isBlank()) {
                detectedAction = FALLBACK_SAVE_REGEX.find(html)?.value ?: ""
            }

            val resolvedSaveUrl = if (detectedAction.isNotBlank()) {
                URI(scheduleUrl).resolve(detectedAction).toString()
            } else {
                "$normalizedBase/m/sub01_07_01_save.php"
            }

            // Verify resolved endpoint stays HTTPS (or loopback in tests)
            val safeSaveUrl = ServerEndpointConfig.normalizeAndValidateUrl(resolvedSaveUrl, allowLoopbackHttp)

            val probeConn = (URL(safeSaveUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 4000
                readTimeout = 4000
                instanceFollowRedirects = false
                setRequestProperty("User-Agent", DbgtaHttpClient.USER_AGENT)
                setRequestProperty("Referer", scheduleUrl)
                if (cookieHeader.isNotBlank()) {
                    setRequestProperty("Cookie", cookieHeader)
                }
            }
            val probeCode = probeConn.responseCode
            probeConn.disconnect()

            val elapsed = System.currentTimeMillis() - started
            val reachable = probeCode in 200..399 || probeCode == 405
            DetectResult(
                success = reachable,
                baseUrl = normalizedBase,
                saveUrl = safeSaveUrl,
                scheduleUrl = scheduleUrl,
                latencyMs = elapsed,
                responseCode = probeCode,
                detectedFormAction = detectedAction.ifBlank { "default(sub01_07_01_save.php)" },
                detectedAt = nowStr,
                message = if (reachable) {
                    "엔드포인트 탐지 완료 (HTTP $probeCode, ${elapsed}ms)"
                } else {
                    "엔드포인트 응답 오류 (${DbgtaHttpClient.classifyHttpStatusMessage(probeCode)}, ${elapsed}ms)"
                }
            )
        } catch (e: Exception) {
            DetectResult(
                success = false,
                baseUrl = normalizedBase,
                saveUrl = "$normalizedBase/m/sub01_07_01_save.php",
                scheduleUrl = scheduleUrl,
                latencyMs = System.currentTimeMillis() - started,
                responseCode = -1,
                detectedAt = nowStr,
                message = DbgtaHttpClient.classifyNetworkException(e, afterBodySent = false)
            )
        }
    }

    private fun extractFormAction(html: String): String {
        val candidates = mutableListOf<Pair<String, String>>()
        for (match in FORM_ACTION_REGEX.findAll(html)) {
            val tag = match.value
            val action = match.groupValues[1].trim()
            if (action.isBlank() ||
                action.contains("login", ignoreCase = true) ||
                action.contains("search", ignoreCase = true)
            ) {
                continue
            }
            candidates.add(tag to action)
        }
        // Prefer the reservation schedule form (name="frm" or _save.php) over any other form on the page
        candidates.firstOrNull { (tag, action) ->
            action.contains("_save.php", ignoreCase = true) && tag.contains("name=\"frm\"", ignoreCase = true)
        }?.let { return it.second }
        candidates.firstOrNull { (_, action) ->
            action.contains("_save.php", ignoreCase = true)
        }?.let { return it.second }
        candidates.firstOrNull { (tag, action) ->
            action.contains(".php", ignoreCase = true) && tag.contains("name=\"frm\"", ignoreCase = true)
        }?.let { return it.second }
        candidates.firstOrNull { (_, action) ->
            action.contains(".php", ignoreCase = true)
        }?.let { return it.second }
        return ""
    }

    companion object {
        private val FORM_ACTION_REGEX = Regex(
            "<form[^>]+action\\s*=\\s*[\"']?([^\"'>\\s]+)",
            RegexOption.IGNORE_CASE
        )
        private val FALLBACK_SAVE_REGEX = Regex("sub01_[0-9A-Za-z_]+_save\\.php")
    }
}
