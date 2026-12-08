package com.aurora.reservation

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets
import java.util.Base64
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class DbgtaHttpClientAndBatchRunnerTest {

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

    private class MemStore : VaultStore {
        val m = mutableMapOf<String, String>()
        override fun getString(key: String) = m[key]
        override fun putString(key: String, value: String) { m[key] = value }
        override fun remove(key: String) { m.remove(key) }
        override fun keys() = m.keys.toSet()
    }

    @Test
    fun `login, fetch, cancel, ping, and retry batch execution work across EUC-KR endpoints`() {
        val euc = Charset.forName("EUC-KR")
        val saveHits = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf(
                        "Set-Cookie" to listOf(
                            "PHPSESSID=sess_test_111; path=/",
                            "uniq_id=uniq_test_222; path=/"
                        )
                    ),
                    body = "login".toByteArray(euc)
                )
            }
            server.route("/m/login_check.php") { req ->
                val bodyStr = req.body.toString(euc)
                val msg = if (bodyStr.contains("passwd=goodpw")) "OK" else "비밀번호가 일치하지 않습니다."
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = msg.toByteArray(euc)
                )
            }
            server.route("/m/index.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    body = "<a href='logout.php'>로그아웃</a>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-15</td><td>2코트 09:00~11:00</td></tr></table></html>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02_save.php") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                val msg = if (cookie.contains("PHPSESSID=sess_test_111")) "취소됨" else "로그인 후 이용하세요."
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = msg.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Date" to listOf("Fri, 27 Nov 2026 12:00:00 GMT")),
                    body = "<form action='sub01_07_01_save.php'></form>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") {
                val n = saveHits.incrementAndGet()
                // 1st attempt fails in EUC-KR ("권한이 없"), 2nd succeeds, 3rd skipped!
                val bytes = if (n == 1) {
                    "권한이 없습니다.".toByteArray(euc)
                } else {
                    "예약 완료".toByteArray(euc)
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = bytes
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = true
            )
            val client = DbgtaHttpClient(allowLoopbackHttp = true)

            val badLogin = client.login(endpoints, "user1", "wrong")
            assertFalse(badLogin.success)
            assertTrue(badLogin.message.contains("일치하지"))

            val okLogin = client.login(endpoints, "user1", "goodpw")
            assertTrue(okLogin.success)
            assertEquals("sess_test_111", okLogin.phpsessid)
            assertEquals("uniq_test_222", okLogin.uniqid)

            val fetched = client.fetchReservations(endpoints, okLogin.phpsessid, okLogin.uniqid)
            assertTrue(fetched.success)
            assertTrue(fetched.html.contains("2코트"))

            val cancelled = client.cancelReservation(
                endpoints,
                "sub01_07_02_save.php?mode=del&idx=9",
                okLogin.phpsessid,
                okLogin.uniqid
            )
            assertTrue(cancelled.success)

            val pingRes = client.ping(endpoints)
            assertTrue(pingRes.success)
            assertEquals(200, pingRes.statusCode)
            assertTrue(pingRes.serverDateEpochMs > 0L)

            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_1", "goodpw", okLogin.phpsessid, okLogin.uniqid)
            val scrubbedTasks = vault.scrubTasksJson(
                """[{"accountId":"acc_1","name":"테스터","userId":"user1","court":"2코트","date":"2026-12-15","time1":"09","time2":"10"}]"""
            )

            val runner = ReservationBatchRunner(
                httpClient = client,
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                sleeper = {},
                clock = { KstClock.parseYmdToKstMidnightMs("2026-11-27")!! }
            )
            val output = runner.runBatch(scrubbedTasks, retryCount = 3, initialEndpoints = endpoints)

            assertEquals(2, saveHits.get())
            assertEquals(1, output.successCount)
            assertEquals(0, output.failCount)
            val reportJson = JSONObject(output.reportJson)
            assertEquals("COMPLETED", reportJson.getJSONArray("items").getJSONObject(0).getString("status"))
        }
    }

    @Test
    fun `buildReservationPostBody matches live dbgta form schema and handles alert and 302 login failures`() {
        val body = DbgtaHttpClient.buildReservationPostBody("3코트", "2026-12-06", "07 ~ 08", "08 ~ 09")
        assertTrue(body.contains("c1_t1_value=&"))
        assertTrue(body.contains("c2_t1_value=&"))
        assertTrue(body.contains("c3_t1_value=07+%7E+08%2C08+%7E+09%2C&"))
        assertTrue(body.contains("c4_t1_value=&"))
        assertTrue(body.contains("c3_t1=07+%7E+08&c3_t1=08+%7E+09&"))

        val alertAnalysis = DbgtaHttpClient.analyzeServerFailure(
            "<script>alert('2시간 이상 예약 할수없습니다.');</script>"
        )
        assertTrue(alertAnalysis != null && !alertAnalysis.isSessionExpired)
        assertEquals("2시간 이상 예약 할수없습니다.", alertAnalysis!!.message)

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 302,
                    headers = mapOf("Location" to listOf("/m/login.php")),
                    body = ByteArray(0)
                )
            }
            server.start()
            val url = "http://127.0.0.1:${server.port}/m/sub01_07_01_save.php"
            val client = DbgtaHttpClient(allowLoopbackHttp = true)
            val res = client.sendReservation(
                targetUrl = url,
                refererUrl = "http://127.0.0.1:${server.port}/m/sub01_07_01.html",
                originUrl = "http://127.0.0.1:${server.port}",
                phpsessid = "s1",
                uniqid = "u1",
                courtNumber = "2코트",
                dateStr = "2026-12-06",
                time1 = "07 ~ 08",
                time2 = "선택안함"
            )
            assertFalse(res.isSuccess)
            assertTrue(res.isSessionExpired)
            assertEquals(302, res.statusCode)
        }
    }

    @Test
    fun `batch runner skips fresh pre-detect, heals 404 endpoint, relogins expired session, and executes round concurrently`() {
        val euc = Charset.forName("EUC-KR")
        val detectHits = AtomicInteger(0)
        val inFlight = AtomicInteger(0)
        val maxInFlight = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Set-Cookie" to listOf("PHPSESSID=fresh_php_999; path=/", "uniq_id=fresh_uniq_999; path=/")),
                    body = "login".toByteArray(euc)
                )
            }
            server.route("/m/login_check.php") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "OK".toByteArray(euc))
            }
            server.route("/m/index.html") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "<a href='logout.php'>로그아웃</a>".toByteArray(euc))
            }
            server.route("/m/sub01_07_01.html") {
                detectHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    body = "<form action='./sub01_99_save.php'></form>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_99_save.php") { req ->
                val cur = inFlight.incrementAndGet()
                maxInFlight.updateAndGet { prev -> maxOf(prev, cur) }
                try {
                    Thread.sleep(120)
                    val cookie = req.headers["cookie"].orEmpty()
                    if (cookie.contains("PHPSESSID=stale_php")) {
                        LocalTestHttpServer.TestResponse(
                            statusCode = 200,
                            headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                            body = "<script>alert('로그인 후 이용하세요.');</script>".toByteArray(euc)
                        )
                    } else {
                        LocalTestHttpServer.TestResponse(
                            statusCode = 200,
                            headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                            body = "예약 완료".toByteArray(euc)
                        )
                    }
                } finally {
                    inFlight.decrementAndGet()
                }
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_1", "pw1", "stale_php", "u1", userId = "user1")
            vault.saveCredentials("acc_2", "pw2", "valid_php_2", "u2", userId = "user2")
            vault.saveCredentials("acc_3", "pw3", "valid_php_3", "u3", userId = "user3")

            val tasksJson = """
                [
                  {"accountId":"acc_1","name":"홍길동","userId":"user1","court":"1코트","date":"2026-12-10","time1":"07 ~ 08","time2":"선택안함"},
                  {"accountId":"acc_2","name":"김철수","userId":"user2","court":"2코트","date":"2026-12-10","time1":"08 ~ 09","time2":"09 ~ 10"},
                  {"accountId":"acc_3","name":"이영희","userId":"user3","court":"3코트","date":"2026-12-10","time1":"10 ~ 11","time2":"선택안함"}
                ]
            """.trimIndent()

            // Fresh timestamp skips pre-detect GET before attempt 1, 404 heals on attempt 1 -> attempt 2 succeeds concurrently
            val nowMs = 5_000_000L
            val initialEndpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/old_404_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = true,
                lastDetectedEpochMs = nowMs - 30_000L
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                sleeper = {},
                clock = { nowMs }
            )
            val output = runner.runBatch(tasksJson, retryCount = 2, initialEndpoints = initialEndpoints)

            assertEquals("$base/m/sub01_99_save.php", output.updatedEndpoints.saveUrl)
            assertEquals(1, detectHits.get())
            assertEquals(3, output.successCount)
            assertEquals(0, output.failCount)
            assertTrue("Expected concurrent execution in round, saw maxInFlight=${maxInFlight.get()}", maxInFlight.get() >= 2)
            assertEquals("fresh_php_999", vault.getCredentials("acc_1")!!.phpsessid)
        }
    }

    @Test
    fun `sendReservation defaults to multipart-form-data and accepts PHPSESSID without uniq_id`() {
        var capturedContentType = ""
        var capturedCookie = ""
        var capturedBody = ""

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") { req ->
                capturedContentType = req.headers["content-type"].orEmpty()
                capturedCookie = req.headers["cookie"].orEmpty()
                capturedBody = req.body.toString(StandardCharsets.UTF_8)
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=utf-8")),
                    body = "<script>alert('예약이 완료되었습니다.');</script>".toByteArray(StandardCharsets.UTF_8)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val client = DbgtaHttpClient(allowLoopbackHttp = true)
            val res = client.sendReservation(
                targetUrl = "$base/m/sub01_07_01_save.php",
                refererUrl = "$base/m/sub01_07_01.html",
                originUrl = base,
                phpsessid = "php_only_cookie_77",
                uniqid = "",
                courtNumber = "3코트",
                dateStr = "2026-12-04",
                time1 = "07 ~ 08",
                time2 = "08 ~ 09"
            )

            assertTrue(res.isSuccess)
            assertTrue("Expected multipart content-type, got $capturedContentType", capturedContentType.startsWith("multipart/form-data; boundary=----TecoFormBoundary"))
            assertEquals("PHPSESSID=php_only_cookie_77", capturedCookie)
            assertTrue(capturedBody.contains("name=\"ptype\"\r\n\r\nlist"))
            assertTrue(capturedBody.contains("name=\"day_c\"\r\n\r\n04"))
            assertTrue(capturedBody.contains("name=\"c3_t1_value\"\r\n\r\n07 ~ 08,08 ~ 09,"))
            assertTrue(capturedBody.contains("name=\"c3_t1\"\r\n\r\n07 ~ 08"))
            assertTrue(capturedBody.contains("name=\"c3_t1\"\r\n\r\n08 ~ 09"))
            assertTrue(capturedBody.contains("name=\"x\"\r\n\r\n87"))
            assertTrue(capturedBody.contains("name=\"y\"\r\n\r\n30"))
        }
    }

    @Test
    fun `preWarmTargets refreshes stale PHP session before T=0 so attempt 1 succeeds immediately`() {
        val euc = Charset.forName("EUC-KR")
        val savePostAttempts = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/index.html") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                val body = if (cookie.contains("PHPSESSID=fresh_prewarmed_php")) {
                    "<a href='logout.php'>로그아웃</a>"
                } else {
                    "<a href='login.php'>로그인</a>"
                }
                LocalTestHttpServer.TestResponse(statusCode = 200, body = body.toByteArray(euc))
            }
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Set-Cookie" to listOf("PHPSESSID=fresh_prewarmed_php; path=/")),
                    body = "login".toByteArray(euc)
                )
            }
            server.route("/m/login_check.php") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "OK".toByteArray(euc))
            }
            server.route("/m/sub01_07_01.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Date" to listOf("Fri, 27 Nov 2026 12:00:00 GMT")),
                    body = "<form action='./sub01_07_01_save.php'></form>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") { req ->
                if (req.method.equals("POST", ignoreCase = true)) {
                    savePostAttempts.incrementAndGet()
                }
                val cookie = req.headers["cookie"].orEmpty()
                val body = if (cookie.contains("PHPSESSID=fresh_prewarmed_php")) {
                    "<script>alert('예약 신청이 완료되었습니다.');</script>"
                } else {
                    "<script>alert('로그인 후 이용하세요.');</script>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = body.toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_prewarm", "goodpw", "stale_session_24m", "", userId = "user1")

            val tasksJson = """
                [{"accountId":"acc_prewarm","name":"사전워밍","userId":"user1","court":"2코트","date":"2026-12-04","time1":"09 ~ 10","time2":"선택안함"}]
            """.trimIndent()

            val nowMs = 9_000_000L
            val initialEndpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = true,
                lastDetectedEpochMs = 0L
            )

            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                sleeper = {},
                clock = { nowMs }
            )

            val warmedEndpoints = runner.preWarmTargets(tasksJson, initialEndpoints)
            assertEquals("fresh_prewarmed_php", vault.getCredentials("acc_prewarm")!!.phpsessid)

            val output = runner.runBatch(tasksJson, retryCount = 2, initialEndpoints = warmedEndpoints)
            assertEquals(1, savePostAttempts.get())
            assertEquals(1, output.successCount)
            assertEquals(0, output.failCount)
        }
    }

    @Test
    fun `calibrateServerClock narrows boundary error and parseScheduleAvailability detects open slots vs preparing`() {
        val euc = Charset.forName("EUC-KR")
        val pingCalls = AtomicInteger(0)
        var mockClockMs = 1_764_248_400_850L

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                val n = pingCalls.incrementAndGet()
                val dateHdr = if (n <= 2) {
                    "Fri, 27 Nov 2026 13:00:00 GMT"
                } else {
                    "Fri, 27 Nov 2026 13:00:01 GMT"
                }
                val html = """
                    <html><body>
                    <form name="frm" action="./sub01_07_01_save.php" method="post">
                      <input type="checkbox" name="c1_t1" value="09 ~ 10" onclick="chk_num(event)" />
                      <div class="schedule_check"></div>
                      <input type="checkbox" name="c3_t1" value="09 ~ 10" onclick="chk_num(event)" />
                      <input type="checkbox" name="c4_t1" value="07 ~ 08" disabled="disabled" />
                    </form>
                    </body></html>
                """.trimIndent()
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf(
                        "Date" to listOf(dateHdr),
                        "Content-Type" to listOf("text/html; charset=euc-kr")
                    ),
                    body = html.toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html"
            )
            val client = DbgtaHttpClient(allowLoopbackHttp = true)

            val cal = client.calibrateServerClock(
                endpoints = endpoints,
                maxSamples = 5,
                sampleDelayMs = 100L,
                sleeper = { ms -> mockClockMs += ms },
                nowProvider = {
                    val t = mockClockMs
                    mockClockMs += 10L
                    t
                }
            )
            assertTrue(cal.success)
            assertTrue("Expected narrowed uncertainty < 200ms, got ${cal.clockUncertaintyMs}", cal.clockUncertaintyMs < 200L)

            val avail = client.fetchDateSlotAvailability(endpoints, "2026-12-04")
            assertTrue(avail.success)
            assertEquals("OPEN", avail.dateStatus)
            assertEquals(1, avail.takenCount)
            assertEquals(listOf("09 ~ 10"), avail.availableByCourt["1코트"])
            assertEquals(listOf("09 ~ 10"), avail.availableByCourt["3코트"])
            assertTrue(avail.availableByCourt["4코트"].isNullOrEmpty())

            val prep = DbgtaHttpClient.parseScheduleAvailability("<html>준비중입니다</html>", "2026-12-06")
            assertEquals("PREPARING", prep.dateStatus)
        }
    }

    @Test
    fun `runBatch fails over to open court and catches unconfirmed-200 vs timeout-recovered bookings`() {
        val euc = Charset.forName("EUC-KR")
        val saveHitsByCookie = mutableListOf<String>()

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                val html = """
                    <html><body>
                    <form name="frm" action="./sub01_07_01_save.php" method="post">
                      <input type="checkbox" name="c1_t1" value="09 ~ 10" />
                      <input type="checkbox" name="c1_t1" value="10 ~ 11" />
                      <div class="schedule_check"></div>
                    </form>
                    </body></html>
                """.trimIndent()
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = html.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                val reqBody = req.body.toString(StandardCharsets.UTF_8)
                synchronized(saveHitsByCookie) { saveHitsByCookie += cookie }
                when {
                    cookie.contains("PHPSESSID=php_fb") -> {
                        if (reqBody.contains("name=\"c2_t1_value\"\r\n\r\n09 ~ 10,10 ~ 11,")) {
                            LocalTestHttpServer.TestResponse(
                                statusCode = 200,
                                headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                                body = "<script>alert('이미 예약된 시간입니다.');</script>".toByteArray(euc)
                            )
                        } else if (reqBody.contains("name=\"c1_t1_value\"\r\n\r\n09 ~ 10,10 ~ 11,")) {
                            LocalTestHttpServer.TestResponse(
                                statusCode = 200,
                                headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                                body = "<script>alert('예약이 신청되었습니다.');</script>".toByteArray(euc)
                            )
                        } else {
                            LocalTestHttpServer.TestResponse(statusCode = 400, body = "unexpected".toByteArray())
                        }
                    }
                    cookie.contains("PHPSESSID=php_fake200") -> {
                        LocalTestHttpServer.TestResponse(statusCode = 200, body = ByteArray(0))
                    }
                    cookie.contains("PHPSESSID=php_rescue") -> {
                        LocalTestHttpServer.TestResponse(statusCode = 502, body = "Bad Gateway".toByteArray())
                    }
                    else -> LocalTestHttpServer.TestResponse(statusCode = 403, body = ByteArray(0))
                }
            }
            server.route("/m/sub01_07_02.html") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                val html = when {
                    cookie.contains("PHPSESSID=php_fb") ->
                        "<html><table><tr><td>2026-12-04</td><td>1코트 09:00~11:00</td><td><a href='del.php?idx=1'>취소</a></td></tr></table></html>"
                    cookie.contains("PHPSESSID=php_fake200") ->
                        "<html><body>등록된 예약 내역이 없습니다.</body></html>"
                    cookie.contains("PHPSESSID=php_rescue") ->
                        "<html><table><tr><td>2026-12-04</td><td></td><td></td><td>16 ~ 17</td><td></td><td><a href='del.php?idx=2'>취소</a></td></tr></table></html>"
                    else -> "<html></html>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = html.toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_fb", "", "php_fb", "")
            vault.saveCredentials("acc_fake200", "", "php_fake200", "")
            vault.saveCredentials("acc_rescue", "", "php_rescue", "")

            val tasksJson = """
                [
                  {"accountId":"acc_fb","name":"대체코트","court":"2코트","date":"2026-12-04","time1":"09 ~ 10","time2":"10 ~ 11","fallbackPolicy":"SAME_TIME_OTHER_COURT"},
                  {"accountId":"acc_fake200","name":"거짓200","court":"3코트","date":"2026-12-04","time1":"14 ~ 15","time2":"선택안함","fallbackPolicy":"NONE"},
                  {"accountId":"acc_rescue","name":"실조회구제","court":"3코트","date":"2026-12-04","time1":"16 ~ 17","time2":"선택안함","fallbackPolicy":"NONE"}
                ]
            """.trimIndent()

            val nowMs = 10_000_000L
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = true,
                lastDetectedEpochMs = nowMs
            )

            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                sleeper = {},
                clock = { nowMs }
            )
            val output = runner.runBatch(tasksJson, retryCount = 1, initialEndpoints = endpoints)

            assertEquals(1, output.confirmedCount)
            assertEquals(1, output.recoveredCount)
            assertEquals(1, output.unconfirmedCount)
            assertEquals(2, output.successCount)
            assertEquals(1, output.failCount)

            val items = JSONObject(output.reportJson).getJSONArray("items")
            val itemFb = items.getJSONObject(0)
            assertEquals("COMPLETED", itemFb.getString("status"))
            assertEquals("CONFIRMED", itemFb.getString("serverVerified"))
            assertTrue(itemFb.getBoolean("fallbackUsed"))
            assertEquals("1코트", itemFb.getString("court"))

            val itemFake = items.getJSONObject(1)
            assertEquals("FAILED", itemFake.getString("status"))
            assertEquals("UNCONFIRMED", itemFake.getString("serverVerified"))

            val itemRescue = items.getJSONObject(2)
            assertEquals("COMPLETED", itemRescue.getString("status"))
            assertEquals("RECOVERED", itemRescue.getString("serverVerified"))
        }
    }

    @Test
    fun `buildFallbackCandidates prioritizes same time other court then partial 1-hour rescue`() {
        val avail = AvailableSlotsResult(
            success = true,
            dateStr = "2026-12-04",
            dateStatus = "OPEN",
            availableByCourt = mapOf(
                "1코트" to listOf("09 ~ 10"),
                "2코트" to listOf("09 ~ 10"),
                "3코트" to listOf("09 ~ 10", "10 ~ 11", "11 ~ 12")
            ),
            takenCount = 5,
            latencyMs = 50L,
            message = "OK"
        )
        val cands = ReservationBatchRunner.buildFallbackCandidates(
            requestedCourt = "2코트",
            requestedTime1 = "09 ~ 10",
            requestedTime2 = "10 ~ 11",
            availability = avail,
            fallbackPolicy = ReservationBatchRunner.FALLBACK_NEAR_TIME_ANY_COURT
        )
        assertTrue(cands.isNotEmpty())
        assertEquals("3코트", cands[0].court)
        assertEquals("09 ~ 10", cands[0].time1)
        assertEquals("10 ~ 11", cands[0].time2)
        // Second candidate preserves requested court 1-hour rescue (2코트 09~10)
        assertEquals("2코트", cands[1].court)
        assertEquals("09 ~ 10", cands[1].time1)
        assertEquals("선택안함", cands[1].time2)
        assertTrue(ReservationBatchRunner.buildFallbackCandidates("2코트", "09 ~ 10", "10 ~ 11", avail, "NONE").isEmpty())
    }

    @Test
    fun `live dbgta unauthenticated response triggers relogin, history_back is rejected, and NO-col tables verify cleanly`() {
        val euc = Charset.forName("EUC-KR")

        // 1. Live dbgta.or.kr unauthenticated response MUST trigger session-expired relogin
        val liveNoSession = "<script>alert('로그인한 회원만 예약가능합니다.');document.location='/m/sub01_07_01.html';</script>"
        val sessAnalysis = DbgtaHttpClient.analyzeServerFailure(liveNoSession)
        assertTrue("Expected non-null failure analysis for live login alert", sessAnalysis != null)
        assertTrue("Expected isSessionExpired = true for '로그인한 회원만 예약가능합니다.'", sessAnalysis!!.isSessionExpired)

        // 2. Unseen alert paired with history.back() must NEVER succeed
        val unknownHistoryBack = "<script>alert('이용 제한 안내입니다.');history.back();</script>"
        val rejectAnalysis = DbgtaHttpClient.analyzeServerFailure(unknownHistoryBack)
        assertTrue("Expected history.back() to be rejected", rejectAnalysis != null && !rejectAnalysis.isSessionExpired)
        assertEquals("이용 제한 안내입니다.", rejectAnalysis!!.message)

        // 3. Date with weekday suffix & compact time range normalize to exact server format
        val fields = DbgtaHttpClient.buildReservationFieldList("1코트", "2026-12-05 (토)", "07~08", "선택안함")
        val fieldMap = fields.groupBy({ it.first }, { it.second })
        assertEquals(listOf("2026"), fieldMap["year"])
        assertEquals(listOf("12"), fieldMap["month"])
        assertEquals(listOf("05"), fieldMap["day_c"])
        assertEquals(listOf("07 ~ 08,"), fieldMap["c1_t1_value"])
        assertEquals(listOf("07 ~ 08"), fieldMap["c1_t1"])

        // 4. Table with NO column 0 and date in column 1 must parse and match
        val rows = DbgtaHttpClient.parseReservationRowsFromHtml(
            "<table><tr><td>NO</td><td>날짜</td><td>코트</td><td>시간</td></tr>" +
                "<tr><td>1</td><td>2026.12.05 (토)</td><td>1코트</td><td>07 ~ 08</td><td><a href='del.php'>취소</a></td></tr></table>"
        )
        assertEquals(1, rows.size)
        assertTrue(DbgtaHttpClient.matchesBookingRow(rows[0], "2026-12-05", "1코트", "07 ~ 08", "선택안함"))

        // 5. Full integration: stale session receives live '로그인한 회원만 예약가능합니다.', auto-relogins, and succeeds
        LocalTestHttpServer().use { server ->
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Set-Cookie" to listOf("PHPSESSID=fresh_live_php; path=/", "uniq_id=fresh_u; path=/")),
                    body = "login".toByteArray(euc)
                )
            }
            server.route("/m/login_check.php") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "OK".toByteArray(euc))
            }
            server.route("/m/index.html") {
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "<html><a href='login.php'>login</a></html>".toByteArray(euc))
            }
            server.route("/m/sub01_07_02.html") { req ->
                val ck = req.headers["cookie"].orEmpty()
                val html = if (ck.contains("fresh_live_php")) {
                    "<html><table><tr><td>1</td><td>2026-12-05</td><td>1코트 07 ~ 08</td></tr></table></html>"
                } else {
                    "<script>alert('로그인 후 사용하세요.');history.back();</script>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = html.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") { req ->
                val ck = req.headers["cookie"].orEmpty()
                val body = if (ck.contains("fresh_live_php")) {
                    "<script>alert('예약이 완료되었습니다.');</script>"
                } else {
                    liveNoSession
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = body.toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_live_test", "pw_ok", "expired_php", "u0", userId = "hong_user")
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                clock = { KstClock.parseYmdToKstMidnightMs("2026-12-05")!! }
            )
            val tasksJson = """[{"accountId":"acc_live_test","name":"테스터","userId":"hong_user","court":"1코트","date":"2026-12-05","time1":"07 ~ 08","time2":"선택안함"}]"""
            val out = runner.runBatch(tasksJson, retryCount = 1, initialEndpoints = endpoints)
            assertEquals(1, out.successCount)
            assertEquals(1, out.confirmedCount)
            assertEquals("fresh_live_php", vault.getCredentials("acc_live_test")!!.phpsessid)
        }
    }

    @Test
    fun `parseScheduleAvailability detects AUTH_REQUIRED and custom fallback candidates exclude prohibited 4court early slots`() {
        val authRes = DbgtaHttpClient.parseScheduleAvailability(
            "<script>alert('로그인한 회원만 예약가능합니다.');</script>",
            "2026-12-06"
        )
        assertEquals("AUTH_REQUIRED", authRes.dateStatus)
        assertTrue(authRes.success)
        assertTrue(authRes.message.contains("세션 만료"))

        val cands = ReservationBatchRunner.buildFallbackCandidates(
            requestedCourt = "2코트",
            requestedTime1 = "09 ~ 10",
            requestedTime2 = "선택안함",
            availability = null,
            fallbackPolicy = ReservationBatchRunner.FALLBACK_NONE,
            customFallbacks = listOf(
                ReservationBatchRunner.FallbackCandidate("4코트", "07 ~ 08", "선택안함", ""),
                ReservationBatchRunner.FallbackCandidate("4코트", "08 ~ 09", "선택안함", ""),
                ReservationBatchRunner.FallbackCandidate("3코트", "10 ~ 11", "선택안함", "")
            )
        )
        assertEquals(1, cands.size)
        assertEquals("3코트", cands[0].court)
        assertEquals("10 ~ 11", cands[0].time1)
    }

    @Test
    fun `fetchReservations and cancelReservation reject 302 login redirects and auto-relogin recovers`() {
        val euc = Charset.forName("EUC-KR")
        val loginHits = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf(
                        "Set-Cookie" to listOf(
                            "PHPSESSID=fresh_relogin_php; path=/",
                            "uniq_id=fresh_relogin_uniq; path=/"
                        )
                    ),
                    body = "login page".toByteArray(euc)
                )
            }
            server.route("/m/login_check.php") { req ->
                val body = req.body.toString(euc)
                assertTrue(body.contains("passwd=goodpw"))
                loginHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(200, body = "OK".toByteArray(euc))
            }
            server.route("/m/index.html") {
                LocalTestHttpServer.TestResponse(200, body = "<a href='logout.php'>로그아웃</a>".toByteArray(euc))
            }
            server.route("/m/sub01_07_02.html") { req ->
                val ck = req.headers["cookie"].orEmpty()
                if (!ck.contains("fresh_relogin_php")) {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 302,
                        headers = mapOf("Location" to listOf("/m/login.php")),
                        body = ByteArray(0)
                    )
                } else {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                        body = "<html><table><tr><td>1</td><td>2026-12-07</td><td>2코트 09 ~ 10</td></tr></table></html>".toByteArray(euc)
                    )
                }
            }
            server.route("/m/sub01_07_02_save.php") { req ->
                val ck = req.headers["cookie"].orEmpty()
                if (!ck.contains("fresh_relogin_php")) {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 302,
                        headers = mapOf("Location" to listOf("/m/login.php")),
                        body = ByteArray(0)
                    )
                } else {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                        body = "<script>alert('예약이 취소되었습니다.');</script>".toByteArray(euc)
                    )
                }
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

            // Direct calls with stale cookie must detect 302 redirect to login.php as expired session
            val expiredFetch = client.fetchReservations(endpoints, "stale_php", "stale_uniq")
            assertFalse(expiredFetch.success)
            assertTrue(expiredFetch.isSessionExpired)

            val expiredCancel = client.cancelReservation(endpoints, "./sub01_07_02_save.php?idx=10", "stale_php", "stale_uniq")
            assertFalse(expiredCancel.success)
            assertTrue(expiredCancel.isSessionExpired)

            // With Vault credentials, auto-relogin recovers seamlessly for both fetch and cancel
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_relogin", "goodpw", "stale_php", "stale_uniq", userId = "hong_user")

            val recoveredFetch = client.fetchReservationsWithAutoRelogin(endpoints, vault, "acc_relogin")
            assertTrue(recoveredFetch.success)
            assertFalse(recoveredFetch.isSessionExpired)
            assertTrue(recoveredFetch.html.contains("2026-12-07"))

            // Force another expired session before cancel auto-relogin test
            vault.saveCredentials("acc_relogin", "goodpw", "stale_php2", "stale_uniq2", userId = "hong_user")
            val recoveredCancel = client.cancelReservationWithAutoRelogin(endpoints, vault, "acc_relogin", "./sub01_07_02_save.php?idx=10")
            assertTrue(recoveredCancel.success)
            assertFalse(recoveredCancel.isSessionExpired)
            assertEquals("fresh_relogin_php", vault.getCredentials("acc_relogin")!!.phpsessid)
            assertTrue(loginHits.get() >= 2)
        }
    }

    @Test
    fun `parseReservationRowsFromHtml handles single-digit hours, leading index col, excludes cancelled rows, and formats referer`() {
        val html = """
            <html><table>
              <tr><td>1</td><td>2026-12-20</td><td>7 ~ 8</td><td></td><td></td><td></td><td>취소완료</td></tr>
              <tr><td>2</td><td>2026-12-21</td><td></td><td>7 ~ 8</td><td></td><td></td><td><a href="sub01_07_02_save.php?ptype=del&idx=88">취소</a></td></tr>
            </table></html>
        """.trimIndent()
        val rows = DbgtaHttpClient.parseReservationRowsFromHtml(html)
        assertEquals(2, rows.size)
        assertTrue(rows[0].isCancelled)
        assertEquals(listOf("07 ~ 08"), rows[0].courtTimes["1코트"])
        assertFalse(rows[1].isCancelled)
        assertTrue(rows[1].hasCancelLink)
        assertEquals(listOf("07 ~ 08"), rows[1].courtTimes["2코트"])

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(200, body = html.toByteArray(StandardCharsets.UTF_8))
            }
            server.start()
            val base = "http://127.0.0.1:${server.port}"
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html?keep=1",
                autoDetect = false
            )
            val client = DbgtaHttpClient(allowLoopbackHttp = true)

            val cancelledVerify = client.verifyBookingOnServer(endpoints, "p1", "", "2026-12-20", "1코트", "07 ~ 08", "")
            assertEquals("UNCONFIRMED", cancelledVerify.status)
            assertFalse(cancelledVerify.confirmedOnServer)

            val activeVerify = client.verifyBookingOnServer(endpoints, "p1", "", "2026-12-21", "2코트", "07 ~ 08", "")
            assertEquals("CONFIRMED", activeVerify.status)
            assertTrue(activeVerify.confirmedOnServer)

            val ref = DbgtaHttpClient.buildScheduleReferer(endpoints.scheduleUrl, "2026-12-21")
            assertEquals("$base/m/sub01_07_01.html?keep=1&ptype=list&code=schedule&year=2026&month=12&day_c=21&", ref)
        }
    }

    @Test
    fun `inspectAccountSessionIntegrity distinguishes VALID with cookie rotation, EXPIRED, MALFORMED, DECRYPT_ERROR, and NETWORK_ERROR and login reports stages`() {
        val client = DbgtaHttpClient(allowLoopbackHttp = true)
        val vault = CredentialVault(MemStore(), TestCipher())

        // 1. Malformed cookie with header injection delimiter is rejected without network call
        val badEp = ServerEndpointConfig("http://127.0.0.1:9", "http://127.0.0.1:9/save", "http://127.0.0.1:9/sched", false)
        val malformed = client.inspectAccountSessionIntegrity(
            badEp, vault, "acc_mal", fallbackPhp = "abc; evil=1", fallbackUniq = "u1", probeServer = true
        )
        assertEquals("MALFORMED", malformed.status)
        assertFalse(malformed.tokenFormatValid)

        // 2. Network unreachable preserves vault intact and does not mark session EXPIRED
        vault.saveCredentials("acc_net", "pw1", "php_net_123456", "uniq_net", userId = "net_u")
        val offlineRep = client.inspectAccountSessionIntegrity(badEp, vault, "acc_net", probeServer = true)
        assertEquals("NETWORK_ERROR", offlineRep.status)
        assertFalse(offlineRep.serverVerified)
        assertTrue(vault.getCredentials("acc_net") != null)

        // 3. Corrupt Keystore entry reports DECRYPT_ERROR with score 0
        val store = MemStore().apply { putString("cred_acc_broken", "v1:invalid_gcm_payload") }
        val corruptVault = CredentialVault(store, TestCipher())
        val corruptRep = client.inspectAccountSessionIntegrity(badEp, corruptVault, "acc_broken", probeServer = true)
        assertEquals("DECRYPT_ERROR", corruptRep.status)
        assertTrue(corruptRep.decryptError)
        assertEquals(0, corruptRep.score)

        // 4. Live loopback server probes VALID (with cookie rotation), EXPIRED, and login stages
        LocalTestHttpServer().use { server ->
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    200,
                    headers = mapOf("Set-Cookie" to listOf("PHPSESSID=init_sess_11; path=/")),
                    body = "<html>login</html>".toByteArray(StandardCharsets.UTF_8)
                )
            }
            server.route("/m/login_check.php") {
                LocalTestHttpServer.TestResponse(
                    302,
                    headers = mapOf(
                        "Set-Cookie" to listOf("PHPSESSID=logged_php_2222; path=/", "uniq_id=u_logged_99; path=/"),
                        "Location" to listOf("/m/index.html")
                    ),
                    body = ByteArray(0)
                )
            }
            server.route("/m/index.html") { req ->
                val cookie = req.headers["cookie"] ?: ""
                if (cookie.contains("valid_php_1111") || cookie.contains("logged_php_2222")) {
                    LocalTestHttpServer.TestResponse(
                        200,
                        headers = mapOf("Set-Cookie" to listOf("PHPSESSID=rotated_php_3333; path=/", "uniq_id=uniq_ok_33; path=/")),
                        body = "<html><a href='logout.php'>로그아웃</a></html>".toByteArray(StandardCharsets.UTF_8)
                    )
                } else {
                    LocalTestHttpServer.TestResponse(200, body = "<html><a href='login.php'>로그인</a></html>".toByteArray(StandardCharsets.UTF_8))
                }
            }
            server.route("/m/sub01_07_02.html") { req ->
                val cookie = req.headers["cookie"] ?: ""
                if (cookie.contains("expired_php_9999")) {
                    LocalTestHttpServer.TestResponse(302, headers = mapOf("Location" to listOf("/m/login.php")), body = ByteArray(0))
                } else {
                    LocalTestHttpServer.TestResponse(200, body = "<html>예약 내역이 없습니다.</html>".toByteArray(StandardCharsets.UTF_8))
                }
            }
            server.start()
            val base = "http://127.0.0.1:${server.port}"
            val ep = ServerEndpointConfig(base, "$base/m/sub01_07_01_save.php", "$base/m/sub01_07_01.html", false)

            vault.saveCredentials("acc_ok", "pw_ok", "valid_php_1111", "uniq_ok_1", userId = "ok_u")
            val validRep = client.inspectAccountSessionIntegrity(ep, vault, "acc_ok", probeServer = true)
            assertEquals("VALID", validRep.status)
            assertTrue(validRep.serverVerified)
            assertTrue(validRep.cookieRotated)
            assertEquals("rotated_php_3333", vault.getCredentials("acc_ok")!!.phpsessid)

            vault.saveCredentials("acc_exp", "pw_exp", "expired_php_9999", "uniq_e", userId = "exp_u")
            val expRep = client.inspectAccountSessionIntegrity(ep, vault, "acc_exp", probeServer = true)
            assertEquals("EXPIRED", expRep.status)
            assertTrue(expRep.serverVerified)

            val seenStages = mutableListOf<Pair<String, Int>>()
            val loginRes = client.login(ep, "ok_u", "pw_ok") { stage, pct ->
                seenStages.add(stage to pct)
            }
            assertTrue(loginRes.success)
            assertEquals(listOf("CONNECTING" to 25, "AUTHENTICATING" to 60, "VERIFYING" to 85), seenStages)
        }
    }

    @Test
    fun `preWarmSessionsAndSync verifies all registered accounts, relogins unselected expired sessions, syncs reservations, and flags 2h conflicts`() {
        val euc = Charset.forName("EUC-KR")
        val targetDate = KstClock.todayYmd(System.currentTimeMillis() + 3 * 86_400_000L)
        val unselDate = KstClock.todayYmd(System.currentTimeMillis() + 5 * 86_400_000L)

        LocalTestHttpServer().use { server ->
            server.route("/m/login.php") {
                LocalTestHttpServer.TestResponse(
                    200,
                    headers = mapOf("Set-Cookie" to listOf("PHPSESSID=unsel_login_tmp; path=/")),
                    body = "<html>login</html>".toByteArray(euc)
                )
            }
            server.route("/m/login_check.php") {
                LocalTestHttpServer.TestResponse(
                    302,
                    headers = mapOf(
                        "Set-Cookie" to listOf("PHPSESSID=fresh_unsel_php_999; path=/", "uniq_id=fresh_uniq_u; path=/"),
                        "Location" to listOf("/m/index.html")
                    ),
                    body = ByteArray(0)
                )
            }
            server.route("/m/index.html") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                val body = if (cookie.contains("valid_target_php") || cookie.contains("fresh_unsel_php_999")) {
                    "<a href='logout.php'>로그아웃</a>"
                } else {
                    "<a href='login.php'>로그인</a>"
                }
                LocalTestHttpServer.TestResponse(200, body = body.toByteArray(euc))
            }
            server.route("/m/sub01_07_02.html") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                when {
                    cookie.contains("valid_target_php") -> {
                        val html = """
                            <html><body><table>
                            <tr><td>$targetDate</td><td>07 ~ 08</td><td></td><td></td><td></td><td><a href='sub01_07_02.html?ptype=del&idx=11'>취소</a></td></tr>
                            </table></body></html>
                        """.trimIndent()
                        LocalTestHttpServer.TestResponse(200, body = html.toByteArray(euc))
                    }
                    cookie.contains("fresh_unsel_php_999") -> {
                        val html = """
                            <html><body><table>
                            <tr><td>$unselDate</td><td></td><td></td><td>14 ~ 15 15 ~ 16</td><td></td><td><a href='sub01_07_02.html?ptype=del&idx=22'>취소</a></td></tr>
                            </table></body></html>
                        """.trimIndent()
                        LocalTestHttpServer.TestResponse(200, body = html.toByteArray(euc))
                    }
                    else -> LocalTestHttpServer.TestResponse(
                        302,
                        headers = mapOf("Location" to listOf("/m/login.php")),
                        body = ByteArray(0)
                    )
                }
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val ep = ServerEndpointConfig(base, "$base/m/sub01_07_01_save.php", "$base/m/sub01_07_01.html", false)
            val memStore = MemStore()
            val vault = CredentialVault(memStore, TestCipher())

            vault.saveCredentials("acc_target", "pw_t", "valid_target_php", "u_t", userId = "target_u")
            vault.saveCredentials("acc_unsel", "pw_unsel", "expired_unsel_php", "u_old", userId = "unsel_u")
            memStore.putString("cred_acc_broken", "v1:not_valid_base64_@@@")

            val tasksJson = """
                [{"accountId":"acc_target","name":"대상계정","userId":"target_u","court":"2코트","date":"$targetDate","time1":"08 ~ 09","time2":"09 ~ 10"}]
            """.trimIndent()
            val allAccountsJson = """
                [
                    {"id":"acc_target","name":"대상계정","userId":"target_u","hasPassword":true,"hasSession":true},
                    {"id":"acc_unsel","name":"예비계정","userId":"unsel_u","hasPassword":true,"hasSession":true},
                    {"id":"acc_broken","name":"손상계정","userId":"broken_u","hasPassword":false,"hasSession":false}
                ]
            """.trimIndent()

            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                sleeper = {}
            )
            val summary = runner.preWarmSessionsAndSync(
                tasksJson = tasksJson,
                allAccountsJson = allAccountsJson,
                initialEndpoints = ep,
                syncReservations = true
            )

            assertEquals(3, summary.totalAccounts)
            assertEquals(1, summary.targetCount)
            assertEquals(2, summary.validCount)
            assertEquals(1, summary.refreshedCount)
            assertEquals(1, summary.decryptErrorCount)
            assertEquals(2, summary.reservationSyncedCount)

            val targetOutcome = summary.items.first { it.accountId == "acc_target" }
            assertEquals("VALID", targetOutcome.status)
            assertTrue(targetOutcome.isTarget)
            assertTrue(targetOutcome.reservationsSynced)
            assertEquals(listOf(targetDate), targetOutcome.activeBookedDates)

            val unselOutcome = summary.items.first { it.accountId == "acc_unsel" }
            assertEquals("VALID", unselOutcome.status)
            assertFalse(unselOutcome.isTarget)
            assertTrue(unselOutcome.refreshed)
            assertTrue(unselOutcome.reservationsSynced)
            assertEquals("fresh_unsel_php_999", vault.getCredentials("acc_unsel")!!.phpsessid)
            assertEquals(2, unselOutcome.reservations.single().hours)
            assertEquals("sub01_07_02.html?ptype=del&idx=22", unselOutcome.reservations.single().deleteUrl)

            val brokenOutcome = summary.items.first { it.accountId == "acc_broken" }
            assertEquals("DECRYPT_ERROR", brokenOutcome.status)
            assertTrue(brokenOutcome.decryptError)

            assertEquals(1, summary.conflictWarnings.size)
            assertEquals("acc_target", summary.conflictWarnings.single().accountId)
            assertEquals(1, summary.conflictWarnings.single().existingHours)
            assertEquals(2, summary.conflictWarnings.single().requestedHours)

            val summaryJson = summary.toJson()
            assertEquals(3, summaryJson.getInt("totalAccounts"))
            assertEquals(1, summaryJson.getJSONArray("conflictWarnings").length())
        }
    }
}
