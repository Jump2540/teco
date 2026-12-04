package com.aurora.reservation

import android.Manifest
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject

data class RuntimePolicySnapshot(
    val sdkInt: Int,
    val androidRelease: String,
    val manufacturer: String,
    val brand: String,
    val model: String,
    val batteryOptimizationIgnored: Boolean,
    val canScheduleExactAlarms: Boolean,
    val canPostNotifications: Boolean,
    val isPowerSaveMode: Boolean,
    val isDeviceIdleMode: Boolean,
    val isBackgroundRestricted: Boolean,
    val appStandbyBucket: Int,
    val appStandbyBucketLabel: String,
    val lastAlarmMode: String,
    val lastPolicyError: String,
    val executionTier: String,
    val summaryMessage: String,
    val warnings: List<String>,
    val oemGuideTitle: String,
    val oemGuideSteps: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("sdkInt", sdkInt)
        put("androidRelease", androidRelease)
        put("manufacturer", manufacturer)
        put("brand", brand)
        put("model", model)
        put("batteryOptimizationIgnored", batteryOptimizationIgnored)
        put("canScheduleExactAlarms", canScheduleExactAlarms)
        put("canPostNotifications", canPostNotifications)
        put("isPowerSaveMode", isPowerSaveMode)
        put("isDeviceIdleMode", isDeviceIdleMode)
        put("isBackgroundRestricted", isBackgroundRestricted)
        put("appStandbyBucket", appStandbyBucket)
        put("appStandbyBucketLabel", appStandbyBucketLabel)
        put("lastAlarmMode", lastAlarmMode)
        put("lastPolicyError", lastPolicyError)
        put("executionTier", executionTier)
        put("summaryMessage", summaryMessage)
        put("warnings", JSONArray(warnings))
        put("oemGuideTitle", oemGuideTitle)
        put("oemGuideSteps", oemGuideSteps)
    }
}

data class NetworkStateSnapshot(
    val isOnline: Boolean,
    val transport: String,
    val isValidated: Boolean,
    val isMetered: Boolean,
    val summaryText: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("isOnline", isOnline)
        put("transport", transport)
        put("isValidated", isValidated)
        put("isMetered", isMetered)
        put("summaryText", summaryText)
    }
}

/**
 * Inspects Android OS runtime execution constraints (Doze, App Standby Bucket,
 * Battery Saver, Background Restriction, Exact Alarm, Notification permission,
 * FGS start failures, and OEM manufacturer background policies).
 */
object AndroidRuntimePolicy {

    const val KEY_LAST_ALARM_MODE = "key_last_alarm_mode"
    const val KEY_LAST_POLICY_ERROR = "key_last_policy_error"

    fun recordAlarmMode(prefs: SharedPreferences, mode: String, errorDetail: String = "") {
        val editor = prefs.edit().putString(KEY_LAST_ALARM_MODE, mode)
        if (errorDetail.isNotBlank()) {
            editor.putString(KEY_LAST_POLICY_ERROR, errorDetail)
        }
        editor.apply()
    }

    fun recordPolicyError(prefs: SharedPreferences, errorMessage: String) {
        prefs.edit().putString(KEY_LAST_POLICY_ERROR, errorMessage).apply()
    }

    fun clearPolicyError(prefs: SharedPreferences) {
        prefs.edit().remove(KEY_LAST_POLICY_ERROR).apply()
    }

    fun standbyBucketLabel(bucket: Int): String = when (bucket) {
        5 -> "EXEMPTED"
        10 -> "ACTIVE"
        20 -> "WORKING_SET"
        30 -> "FREQUENT"
        40 -> "RARE"
        45 -> "RESTRICTED"
        else -> "UNKNOWN"
    }

