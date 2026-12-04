package com.aurora.reservation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.Charset

class ServerEndpointConfigAndDetectorTest {

    @Test
    fun `validates and normalizes https URLs and blocks unsafe schemes`() {
        assertEquals("https://dbgta.or.kr", ServerEndpointConfig.normalizeAndValidateUrl("dbgta.or.kr/"))
        assertEquals("https://mirror.dbgta.or.kr", ServerEndpointConfig.normalizeAndValidateUrl("https://mirror.dbgta.or.kr/"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects non-loopback cleartext http`() {
        ServerEndpointConfig.normalizeAndValidateUrl("http://dbgta.or.kr")
    }

    @Test(expected = IllegalArgumentException::class)
    fun `blocks cross-origin SSRF in resolveSameHostPath`() {
        val cfg = ServerEndpointConfig()
        cfg.resolveSameHostPath("https://evil.example/steal_cookie.php")
    }

    @Test
    fun `resolves same-origin relative delete path cleanly`() {
        val cfg = ServerEndpointConfig()
        assertEquals(
            "https://dbgta.or.kr/m/sub01_07_02_save.php?mode=del&idx=12",
            cfg.resolveSameHostPath("sub01_07_02_save.php?mode=del&idx=12")
        )
    }

    @Test
    fun `detects custom form action from live loopback HTTP server`() {
        LocalTestHttpServer().use { server ->
            val euc = Charset.forName("EUC-KR")
            server.route("/m/sub01_07_01.html") {
                val html = """
                    <html><head><meta charset="euc-kr"></head>
                    <body><form name="reg" action="./sub01_99_save.php" method="post"></form></body></html>
                """.trimIndent().toByteArray(euc)
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = html
                )
            }
            server.route("/m/sub01_99_save.php") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "OK".toByteArray())
            }
            server.start()

            val detector = ServerEndpointDetector(allowLoopbackHttp = true)
            val result = detector.detect("http://127.0.0.1:${server.port}")
            assertTrue(result.success)
            assertEquals("http://127.0.0.1:${server.port}/m/sub01_99_save.php", result.saveUrl)
            assertEquals(200, result.responseCode)
            assertTrue(result.latencyMs >= 0L)
        }
    }

    @Test
    fun `detector rejects plain http remote host`() {
        val detector = ServerEndpointDetector(allowLoopbackHttp = false)
        val result = detector.detect("http://dbgta.or.kr")
        assertFalse(result.success)
    }

    @Test
    fun `clock skew adjustment and detection freshness respect bounds and toggles`() {
        val enabledCfg = ServerEndpointConfig(
            lastDetectedEpochMs = 1_000_000L,
            clockSkewMs = 350L,
            clockSyncEnabled = true
        )
        assertTrue(enabledCfg.isDetectionFresh(nowMs = 1_100_000L, maxAgeMs = 600_000L))
        assertFalse(enabledCfg.isDetectionFresh(nowMs = 1_700_000L, maxAgeMs = 600_000L))
        assertEquals(9_999_650L, enabledCfg.adjustTargetForClockSkew(10_000_000L))

        val disabledCfg = enabledCfg.copy(clockSyncEnabled = false)
        assertEquals(10_000_000L, disabledCfg.adjustTargetForClockSkew(10_000_000L))

        val tinySkewCfg = enabledCfg.copy(clockSkewMs = 40L)
        assertEquals(10_000_000L, tinySkewCfg.adjustTargetForClockSkew(10_000_000L))

        val outlierSkewCfg = enabledCfg.copy(clockSkewMs = 120_000L)
        assertEquals(10_000_000L, outlierSkewCfg.adjustTargetForClockSkew(10_000_000L))

        // Inverse recovery aligns symmetrically with MIN_APPLY_SKEW_MS..MAX_APPLY_SKEW_MS
        val adjusted = enabledCfg.adjustTargetForClockSkew(10_000_000L)
        assertEquals(10_000_000L, enabledCfg.estimateRawTargetFromAdjusted(adjusted))
        assertEquals(10_000_000L, tinySkewCfg.estimateRawTargetFromAdjusted(10_000_000L))
        assertEquals(10_000_000L, outlierSkewCfg.estimateRawTargetFromAdjusted(10_000_000L))
        assertEquals(10_000_000L, disabledCfg.estimateRawTargetFromAdjusted(10_000_000L))
    }

    @Test
    fun `detector skips earlier login and search forms to select schedule frm save endpoint`() {
        LocalTestHttpServer().use { server ->
            val euc = Charset.forName("EUC-KR")
            server.route("/m/sub01_07_01.html") {
                val html = """
                    <html><head><meta charset="euc-kr"></head>
                    <body>
                      <form name="searchFrm" action="/m/search.php" method="get"></form>
                      <form name="loginFrm" action="/m/login_check.php" method="post"></form>
                      <form name="frm" action="./sub01_88_save.php" method="post"></form>
                    </body></html>
                """.trimIndent().toByteArray(euc)
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = html
                )
            }
            server.route("/m/sub01_88_save.php") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "OK".toByteArray())
            }
            server.start()

            val detector = ServerEndpointDetector(allowLoopbackHttp = true)
            val result = detector.detect("http://127.0.0.1:${server.port}")
            assertTrue(result.success)
            assertEquals("http://127.0.0.1:${server.port}/m/sub01_88_save.php", result.saveUrl)
        }
    }
}
