package com.aurora.reservation

import android.content.SharedPreferences
import org.json.JSONObject
import java.net.URI

/**
 * Validated server endpoint configuration shared identically across login,
 * reservation query, cancel, immediate send, and background scheduled sends.
 */
data class ServerEndpointConfig(
    val baseUrl: String = DEFAULT_BASE_URL,
    val saveUrl: String = DEFAULT_SAVE_URL,
    val scheduleUrl: String = DEFAULT_SCHEDULE_URL,
    val autoDetect: Boolean = true,
    val lastDetectedTime: String = "",
    val lastDetectedEpochMs: Long = 0L,
    val clockSkewMs: Long = 0L,
    val clockSyncEnabled: Boolean = true,
    val clockUncertaintyMs: Long = 500L
) {

    fun toJson(): JSONObject = JSONObject().apply {
        put("baseUrl", baseUrl)
        put("saveUrl", saveUrl)
        put("scheduleUrl", scheduleUrl)
        put("autoDetect", autoDetect)
        put("lastDetectedTime", lastDetectedTime)
        put("lastDetectedEpochMs", lastDetectedEpochMs)
        put("clockSkewMs", clockSkewMs)
        put("clockSyncEnabled", clockSyncEnabled)
        put("clockUncertaintyMs", clockUncertaintyMs)
    }

    fun isDetectionFresh(
        nowMs: Long = System.currentTimeMillis(),
        maxAgeMs: Long = DEFAULT_DETECT_FRESH_MS
    ): Boolean = lastDetectedEpochMs > 0L && (nowMs - lastDetectedEpochMs) in 0..maxAgeMs

    fun adjustTargetForClockSkew(serverTargetMs: Long): Long {
        if (!clockSyncEnabled) return serverTargetMs
        val absSkew = kotlin.math.abs(clockSkewMs)
        if (absSkew < MIN_APPLY_SKEW_MS || absSkew > MAX_APPLY_SKEW_MS) return serverTargetMs
        return serverTargetMs - clockSkewMs
    }

    /**
     * Inverse of [adjustTargetForClockSkew]: recovers the unadjusted wall-clock target epoch
     * only when clock skew was within the active correction threshold [MIN_APPLY_SKEW_MS, MAX_APPLY_SKEW_MS].
     */
    fun estimateRawTargetFromAdjusted(adjustedTargetMs: Long): Long {
        if (!clockSyncEnabled) return adjustedTargetMs
        val absSkew = kotlin.math.abs(clockSkewMs)
        if (absSkew < MIN_APPLY_SKEW_MS || absSkew > MAX_APPLY_SKEW_MS) return adjustedTargetMs
        return adjustedTargetMs + clockSkewMs
    }

    fun loginPageUrl(): String = "${baseUrl.trimEnd('/')}/m/login.php"
    fun loginCheckUrl(): String = "${baseUrl.trimEnd('/')}/m/login_check.php"
    fun indexPageUrl(): String = "${baseUrl.trimEnd('/')}/m/index.html"
    fun mobileRootUrl(): String = "${baseUrl.trimEnd('/')}/m/"
    fun reservationListUrl(): String = "${baseUrl.trimEnd('/')}/m/sub01_07_02.html"

    /**
     * Resolves a relative action path (or same-origin full URL) strictly against
     * baseUrl so untrusted HTML attributes cannot redirect session cookies offsite.
     */
    fun resolveSameHostPath(rawPath: String, requireHttps: Boolean = true): String {
        val trimmed = rawPath.trim()
        require(trimmed.isNotEmpty() && !trimmed.any { it.isISOControl() }) {
            "유효하지 않은 요청 경로입니다."
        }
        val lower = trimmed.lowercase()
        require(!lower.startsWith("javascript:") && !lower.startsWith("data:") && !lower.startsWith("file:")) {
            "허용되지 않는 URL 스킴입니다."
        }

        val mobileBase = URI(mobileRootUrl())
        val baseHost = URI(baseUrl).host.lowercase()
        val resolved = if (lower.startsWith("http://") || lower.startsWith("https://")) {
            URI(trimmed)
        } else if (trimmed.startsWith("/")) {
            URI(baseUrl).resolve(trimmed)
        } else {
            mobileBase.resolve(trimmed)
        }

        val scheme = resolved.scheme?.lowercase() ?: ""
        if (requireHttps) {
            require(scheme == "https") { "HTTPS URL만 허용됩니다: $resolved" }
        } else {
            require(scheme == "https" || (scheme == "http" && isLoopbackHost(resolved.host))) {
                "허용되지 않는 스킴입니다: $resolved"
            }
        }
        require(resolved.host?.lowercase() == baseHost) {
            "다른 도메인으로의 요청은 차단되었습니다: ${resolved.host}"
        }
        return resolved.toString()
    }

    companion object {
        const val DEFAULT_BASE_URL = "https://dbgta.or.kr"
        const val DEFAULT_SCHEDULE_URL = "https://dbgta.or.kr/m/sub01_07_01.html"
        const val DEFAULT_SAVE_URL = "https://dbgta.or.kr/m/sub01_07_01_save.php"
        const val DEFAULT_DETECT_FRESH_MS = 600_000L
        const val MIN_APPLY_SKEW_MS = 100L
        const val MAX_APPLY_SKEW_MS = 60_000L

        fun normalizeAndValidateUrl(
            rawUrl: String,
            allowLoopbackHttp: Boolean = false
        ): String {
            var trimmed = rawUrl.trim()
            require(trimmed.isNotEmpty()) { "URL이 비어 있습니다." }
            require(!trimmed.any { it.isWhitespace() || it.isISOControl() }) {
                "URL에 공백이나 제어 문자를 포함할 수 없습니다."
            }
            if (!trimmed.contains("://")) {
                trimmed = "https://$trimmed"
            }
            val uri = URI(trimmed)
            val scheme = uri.scheme?.lowercase() ?: ""
            val host = uri.host ?: throw IllegalArgumentException("올바른 호스트가 없습니다: $rawUrl")
            require(uri.rawUserInfo == null) { "URL에 인증 정보를 포함할 수 없습니다." }

            if (scheme == "https") {
                return trimmed.trimEnd('/')
            }
            if (allowLoopbackHttp && scheme == "http" && isLoopbackHost(host)) {
                return trimmed.trimEnd('/')
            }
            throw IllegalArgumentException("보안을 위해 HTTPS 주소만 허용됩니다: $rawUrl")
        }

        fun normalizeEndpointUrl(
            rawUrl: String,
            fallback: String,
            allowLoopbackHttp: Boolean = false
        ): String {
            val candidate = rawUrl.trim().ifEmpty { fallback }
            return normalizeAndValidateUrl(candidate, allowLoopbackHttp)
        }

        fun isLoopbackHost(host: String?): Boolean {
            val h = host?.lowercase() ?: return false
            return h == "127.0.0.1" || h == "localhost" || h == "::1" || h == "[::1]"
        }
    }
}

