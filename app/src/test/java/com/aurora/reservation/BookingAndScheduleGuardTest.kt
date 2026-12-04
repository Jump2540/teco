package com.aurora.reservation

import android.webkit.JavascriptInterface
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.Charset
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

class BookingAndScheduleGuardTest {

    @Test
    fun `evaluateScheduledClaim blocks both exact match and recalibrated shift double-fire within 30s`() {
        val originalTarget = 1_796_300_000_000L

        val (firstAllowed, lockTs) = StellaReservationService.evaluateScheduledClaim(
            isScheduled = true,
            claimedTs = 0L,
            scheduledTarget = originalTarget,
            requestTarget = originalTarget
        )
        assertTrue(firstAllowed)
        assertEquals(originalTarget, lockTs)

        val (exactDupAllowed, _) = StellaReservationService.evaluateScheduledClaim(
            isScheduled = false,
            claimedTs = lockTs,
            scheduledTarget = originalTarget,
            requestTarget = originalTarget
        )
        assertFalse(exactDupAllowed)

        val (skewDupAllowed, _) = StellaReservationService.evaluateScheduledClaim(
            isScheduled = false,
            claimedTs = lockTs,
            scheduledTarget = originalTarget - 2_400L,
            requestTarget = originalTarget - 2_400L
        )
        assertFalse(skewDupAllowed)

        val nextDayTarget = originalTarget + 86_400_000L
        val (nextAllowed, nextLock) = StellaReservationService.evaluateScheduledClaim(
            isScheduled = true,
            claimedTs = lockTs,
            scheduledTarget = nextDayTarget,
            requestTarget = nextDayTarget
        )
        assertTrue(nextAllowed)
        assertEquals(nextDayTarget, nextLock)
    }