    fun buildOemGuidance(manufacturerRaw: String, brandRaw: String): Pair<String, String> {
        val id = "${manufacturerRaw.trim()} ${brandRaw.trim()}".lowercase()
        return when {
            id.contains("samsung") ->
                "삼성 One UI 백그라운드 제한 안내" to
                    "설정 → 배터리 → 백그라운드 사용 제한에서 TECO를 '절전 예외 앱'으로 추가하고 '사용하지 않는 앱을 절전 상태로 전환' 대상에서 제외하세요."
            id.contains("xiaomi") || id.contains("redmi") || id.contains("poco") ->
                "샤오미 MIUI / HyperOS 안내" to
                    "앱 정보 → 자동 시작(Autostart)을 켜고, 배터리 세이버를 '제한 없음'으로 설정하며 최근 앱 화면에서 앱 잠금을 권장합니다."
            id.contains("oppo") || id.contains("realme") || id.contains("oneplus") ->
                "OPPO / OnePlus / Realme 안내" to
                    "앱 정보 → 배터리 사용량에서 '백그라운드 활동 허용' 및 '자동 실행 허용'을 모두 켜세요."
            id.contains("vivo") || id.contains("iqoo") ->
                "Vivo / iQOO 백그라운드 안내" to
                    "설정 → 배터리 → 백그라운드 전력 소비 관리에서 TECO를 '높은 백그라운드 전력 사용 허용'으로 변경하세요."
            id.contains("huawei") || id.contains("honor") ->
                "화웨이 / Honor 앱 실행 관리 안내" to
                    "설정 → 배터리 → 앱 실행에서 TECO의 '자동 관리'를 끄고 자동 실행·보조 실행·백그라운드 실행을 모두 켜세요."
            else ->
                "표준 Android / Pixel 백그라운드 권장 설정" to
                    "앱 정보 → 앱 배터리 사용량에서 '백그라운드 사용 허용 > 제한 없음(Unrestricted)'을 선택하고 '알람 및 리마인더'를 허용하세요."
        }
    }

    fun classifyPolicyStatus(
        sdkInt: Int,
        androidRelease: String,
        manufacturer: String,
        brand: String,
        model: String,
        batteryOptimizationIgnored: Boolean,
        canScheduleExactAlarms: Boolean,
        canPostNotifications: Boolean,
        isPowerSaveMode: Boolean,
        isDeviceIdleMode: Boolean,
        isBackgroundRestricted: Boolean,
        appStandbyBucket: Int,
        lastAlarmMode: String,
        lastPolicyError: String
    ): RuntimePolicySnapshot {
        val warnings = mutableListOf<String>()
        if (isBackgroundRestricted) {
            warnings += "OS 백그라운드 사용 '제한됨' 상태입니다. 앱 종료 시 정각 알람과 포그라운드 서비스 실행이 OS에 의해 차단됩니다."
        }
        if (appStandbyBucket >= 45) {
            warnings += "App Standby 버킷이 RESTRICTED 상태입니다. 시스템이 백그라운드 알람과 네트워크 실행을 엄격히 지연·차단합니다."
        } else if (appStandbyBucket == 40) {
            warnings += "App Standby 버킷이 RARE 상태입니다. 장시간 미사용 시 비정밀 알람·네트워크 실행 빈도가 낮아질 수 있습니다."
        }
        if (!canScheduleExactAlarms) {
            warnings += "정확한 알람(Alarms & reminders) 권한이 꺼져 있어 Doze 상태에서 예약 시각보다 수 분 지연(INEXACT) 실행될 수 있습니다."
        }
        if (!batteryOptimizationIgnored) {
            warnings += "배터리 최적화 예외가 해제되어 Doze 모드에서 백그라운드 대기·네트워크 소켓 유지가 제한될 수 있습니다."
        }
        if (isPowerSaveMode) {
            warnings += "기기 배터리 절약 모드가 켜져 있어 백그라운드 네트워크 및 대기 알람이 제한될 수 있습니다."
        }
        if (isDeviceIdleMode) {
            warnings += "현재 기기가 Doze 유휴 상태입니다. 정밀 알람(setAlarmClock) 및 배터리 예외 허용이 필요합니다."
        }
        if (!canPostNotifications) {
            warnings += "알림 권한이 꺼져 있어 백그라운드 실행 결과 및 놓친 예약 알림을 표시할 수 없습니다."
        }
        if (lastPolicyError.isNotBlank()) {
            warnings += "최근 OS 실행 제한 이력: $lastPolicyError"
        }

        val tier = when {
            isBackgroundRestricted || appStandbyBucket >= 45 -> "BLOCKED"
            !canScheduleExactAlarms ||
                !batteryOptimizationIgnored ||
                isPowerSaveMode ||
                appStandbyBucket == 40 ||
                !canPostNotifications ||
                lastPolicyError.isNotBlank() -> "DEGRADED"
            else -> "OPTIMAL"
        }

        val summary = when (tier) {
            "BLOCKED" -> "OS 백그라운드 제한으로 자동 실행이 차단될 수 있습니다."
            "DEGRADED" -> warnings.firstOrNull() ?: "일부 Android 절전/권한 설정 확인이 필요합니다."
            else -> "정밀 알람·배터리 예외·알림 권한이 모두 정상입니다."
        }

        val (guideTitle, guideSteps) = buildOemGuidance(manufacturer, brand)
        return RuntimePolicySnapshot(
            sdkInt = sdkInt,
            androidRelease = androidRelease,
            manufacturer = manufacturer,
            brand = brand,
            model = model,
            batteryOptimizationIgnored = batteryOptimizationIgnored,
            canScheduleExactAlarms = canScheduleExactAlarms,
            canPostNotifications = canPostNotifications,
            isPowerSaveMode = isPowerSaveMode,
            isDeviceIdleMode = isDeviceIdleMode,
            isBackgroundRestricted = isBackgroundRestricted,
            appStandbyBucket = appStandbyBucket,
            appStandbyBucketLabel = standbyBucketLabel(appStandbyBucket),
            lastAlarmMode = lastAlarmMode,
            lastPolicyError = lastPolicyError,
            executionTier = tier,
            summaryMessage = summary,
            warnings = warnings,
            oemGuideTitle = guideTitle,
            oemGuideSteps = guideSteps
        )
    }