interface ServerEndpointRepository {
    fun load(): ServerEndpointConfig
    fun save(config: ServerEndpointConfig)
    fun updateLastDetectedTime(timestamp: String, epochMs: Long = System.currentTimeMillis())
    fun updateClockSkew(clockSkewMs: Long, uncertaintyMs: Long = 500L)
    fun setClockSyncEnabled(enabled: Boolean)
}

class PrefsServerEndpointRepository(
    private val prefs: SharedPreferences
) : ServerEndpointRepository {

    override fun load(): ServerEndpointConfig {
        val base = runCatching {
            ServerEndpointConfig.normalizeEndpointUrl(
                prefs.getString(KEY_BASE_URL, ServerEndpointConfig.DEFAULT_BASE_URL) ?: "",
                ServerEndpointConfig.DEFAULT_BASE_URL
            )
        }.getOrDefault(ServerEndpointConfig.DEFAULT_BASE_URL)

        val save = runCatching {
            ServerEndpointConfig.normalizeEndpointUrl(
                prefs.getString(KEY_TARGET_URL, "${base}/m/sub01_07_01_save.php") ?: "",
                "${base}/m/sub01_07_01_save.php"
            )
        }.getOrDefault(ServerEndpointConfig.DEFAULT_SAVE_URL)

        val schedule = runCatching {
            ServerEndpointConfig.normalizeEndpointUrl(
                prefs.getString(KEY_SCHEDULE_URL, "${base}/m/sub01_07_01.html") ?: "",
                "${base}/m/sub01_07_01.html"
            )
        }.getOrDefault(ServerEndpointConfig.DEFAULT_SCHEDULE_URL)

        return ServerEndpointConfig(
            baseUrl = base,
            saveUrl = save,
            scheduleUrl = schedule,
            autoDetect = prefs.getBoolean(KEY_AUTO_DETECT_SERVER, true),
            lastDetectedTime = prefs.getString(KEY_LAST_DETECTED_TIME, "") ?: "",
            lastDetectedEpochMs = prefs.getLong(KEY_LAST_DETECTED_EPOCH_MS, 0L),
            clockSkewMs = prefs.getLong(KEY_CLOCK_SKEW_MS, 0L),
            clockSyncEnabled = prefs.getBoolean(KEY_CLOCK_SYNC_ENABLED, true),
            clockUncertaintyMs = prefs.getLong(KEY_CLOCK_UNCERTAINTY_MS, 500L)
        )
    }

    override fun save(config: ServerEndpointConfig) {
        prefs.edit()
            .putString(KEY_BASE_URL, config.baseUrl)
            .putString(KEY_TARGET_URL, config.saveUrl)
            .putString(KEY_SCHEDULE_URL, config.scheduleUrl)
            .putBoolean(KEY_AUTO_DETECT_SERVER, config.autoDetect)
            .putString(KEY_LAST_DETECTED_TIME, config.lastDetectedTime)
            .putLong(KEY_LAST_DETECTED_EPOCH_MS, config.lastDetectedEpochMs)
            .putLong(KEY_CLOCK_SKEW_MS, config.clockSkewMs)
            .putBoolean(KEY_CLOCK_SYNC_ENABLED, config.clockSyncEnabled)
            .putLong(KEY_CLOCK_UNCERTAINTY_MS, config.clockUncertaintyMs)
            .commit()
    }

    override fun updateLastDetectedTime(timestamp: String, epochMs: Long) {
        prefs.edit()
            .putString(KEY_LAST_DETECTED_TIME, timestamp)
            .putLong(KEY_LAST_DETECTED_EPOCH_MS, epochMs)
            .commit()
    }

    override fun updateClockSkew(clockSkewMs: Long, uncertaintyMs: Long) {
        prefs.edit()
            .putLong(KEY_CLOCK_SKEW_MS, clockSkewMs)
            .putLong(KEY_CLOCK_UNCERTAINTY_MS, uncertaintyMs)
            .commit()
    }

    override fun setClockSyncEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_CLOCK_SYNC_ENABLED, enabled).commit()
    }

    companion object {
        const val KEY_BASE_URL = "key_base_url"
        const val KEY_TARGET_URL = "key_target_url"
        const val KEY_SCHEDULE_URL = "key_schedule_url"
        const val KEY_AUTO_DETECT_SERVER = "key_auto_detect_server"
        const val KEY_LAST_DETECTED_TIME = "key_last_detected_time"
        const val KEY_LAST_DETECTED_EPOCH_MS = "key_last_detected_epoch_ms"
        const val KEY_CLOCK_SKEW_MS = "key_clock_skew_ms"
        const val KEY_CLOCK_SYNC_ENABLED = "key_clock_sync_enabled"
        const val KEY_CLOCK_UNCERTAINTY_MS = "key_clock_uncertainty_ms"
    }
}