    @Test
    fun `verifyBookingOnServer tracks partial vs full requested slot counts`() {
        val euc = Charset.forName("EUC-KR")
        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = """
                        <html><table>
                          <tr><td>2026-12-12</td><td>1코트 09 ~ 10, 10 ~ 11</td><td>접수</td></tr>
                        </table></html>
                    """.trimIndent().toByteArray(euc)
                )
            }
            server.start()
            val base = "http://127.0.0.1:${server.port}"
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val client = DbgtaHttpClient(allowLoopbackHttp = true)

            val full = client.verifyBookingOnServer(
                endpoints = endpoints,
                phpsessid = "p1",
                uniqid = "u1",
                targetDateStr = "2026-12-12",
                targetCourt = "1코트",
                targetTime1 = "09 ~ 10",
                targetTime2 = "10 ~ 11"
            )
            assertEquals("CONFIRMED", full.status)
            assertTrue(full.confirmedOnServer)
            assertEquals(2, full.requestedSlotsCount)
            assertEquals(2, full.matchedSlotsCount)
            assertFalse(full.partialMatch)

            val partial = client.verifyBookingOnServer(
                endpoints = endpoints,
                phpsessid = "p1",
                uniqid = "u1",
                targetDateStr = "2026-12-12",
                targetCourt = "1코트",
                targetTime1 = "09 ~ 10",
                targetTime2 = "13 ~ 14"
            )
            assertEquals("CONFIRMED", partial.status)
            assertTrue(partial.confirmedOnServer)
            assertEquals(2, partial.requestedSlotsCount)
            assertEquals(1, partial.matchedSlotsCount)
            assertTrue(partial.partialMatch)
        }
    }

    @Test
    fun `MainActivity AndroidBridge exposes no overloaded JavascriptInterface methods`() {
        val bridgeMethods = MainActivity.AndroidBridge::class.java.declaredMethods
            .filter { it.isAnnotationPresent(JavascriptInterface::class.java) }
        val overloaded = bridgeMethods.groupBy { it.name }.filterValues { it.size > 1 }
        assertTrue(
            "Android WebView Gin bridge breaks on overloaded @JavascriptInterface names: ${overloaded.keys}",
            overloaded.isEmpty()
        )
        val byName = bridgeMethods.associateBy { it.name }
        assertEquals(5, byName["saveAccountCredentialsNative"]?.parameterCount)
        assertEquals(10, byName["sendReservationNative"]?.parameterCount)
        assertEquals(3, byName["fetchDateSlotAvailabilityNative"]?.parameterCount)
        assertEquals(5, byName["scheduleReservationNative"]?.parameterCount)
        assertEquals(0, byName["isAnyExecutionActiveNative"]?.parameterCount)
        assertEquals(0, byName["getRuntimePolicyDiagnosticsNative"]?.parameterCount)
        assertEquals(0, byName["openAppBatterySettingsNative"]?.parameterCount)
        assertEquals(0, byName["openPowerSaverSettingsNative"]?.parameterCount)
        assertEquals(0, byName["clearRuntimePolicyErrorNative"]?.parameterCount)
    }

    @Test
    fun `cancelAndReleaseSource only releases matching source and protects active foreground batch`() {
        val fgFlag = AtomicBoolean(false)
        try {
            assertTrue(StellaReservationService.tryAcquireBatchExecution("FOREGROUND", fgFlag))
            StellaReservationService.cancelAndReleaseSource("BACKGROUND")
            assertTrue(
                "Service teardown releasing BACKGROUND must not wipe active FOREGROUND lock",
                StellaReservationService.isBatchRunning()
            )
            assertEquals("FOREGROUND", StellaReservationService.getActiveExecutionSource())
            assertFalse(fgFlag.get())

            StellaReservationService.cancelAndReleaseSource("FOREGROUND")
            assertFalse(StellaReservationService.isBatchRunning())
            assertTrue(fgFlag.get())
        } finally {
            StellaReservationService.releaseBatchExecution(fgFlag)
        }
    }

    @Test
    fun `tryAcquireBatchExecution enforces mutual exclusion across foreground and background sources`() {
        val fgFlag = AtomicBoolean(false)
        val bgFlag = AtomicBoolean(false)
        try {
            assertTrue(StellaReservationService.tryAcquireBatchExecution("FOREGROUND", fgFlag))
            assertTrue(StellaReservationService.isBatchRunning())
            assertEquals("FOREGROUND", StellaReservationService.getActiveExecutionSource())

            assertFalse(StellaReservationService.tryAcquireBatchExecution("BACKGROUND", bgFlag))
            assertTrue(StellaReservationService.cancelActiveBatchExecution())
            assertTrue(fgFlag.get())
            assertFalse(bgFlag.get())
        } finally {
            StellaReservationService.releaseBatchExecution(fgFlag)
        }

        assertFalse(StellaReservationService.isBatchRunning())
        try {
            assertTrue(StellaReservationService.tryAcquireBatchExecution("BACKGROUND", bgFlag))
            assertEquals("BACKGROUND", StellaReservationService.getActiveExecutionSource())
        } finally {
            StellaReservationService.releaseBatchExecution(bgFlag)
        }
        assertFalse(StellaReservationService.isBatchRunning())
    }

    @Test
    fun `awaitTargetTimestampOrCancel aborts prefire spin-wait immediately upon cancelAlarm cancellation`() {
        val nowMs = AtomicLong(1_800_000_000_000L)
        val targetTs = nowMs.get() + 2_000L
        val cancelFlag = AtomicBoolean(false)
        var ticks = 0
        val ok = StellaReservationService.awaitTargetTimestampOrCancel(
            targetTs = targetTs,
            cancelFlag = cancelFlag,
            clock = { nowMs.get() },
            sleeper = { step ->
                nowMs.addAndGet(step)
                ticks += 1
                if (ticks == 2) {
                    cancelFlag.set(true)
                }
            }
        )
        assertFalse("Cancellation during 2.5s pre-fire wait must abort before execution", ok)
        assertTrue("Clock must not have reached targetTs when cancelled early", nowMs.get() < targetTs)
    }
}