    fun inspect(context: Context, prefs: SharedPreferences): RuntimePolicySnapshot {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        val actMgr = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager

        val batteryOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm != null) {
            runCatching { pm.isIgnoringBatteryOptimizations(context.packageName) }.getOrDefault(false)
        } else {
            true
        }
        val exactOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && am != null) {
            runCatching { am.canScheduleExactAlarms() }.getOrDefault(false)
        } else {
            true
        }
        val notificationsOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED &&
                NotificationManagerCompat.from(context).areNotificationsEnabled()
        } else {
            runCatching { NotificationManagerCompat.from(context).areNotificationsEnabled() }.getOrDefault(true)
        }
        val powerSave = pm?.let { runCatching { it.isPowerSaveMode }.getOrDefault(false) } ?: false
        val deviceIdle = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm != null) {
            runCatching { pm.isDeviceIdleMode }.getOrDefault(false)
        } else {
            false
        }
        val bgRestricted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && actMgr != null) {
            runCatching { actMgr.isBackgroundRestricted }.getOrDefault(false)
        } else {
            false
        }
        val bucket = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            runCatching {
                val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
                usm?.appStandbyBucket ?: -1
            }.getOrDefault(-1)
        } else {
            -1
        }

        return classifyPolicyStatus(
            sdkInt = Build.VERSION.SDK_INT,
            androidRelease = Build.VERSION.RELEASE ?: "",
            manufacturer = Build.MANUFACTURER ?: "",
            brand = Build.BRAND ?: "",
            model = Build.MODEL ?: "",
            batteryOptimizationIgnored = batteryOk,
            canScheduleExactAlarms = exactOk,
            canPostNotifications = notificationsOk,
            isPowerSaveMode = powerSave,
            isDeviceIdleMode = deviceIdle,
            isBackgroundRestricted = bgRestricted,
            appStandbyBucket = bucket,
            lastAlarmMode = prefs.getString(KEY_LAST_ALARM_MODE, "") ?: "",
            lastPolicyError = prefs.getString(KEY_LAST_POLICY_ERROR, "") ?: ""
        )
    }

    fun inspectNetworkState(context: Context): NetworkStateSnapshot {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return NetworkStateSnapshot(
                isOnline = true,
                transport = "UNKNOWN",
                isValidated = false,
                isMetered = false,
                summaryText = "네트워크 상태 확인 불가"
            )
        val caps = runCatching {
            val active = cm.activeNetwork ?: return@runCatching null
            cm.getNetworkCapabilities(active)
        }.getOrNull()

        if (caps == null || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
            return NetworkStateSnapshot(
                isOnline = false,
                transport = "OFFLINE",
                isValidated = false,
                isMetered = false,
                summaryText = "인터넷 연결 끊김 (오프라인)"
            )
        }

        val hasVpn = caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
        val transport = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> if (hasVpn) "WIFI_VPN" else "WIFI"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> if (hasVpn) "CELLULAR_VPN" else "CELLULAR"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ETHERNET"
            hasVpn -> "VPN"
            else -> "OTHER"
        }
        val validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        val metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        val label = when {
            transport.startsWith("WIFI") -> "Wi-Fi 연결됨"
            transport.startsWith("CELLULAR") -> "모바일 데이터 연결됨"
            transport == "ETHERNET" -> "유선 네트워크 연결됨"
            transport == "VPN" -> "VPN 연결됨"
            else -> "네트워크 연결됨"
        }
        val summary = if (validated) label else "$label (인터넷 검증 대기)"
        return NetworkStateSnapshot(
            isOnline = true,
            transport = transport,
            isValidated = validated,
            isMetered = metered,
            summaryText = summary
        )
    }
}
