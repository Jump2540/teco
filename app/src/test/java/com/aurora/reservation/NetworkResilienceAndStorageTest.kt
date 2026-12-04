package com.aurora.reservation

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.EOFException
import java.io.File
import java.net.ConnectException
import java.net.ServerSocket
import java.net.SocketException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.security.cert.CertificateException
import java.util.Base64
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.SSLHandshakeException

class NetworkResilienceAndStorageTest {

    private class TestCipher : SecretCipher {
        private val key: SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
        override fun encrypt(plainText: String): String {
            val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key) }
            val comb = c.iv + c.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
            return "v1:" + Base64.getEncoder().encodeToString(comb)
        }

        override fun decrypt(cipherPayload: String): String {
            val comb = Base64.getDecoder().decode(cipherPayload.removePrefix("v1:"))
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, comb.copyOfRange(0, 12)))
            return String(c.doFinal(comb.copyOfRange(12, comb.size)), StandardCharsets.UTF_8)
        }
    }

    private class MemoryVaultStore : VaultStore {
        private val map = linkedMapOf<String, String>()
        override fun getString(key: String): String? = map[key]
        override fun putString(key: String, value: String) {
            map[key] = value
        }

        override fun remove(key: String) {
            map.remove(key)
        }

        override fun keys(): Set<String> = map.keys.toSet()
    }

    private fun testEndpoints(port: Int, detectMs: Long = System.currentTimeMillis()): ServerEndpointConfig {
        val base = "http://127.0.0.1:$port"
        return ServerEndpointConfig(
            baseUrl = base,
            saveUrl = "$base/m/sub01_07_01_save.php",
            scheduleUrl = "$base/m/sub01_07_01.html",
            autoDetect = false,
            lastDetectedEpochMs = detectMs
        )
    }

    @Test
    fun `http error codes 400 401 403 404 429 500 503 are classified accurately across client and detector`() {
        val statusToHandle = AtomicInteger(400)
        val retryAfterHeader = CopyOnWriteArrayList<String>()

        LocalTestHttpServer().use { server ->
            val respondStatus: (LocalTestHttpServer.TestRequest) -> LocalTestHttpServer.TestResponse = {
                val code = statusToHandle.get()
                val hdrs = if (retryAfterHeader.isNotEmpty()) {
                    mapOf("Retry-After" to listOf(retryAfterHeader.last()))
                } else {
                    emptyMap()
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = code,
                    headers = hdrs,
                    body = "err-$code".toByteArray(StandardCharsets.UTF_8)
                )
            }
            server.route("/m/sub01_07_01_save.php", respondStatus)
            server.route("/m/sub01_07_02.html", respondStatus)
            server.route("/m/sub01_07_02_save.php", respondStatus)
            server.route("/m/sub01_07_01.html", respondStatus)
            server.route("/m/login.php", respondStatus)
            server.start()

            val client = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 1500, readTimeoutMs = 1500)
            val detector = ServerEndpointDetector(allowLoopbackHttp = true)
            val ep = testEndpoints(server.port)

            // 400, 404: permanent/client error, not session expired, not ambiguous
            for (code in listOf(400, 404)) {
                statusToHandle.set(code)
                val sendRes = client.sendReservation(
                    ep.saveUrl, ep.scheduleUrl, ep.baseUrl, "php1", "uniq1", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
                )
                assertFalse("HTTP $code send must fail", sendRes.isSuccess)
                assertEquals(code, sendRes.statusCode)
                assertFalse("HTTP $code is not session expiry", sendRes.isSessionExpired)
                assertFalse("HTTP $code is not ambiguous outcome", sendRes.isAmbiguousOutcome)

                val pingRes = client.ping(ep)
                assertFalse("HTTP $code ping must fail", pingRes.success)

                val detRes = detector.detect(ep.baseUrl)
                assertFalse("HTTP $code detector must fail", detRes.success)
            }

            // 401, 403: session expiry / auth restriction, not ambiguous
            for (code in listOf(401, 403)) {
                statusToHandle.set(code)
                val sendRes = client.sendReservation(
                    ep.saveUrl, ep.scheduleUrl, ep.baseUrl, "php1", "uniq1", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
                )
                assertFalse(sendRes.isSuccess)
                assertTrue("HTTP $code must flag isSessionExpired on send", sendRes.isSessionExpired)
                assertFalse(sendRes.isAmbiguousOutcome)

                val fetchRes = client.fetchReservations(ep, "php1", "uniq1")
                assertFalse(fetchRes.success)
                assertTrue("HTTP $code must flag isSessionExpired on fetch", fetchRes.isSessionExpired)

                val cancelRes = client.cancelReservation(ep, "sub01_07_02_save.php?idx=1", "php1", "uniq1")
                assertFalse(cancelRes.success)
                assertTrue("HTTP $code must flag isSessionExpired on cancel", cancelRes.isSessionExpired)
            }

            // 429 with Retry-After header
            statusToHandle.set(429)
            retryAfterHeader.add("2")
            val res429 = client.sendReservation(
                ep.saveUrl, ep.scheduleUrl, ep.baseUrl, "php1", "uniq1", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
            )
            assertFalse(res429.isSuccess)
            assertEquals(429, res429.statusCode)
            assertTrue("HTTP 429 must set isRateLimited", res429.isRateLimited)
            assertEquals(2000L, res429.retryAfterMs)
            assertFalse("HTTP 429 should not falsely trigger ambiguous verification", res429.isAmbiguousOutcome)

            // 500, 503: server-side failure AFTER POST is ambiguous and needs verification
            for (code in listOf(500, 503)) {
                statusToHandle.set(code)
                retryAfterHeader.clear()
                if (code == 503) retryAfterHeader.add("1")
                val res5xx = client.sendReservation(
                    ep.saveUrl, ep.scheduleUrl, ep.baseUrl, "php1", "uniq1", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
                )
                assertFalse(res5xx.isSuccess)
                assertEquals(code, res5xx.statusCode)
                assertTrue("HTTP $code POST must flag isAmbiguousOutcome", res5xx.isAmbiguousOutcome)
                if (code == 503) assertEquals(1000L, res5xx.retryAfterMs)

                val loginRes = client.login(ep, "user1", "pw1")
                assertFalse("Login HTTP $code must fail cleanly", loginRes.success)
            }
        }
    }

    @Test
    fun `network exceptions classify DNS TLS timeout EOF and distinguish pre-send vs post-send ambiguity`() {
        assertTrue(DbgtaHttpClient.classifyNetworkException(UnknownHostException("bad.host")).contains("DNS"))
        assertTrue(DbgtaHttpClient.classifyNetworkException(SSLHandshakeException("cert fail")).contains("TLS"))
        assertTrue(DbgtaHttpClient.classifyNetworkException(CertificateException("untrusted")).contains("TLS"))
        assertTrue(DbgtaHttpClient.classifyNetworkException(SocketTimeoutException("connect timed out")).contains("접속 시간 초과"))
        assertTrue(
            DbgtaHttpClient.classifyNetworkException(SocketTimeoutException("Read timed out"), afterBodySent = true)
                .contains("실서버 반영 확인")
        )
        assertTrue(DbgtaHttpClient.classifyNetworkException(ConnectException("refused")).contains("오프라인"))
        assertTrue(
            DbgtaHttpClient.classifyNetworkException(EOFException("eof"), afterBodySent = true)
                .contains("응답 유실")
        )
        assertTrue(DbgtaHttpClient.classifyNetworkException(SocketException("reset")).contains("소켓"))

        // Closed port -> ConnectException (pre-send, never ambiguous)
        val closedPort = ServerSocket(0).use { it.localPort }
        val client = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 400, readTimeoutMs = 250)
        val closedEp = testEndpoints(closedPort)
        val refused = client.sendReservation(
            closedEp.saveUrl, closedEp.scheduleUrl, closedEp.baseUrl, "p", "u", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
        )
        assertFalse(refused.isSuccess)
        assertFalse("Pre-send ConnectException must never be marked ambiguous", refused.isAmbiguousOutcome)

        // Slow server -> read timeout after POST body written -> MUST be ambiguous and single-shot
        val postHits = AtomicInteger(0)
        val fetchHits = AtomicInteger(0)
        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                val n = postHits.incrementAndGet()
                if (n == 1) {
                    LocalTestHttpServer.TestResponse(delayMs = 700L, statusCode = 200, body = "OK".toByteArray())
                } else {
                    LocalTestHttpServer.TestResponse(closeWithoutResponse = true)
                }
            }
            // Idempotent GET encounters stale socket EOF once, then recovers on automatic 1x retry
            server.route("/m/sub01_07_02.html") {
                val n = fetchHits.incrementAndGet()
                if (n == 1) {
                    LocalTestHttpServer.TestResponse(closeWithoutResponse = true)
                } else {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=utf-8")),
                        body = "<p>예약 내역이 없습니다.</p>".toByteArray(StandardCharsets.UTF_8)
                    )
                }
            }
            server.start()
            val ep = testEndpoints(server.port)

            val timedOut = client.sendReservation(
                ep.saveUrl, ep.scheduleUrl, ep.baseUrl, "p", "u", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
            )
            assertFalse(timedOut.isSuccess)
            assertTrue("Read timeout after POST body write must be ambiguous", timedOut.isAmbiguousOutcome)
            assertEquals("POST must never blindly retry on timeout", 1, postHits.get())

            val wireLost = client.sendReservation(
                ep.saveUrl, ep.scheduleUrl, ep.baseUrl, "p", "u", "2코트", "2026-12-10", "07 ~ 08", "선택안함"
            )
            assertFalse(wireLost.isSuccess)
            assertTrue("EOF after POST body write must be ambiguous", wireLost.isAmbiguousOutcome)
            assertEquals("POST must never retry on wire EOF", 2, postHits.get())

            val recoveredFetch = client.fetchReservations(ep, "p", "u")
            assertTrue("Idempotent GET should recover after 1 stale socket EOF", recoveredFetch.success)
            assertEquals(2, fetchHits.get())
        }
    }

    @Test
    fun `html layout change is surfaced cleanly instead of silent empty or fake open, and response read is bounded`() {
        val unknownHtml = "<html><body><div class='spa-v2-shell'>UI Updated</div></body></html>"
        val slotRes = DbgtaHttpClient.parseScheduleAvailability(unknownHtml, "2026-12-10")
        assertFalse(slotRes.success)
        assertEquals("LAYOUT_CHANGED", slotRes.dateStatus)

        // Bounded stream read prevents OOM
        val bigStream = ByteArrayInputStream(ByteArray(4096) { 0x41 })
        val bounded = DbgtaHttpClient.readBoundedBytes(bigStream, maxBytes = 512)
        assertEquals(512, bounded.size)

        val euc = Charset.forName("EUC-KR")
        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = unknownHtml.toByteArray(euc)
                )
            }
            server.start()

            val client = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 1000, readTimeoutMs = 1000)
            val ep = testEndpoints(server.port)

            val fetch = client.fetchReservations(ep, "php", "uniq")
            assertFalse("Changed HTML without table/empty marker must not pretend success", fetch.success)
            assertTrue(fetch.message.contains("HTML 구조 변경"))

            val verify = client.verifyBookingOnServer(ep, "php", "uniq", "2026-12-10", "2코트", "07 ~ 08", "선택안함")
            assertFalse(verify.confirmedOnServer)
            assertEquals("UNVERIFIED", verify.status)
        }
    }

    @Test
    fun `parallel coordinator honors HTTP 429 Retry-After backoff without burst retries`() {
        val saveHits = AtomicInteger(0)
        val euc = Charset.forName("EUC-KR")
        val delays = CopyOnWriteArrayList<Long>()

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                val n = saveHits.incrementAndGet()
                if (n == 1) {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 429,
                        headers = mapOf("Retry-After" to listOf("2")),
                        body = "rate limited".toByteArray(euc)
                    )
                } else {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                        body = "<script>alert('신청이 완료되었습니다.');</script>".toByteArray(euc)
                    )
                }
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-10</td><td>2코트 07:00~08:00</td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val store = MemoryVaultStore()
            val vault = CredentialVault(store, TestCipher())
            vault.saveCredentials("acc_rl", userPw = "pw1234", phpsessid = "php_ok", uniqid = "uniq_ok", userId = "user1")

            val client = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 1500, readTimeoutMs = 1500)
            val detector = ServerEndpointDetector(allowLoopbackHttp = true)
            val coordinator = ParallelAgentCoordinator(
                httpClient = client,
                endpointDetector = detector,
                vault = vault,
                sleeper = { ms -> delays.add(ms) }
            )
            val tasks = JSONArray().put(
                JSONObject().apply {
                    put("accountId", "acc_rl")
                    put("name", "rate-limit-task")
                    put("userId", "user1")
                    put("date", "2026-12-10")
                    put("court", "2코트")
                    put("time1", "07 ~ 08")
                    put("time2", "선택안함")
                }
            ).toString()

            val out = coordinator.execute(
                tasksJson = tasks,
                retryCount = 2,
                initialEndpoints = testEndpoints(server.port),
                rawConfig = AgentSwarmConfig(agentCount = 1, enableScout = false)
            )
            assertEquals(1, out.successCount)
            assertEquals(2, saveHits.get())
            assertTrue("Expected Retry-After 2000ms delay, got $delays", delays.contains(2000L))
        }
    }

    @Test
    fun `credential vault stays consistent under concurrent writes preserves cookies on blank update and heals corrupt blob`() {
        val store = MemoryVaultStore()
        val vault = CredentialVault(store, TestCipher())
        val threads = 8
        val pool = Executors.newFixedThreadPool(threads)
        val latch = CountDownLatch(1)
        val done = CountDownLatch(threads)
        val errors = CopyOnWriteArrayList<Throwable>()

        for (t in 0 until threads) {
            pool.execute {
                try {
                    latch.await()
                    repeat(25) { iter ->
                        vault.saveCredentials(
                            accountId = "shared_acc",
                            userPw = "pw_final",
                            phpsessid = if (iter % 2 == 0) "sess_$t" else null,
                            uniqid = null,
                            userId = "user_shared"
                        )
                        vault.updateCookies("shared_acc", phpsessid = "cookie_$t", uniqid = "uniq_$t")
                    }
                } catch (e: Throwable) {
                    errors.add(e)
                } finally {
                    done.countDown()
                }
            }
        }
        latch.countDown()
        assertTrue(done.await(10, TimeUnit.SECONDS))
        pool.shutdownNow()
        assertTrue("No concurrency errors expected: $errors", errors.isEmpty())

        val finalSecrets = vault.getCredentials("shared_acc")
        assertNotNull(finalSecrets)
        assertEquals("pw_final", finalSecrets?.userPw)
        assertEquals("user_shared", finalSecrets?.userId)
        assertTrue(finalSecrets?.phpsessid?.isNotBlank() == true)

        // Blank cookie update must never wipe existing valid session
        vault.updateCookies("shared_acc", phpsessid = "", uniqid = "")
        val preserved = vault.getCredentials("shared_acc")
        assertEquals(finalSecrets?.phpsessid, preserved?.phpsessid)
        assertEquals(finalSecrets?.uniqid, preserved?.uniqid)

        // Explicit clear wipes cookies only
        vault.clearSessionCookies("shared_acc")
        val cleared = vault.getCredentials("shared_acc")
        assertEquals("pw_final", cleared?.userPw)
        assertEquals("", cleared?.phpsessid)
        assertEquals("", cleared?.uniqid)

        // Corrupt ciphertext in store returns null safely and heals on next save
        val corruptKey = store.keys().first()
        store.putString(corruptKey, "not-valid-base64-cipher!!!")
        assertNull(vault.getCredentials("shared_acc"))
        vault.saveCredentials("shared_acc", userPw = "rehealed_pw", phpsessid = null, uniqid = null, userId = "user_shared")
        assertEquals("rehealed_pw", vault.getCredentials("shared_acc")?.userPw)
    }

    @Test
    fun `app update check rejects malformed JSON or HTML responses and cleans partial download on HTTP error`() {
        val manifestBody = AtomicInteger(0)
        val tmpDir: File = Files.createTempDirectory("teco_upd_test").toFile()
        try {
            LocalTestHttpServer().use { server ->
                server.route("/update.json") {
                    when (manifestBody.get()) {
                        0 -> LocalTestHttpServer.TestResponse(200, body = "<html>502 Bad Gateway</html>".toByteArray())
                        else -> LocalTestHttpServer.TestResponse(200, body = "{\"versionCode\": 9".toByteArray())
                    }
                }
                server.route("/fail.apk") {
                    LocalTestHttpServer.TestResponse(statusCode = 500, body = "oops".toByteArray())
                }
                server.start()

                val http = AppUpdateHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 1000, readTimeoutMs = 1000)
                val cfg = AppUpdateConfig(
                    sourceMode = AppUpdateConfig.SOURCE_CUSTOM_MANIFEST,
                    customManifestUrl = "http://127.0.0.1:${server.port}/update.json"
                )

                manifestBody.set(0)
                val htmlRes = http.checkForUpdate(cfg, "2.0.0", 20, manual = true)
                assertFalse(htmlRes.success)
                assertTrue(htmlRes.errorMessage.contains("JSON"))

                manifestBody.set(1)
                val truncRes = http.checkForUpdate(cfg, "2.0.0", 20, manual = true)
                assertFalse(truncRes.success)
                assertTrue(truncRes.errorMessage.contains("JSON"))

                val manifest = AppUpdateManifest(
                    versionCode = 99,
                    versionName = "9.9.0",
                    apkUrl = "http://127.0.0.1:${server.port}/fail.apk"
                )
                var threw = false
                try {
                    http.downloadAndVerifyApk(
                        manifest = manifest,
                        updatesDir = tmpDir,
                        sourceMode = AppUpdateConfig.SOURCE_CUSTOM_MANIFEST
                    )
                } catch (_: Exception) {
                    threw = true
                }
                assertTrue("HTTP 500 APK download must throw", threw)
                val leftovers = tmpDir.listFiles()?.toList().orEmpty()
                assertTrue("No partial .apk or .part should remain on error: $leftovers", leftovers.isEmpty())
            }
        } finally {
            tmpDir.deleteRecursively()
        }
    }
}
