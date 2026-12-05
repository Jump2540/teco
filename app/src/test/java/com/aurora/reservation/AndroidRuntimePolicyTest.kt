package com.aurora.reservation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AndroidRuntimePolicyTest {

    private fun baseSnapshot(
        sdkInt: Int = 35,
        androidRelease: String = "15",
        manufacturer: String = "Google",
        brand: String = "google",
        model: String = "Pixel 8",
        batteryOptimizationIgnored: Boolean = true,
        canScheduleExactAlarms: Boolean = true,
        canPostNotifications: Boolean = true,
        isPowerSaveMode: Boolean = false,
        isDeviceIdleMode: Boolean = false,
        isBackgroundRestricted: Boolean = false,
        appStandbyBucket: Int = 10,
        lastAlarmMode: String = "ALARM_CLOCK",
        lastPolicyError: String = ""
    ): RuntimePolicySnapshot = AndroidRuntimePolicy.classifyPolicyStatus(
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
        lastAlarmMode = lastAlarmMode,
        lastPolicyError = lastPolicyError
    )

    @Test
    fun `classifyPolicyStatus distinguishes OPTIMAL, DEGRADED, and BLOCKED tiers accurately`() {
        val optimal = baseSnapshot()
        assertEquals("OPTIMAL", optimal.executionTier)
        assertEquals("ACTIVE", optimal.appStandbyBucketLabel)
        assertTrue(optimal.warnings.isEmpty())

        val powerSaverDegraded = baseSnapshot(isPowerSaveMode = true)
        assertEquals("DEGRADED", powerSaverDegraded.executionTier)
        assertTrue(powerSaverDegraded.warnings.isNotEmpty())

        val exactAlarmDenied = baseSnapshot(canScheduleExactAlarms = false)
        assertEquals("DEGRADED", exactAlarmDenied.executionTier)
        assertTrue(exactAlarmDenied.warnings.any { it.contains("INEXACT") })

        val standbyRare = baseSnapshot(appStandbyBucket = 40)
        assertEquals("DEGRADED", standbyRare.executionTier)
        assertEquals("RARE", standbyRare.appStandbyBucketLabel)

        val policyErrorDegraded = baseSnapshot(lastPolicyError = "ForegroundServiceStartNotAllowedException")
        assertEquals("DEGRADED", policyErrorDegraded.executionTier)
        assertTrue(policyErrorDegraded.warnings.any { it.contains("ForegroundServiceStartNotAllowedException") })

        val bgBlocked = baseSnapshot(isBackgroundRestricted = true)
        assertEquals("BLOCKED", bgBlocked.executionTier)
        assertTrue(bgBlocked.warnings.isNotEmpty())

        val standbyRestricted = baseSnapshot(appStandbyBucket = 45)
        assertEquals("BLOCKED", standbyRestricted.executionTier)
        assertEquals("RESTRICTED", standbyRestricted.appStandbyBucketLabel)
    }

    @Test
    fun `buildOemGuidance covers major Android OEM background restriction policies`() {
        val (samsungTitle, samsungSteps) = AndroidRuntimePolicy.buildOemGuidance("Samsung", "samsung")
        assertTrue(samsungTitle.contains("One UI") || samsungTitle.contains("삼성"))
        assertTrue(samsungSteps.contains("절전") || samsungSteps.contains("배터리"))

        val (xiaomiTitle, xiaomiSteps) = AndroidRuntimePolicy.buildOemGuidance("Xiaomi", "Redmi")
        assertTrue(xiaomiTitle.contains("MIUI") || xiaomiTitle.contains("샤오미"))
        assertTrue(xiaomiSteps.contains("자동 시작") || xiaomiSteps.contains("제한 없음"))

        val (oppoTitle, oppoSteps) = AndroidRuntimePolicy.buildOemGuidance("OnePlus", "OnePlus")
        assertTrue(oppoTitle.contains("OnePlus") || oppoTitle.contains("OPPO"))
        assertTrue(oppoSteps.contains("백그라운드"))

        val (vivoTitle, vivoSteps) = AndroidRuntimePolicy.buildOemGuidance("vivo", "iQOO")
        assertTrue(vivoTitle.contains("Vivo") || vivoTitle.contains("iQOO"))
        assertTrue(vivoSteps.contains("백그라운드"))

        val (huaweiTitle, huaweiSteps) = AndroidRuntimePolicy.buildOemGuidance("HUAWEI", "HONOR")
        assertTrue(huaweiTitle.contains("Honor") || huaweiTitle.contains("화웨이"))
        assertTrue(huaweiSteps.contains("백그라운드"))

        val (pixelTitle, pixelSteps) = AndroidRuntimePolicy.buildOemGuidance("Google", "google")
        assertFalse(pixelTitle.isBlank())
        assertTrue(pixelSteps.contains("Unrestricted") || pixelSteps.contains("제한 없음"))
    }

    @Test
    fun `toJson serializes all policy fields needed by WebView UI`() {
        val snap = baseSnapshot(
            manufacturer = "Samsung",
            brand = "samsung",
            model = "SM-S928N",
            isPowerSaveMode = true,
            lastAlarmMode = "INEXACT_FALLBACK",
            lastPolicyError = "SCHEDULE_EXACT_ALARM denied"
        )
        val obj = snap.toJson()
        assertEquals("DEGRADED", obj.getString("executionTier"))
        assertEquals("Samsung", obj.getString("manufacturer"))
        assertEquals("SM-S928N", obj.getString("model"))
        assertTrue(obj.getBoolean("isPowerSaveMode"))
        assertFalse(obj.getBoolean("isBackgroundRestricted"))
        assertEquals("INEXACT_FALLBACK", obj.getString("lastAlarmMode"))
        assertEquals("SCHEDULE_EXACT_ALARM denied", obj.getString("lastPolicyError"))
        assertTrue(obj.getJSONArray("warnings").length() >= 2)
        assertTrue(obj.getString("oemGuideTitle").isNotBlank())
        assertTrue(obj.getString("oemGuideSteps").isNotBlank())
    }

    @Test
    fun `resolveHapticFeedbackCode maps tactile categories cleanly across Android API levels`() {
        assertEquals(
            android.view.HapticFeedbackConstants.CLOCK_TICK,
            MainActivity.resolveHapticFeedbackCode("tick", 35)
        )
        assertEquals(
            android.view.HapticFeedbackConstants.CONFIRM,
            MainActivity.resolveHapticFeedbackCode("confirm", 35)
        )
        assertEquals(
            android.view.HapticFeedbackConstants.VIRTUAL_KEY,
            MainActivity.resolveHapticFeedbackCode("confirm", 29)
        )
        assertEquals(
            android.view.HapticFeedbackConstants.REJECT,
            MainActivity.resolveHapticFeedbackCode("reject", 35)
        )
        assertEquals(
            android.view.HapticFeedbackConstants.LONG_PRESS,
            MainActivity.resolveHapticFeedbackCode("reject", 29)
        )
        assertEquals(
            android.view.HapticFeedbackConstants.VIRTUAL_KEY,
            MainActivity.resolveHapticFeedbackCode("tap", 35)
        )
        assertEquals(
            android.view.HapticFeedbackConstants.VIRTUAL_KEY,
            MainActivity.resolveHapticFeedbackCode(null, 35)
        )
    }
}
