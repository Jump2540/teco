package com.aurora.reservation

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets
import java.util.Base64
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class ParallelAgentCoordinatorTest {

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
    fun `agentSwarmConfig normalizes bounds and serializes cleanly`() {
        val parsed = AgentSwarmConfig.fromJson("""{"agentCount":99,"staggerMs":500,"enableScout":false}""")
        assertEquals(4, parsed.agentCount)
        assertEquals(250L, parsed.staggerMs)
        assertFalse(parsed.enableScout)

        val minParsed = AgentSwarmConfig.fromJson("""{"agentCount":0,"staggerMs":-10}""")
        assertEquals(1, minParsed.agentCount)
        assertEquals(0L, minParsed.staggerMs)
    }

    @Test
    fun `parallel strikers with scout win within single round when striker #1 hits early window and cancel sibling`() {
        val euc = Charset.forName("EUC-KR")
        val saveHits = AtomicInteger(0)
        val scoutHits = AtomicInteger(0)
        val snapshots = CopyOnWriteArrayList<AgentSwarmSnapshot>()

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                scoutHits.incrementAndGet()
                val html = """
                    <html><body>
                    <form name="frm" action="./sub01_07_01_save.php" method="post">
                      <input type="checkbox" name="c2_t1" value="09 ~ 10" />
                    </form>
                    </body></html>
                """.trimIndent()
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = html.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") {
                val n = saveHits.incrementAndGet()
                val msg = if (n == 1) {
                    "<script>alert('신청 기간이 아닙니다.');</script>"
                } else {
                    "<script>alert('예약이 신청되었습니다.');</script>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = msg.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-04</td><td>2코트 09 ~ 10</td><td><a href='del.php?idx=1'>취소</a></td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_swarm", "", "php_swarm_1", "")

            val tasksJson = """
                [{"accountId":"acc_swarm","name":"스웜테스터","court":"2코트","date":"2026-12-04","time1":"09 ~ 10","time2":"선택안함"}]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = true,
                lastDetectedEpochMs = 1_000_000L
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                sleeper = { ms -> Thread.sleep(ms) },
                clock = { 1_000_000L }
            )

            // With retryCount=1, single striker would fail permanently on 1st early-window rejection,
            // while 3 staggered strikers (0/80/160ms) catch open window on #2 and abort #3!
            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 1,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 3, staggerMs = 80L, enableScout = true),
                onProgress = { snapshots.add(it) }
            )

            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
            assertEquals(0, output.failCount)
            assertTrue("Expected Scout Agent to run concurrently", scoutHits.get() >= 1)
            assertTrue("Expected #3 worker aborted after #2 won (saw $saveHits saveHits)", saveHits.get() <= 2)

            val phases = snapshots.map { it.phase }
            assertTrue(phases.contains("PREPARING"))
            assertTrue(phases.contains("EXECUTING"))
            assertTrue(phases.contains("VERIFYING"))
            assertTrue(phases.contains("DONE"))

            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertEquals("CONFIRMED", item0.getString("serverVerified"))
            assertTrue("Expected winningAgent recorded, saw ${item0.optString("winningAgent")}", item0.optString("winningAgent").startsWith("돌격 #"))
        }
    }

    @Test
    fun `cancelFlag cleanly halts pending parallel swarm workers without sending POST`() {
        val saveHits = AtomicInteger(0)
        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                saveHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(statusCode = 200, body = "OK".toByteArray())
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_cancel", "", "php_c", "")

            val tasksJson = """
                [{"accountId":"acc_cancel","name":"중단","court":"2코트","date":"2026-12-04","time1":"09 ~ 10","time2":"선택안함"}]
            """.trimIndent()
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
                clock = { KstClock.parseYmdToKstMidnightMs("2026-12-04")!! }
            )

            val cancelFlag = AtomicBoolean(true)
            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 3,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 3, staggerMs = 40L, enableScout = true),
                cancelFlag = cancelFlag
            )

            assertEquals(0, saveHits.get())
            assertEquals(0, output.successCount)
            assertTrue(JSONObject(output.reportJson).getBoolean("cancelled"))
        }
    }

    @Test
    fun `custom fallbacks array takes priority before automatic fallbackPolicy and honors even when NONE`() {
        val euc = Charset.forName("EUC-KR")

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                val html = """
                    <html><body>
                    <form name="frm" action="./sub01_07_01_save.php" method="post">
                      <input type="checkbox" name="c3_t1" value="10 ~ 11" />
                      <input type="checkbox" name="c1_t1" value="09 ~ 10" />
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
                val rawBody = String(req.body, euc)
                val msg = if (rawBody.contains("name=\"c2_t1\"")) {
                    "<script>alert('이미 마감된 시간입니다.');</script>"
                } else {
                    "<script>alert('예약이 신청되었습니다.');</script>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = msg.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-04</td><td>3코트 10 ~ 11</td><td><a href='del.php?idx=2'>취소</a></td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_fb", "", "php_fb", "")

            val tasksJson = """
                [{
                  "accountId":"acc_fb",
                  "name":"대체테스트",
                  "court":"2코트",
                  "date":"2026-12-04",
                  "time1":"09 ~ 10",
                  "time2":"선택안함",
                  "fallbackPolicy":"NONE",
                  "fallbacks":[{"court":"3코트","time1":"10 ~ 11","time2":"선택안함"}]
                }]
            """.trimIndent()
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
                clock = { KstClock.parseYmdToKstMidnightMs("2026-12-04")!! }
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 1,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 1, staggerMs = 0L, enableScout = false)
            )

            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertTrue(item0.getBoolean("fallbackUsed"))
            assertEquals("3코트", item0.getString("court"))
            assertEquals("10 ~ 11", item0.getString("time1"))
        }
    }

    @Test
    fun `pre-advances next custom fallback slot after unavailable response across rounds without wasting retry`() {
        val euc = Charset.forName("EUC-KR")
        val postedSlots = CopyOnWriteArrayList<String>()

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<form name='frm' action='./sub01_07_01_save.php'></form>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") { req ->
                val raw = String(req.body, euc)
                val msg = when {
                    raw.contains("name=\"c2_t1\"") -> {
                        postedSlots.add("2코트")
                        "<script>alert('이미 마감된 시간입니다.');</script>"
                    }
                    raw.contains("name=\"c3_t1\"") -> {
                        postedSlots.add("3코트")
                        "<script>alert('이미 마감된 시간입니다.');</script>"
                    }
                    raw.contains("name=\"c1_t1\"") -> {
                        postedSlots.add("1코트")
                        "<script>alert('예약이 신청되었습니다.');</script>"
                    }
                    else -> "<script>alert('알 수 없는 요청');</script>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = msg.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-09</td><td>1코트 11 ~ 12</td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_fb2", "", "php_fb2", "")

            val tasksJson = """
                [{
                  "accountId":"acc_fb2",
                  "name":"다단대체",
                  "court":"2코트",
                  "date":"2026-12-09",
                  "time1":"09 ~ 10",
                  "time2":"선택안함",
                  "fallbackPolicy":"NONE",
                  "fallbacks":[
                    {"court":"3코트","time1":"10 ~ 11","time2":"선택안함"},
                    {"court":"1코트","time1":"11 ~ 12","time2":"선택안함"}
                  ]
                }]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 3,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 1, staggerMs = 0L, enableScout = false)
            )

            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
            // Primary (2코트) + fallback 1 (3코트) -> pre-advanced to fallback 2 (1코트) without repeating 2코트/3코트
            assertEquals(listOf("2코트", "3코트", "1코트"), postedSlots)
        }
    }

    @Test
    fun `allows bounded second relogin attempt across rounds when first relogin transiently fails`() {
        val euc = Charset.forName("EUC-KR")
        val loginCalls = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/login_check.php") {
                val call = loginCalls.incrementAndGet()
                if (call == 1) {
                    LocalTestHttpServer.TestResponse(statusCode = 500, body = "temp error".toByteArray(euc))
                } else {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf(
                            "Set-Cookie" to listOf("PHPSESSID=recovered_php_2; path=/", "uniq_id=u_recovered; path=/"),
                            "Content-Type" to listOf("text/html; charset=euc-kr")
                        ),
                        body = "OK".toByteArray(euc)
                    )
                }
            }
            server.route("/m/index.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<a href='logout.php'>로그아웃</a>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<form name='frm' action='./sub01_07_01_save.php'></form>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") { req ->
                val cookie = req.headers["cookie"].orEmpty()
                if (cookie.contains("PHPSESSID=recovered_php_2")) {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                        body = "<script>alert('예약이 신청되었습니다.');</script>".toByteArray(euc)
                    )
                } else {
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                        body = "<script>alert('로그인 후 이용하세요.');</script>".toByteArray(euc)
                    )
                }
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-10</td><td>1코트 09 ~ 10</td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_rl", "pw_rl", "stale_php_1", "u_stale", userId = "user_rl")

            val tasksJson = """
                [{
                  "accountId":"acc_rl",
                  "name":"재로그인복구",
                  "userId":"user_rl",
                  "court":"1코트",
                  "date":"2026-12-10",
                  "time1":"09 ~ 10",
                  "time2":"선택안함"
                }]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 3,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 1, staggerMs = 0L, enableScout = false)
            )

            assertEquals(2, loginCalls.get())
            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
        }
    }

    @Test
    fun `reports partial match when 2-slot booking confirms only 1 slot on server history`() {
        val euc = Charset.forName("EUC-KR")

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<form name='frm' action='./sub01_07_01_save.php'></form>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_01_save.php") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<script>alert('예약이 신청되었습니다.');</script>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-11</td><td>2코트 15 ~ 16</td><td>신청완료</td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_pm", "", "php_pm", "")

            val tasksJson = """
                [{
                  "accountId":"acc_pm",
                  "name":"부분확정",
                  "court":"2코트",
                  "date":"2026-12-11",
                  "time1":"15 ~ 16",
                  "time2":"16 ~ 17"
                }]
            """.trimIndent()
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
                clock = { KstClock.parseYmdToKstMidnightMs("2026-12-06")!! }
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 1,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 1, staggerMs = 0L, enableScout = false)
            )

            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertTrue(item0.getBoolean("partialMatch"))
            assertTrue(item0.getString("responseMsg").contains("일부 타임만 확정 (1/2)"))
        }
    }

    @Test
    fun `sibling striker win on primary court is not overwritten when another striker enters fallback`() {
        val euc = Charset.forName("EUC-KR")
        val c2Calls = AtomicInteger(0)
        val c3Calls = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01.html") {
                val html = """
                    <html><body>
                    <form name="frm" action="./sub01_07_01_save.php" method="post">
                      <input type="checkbox" name="c2_t1" value="09 ~ 10" />
                      <input type="checkbox" name="c3_t1" value="09 ~ 10" />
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
                val raw = String(req.body, euc)
                val msg = when {
                    raw.contains("name=\"c2_t1\"") -> {
                        val callNum = c2Calls.incrementAndGet()
                        if (callNum == 1) {
                            "<script>alert('이미 마감된 시간입니다.');</script>"
                        } else {
                            Thread.sleep(160)
                            "<script>alert('예약이 신청되었습니다.');</script>"
                        }
                    }
                    raw.contains("name=\"c3_t1\"") -> {
                        c3Calls.incrementAndGet()
                        "<script>alert('이미 마감된 시간입니다.');</script>"
                    }
                    else -> "<script>alert('알 수 없는 요청');</script>"
                }
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = msg.toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-14</td><td>2코트 09 ~ 10</td><td><a href='del.php?idx=5'>취소</a></td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_race", "", "php_race", "")

            val tasksJson = """
                [{"accountId":"acc_race","name":"경합테스트","court":"2코트","date":"2026-12-14","time1":"09 ~ 10","time2":"선택안함","fallbackPolicy":"SAME_TIME_OTHER_COURT"}]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 1,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 2, staggerMs = 40L, enableScout = false)
            )

            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
            assertEquals("Fallback POST must not fire while sibling striker wins primary court", 0, c3Calls.get())
            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertEquals("2코트", item0.getString("court"))
            assertFalse(item0.getBoolean("fallbackUsed"))
        }
    }

    @Test
    fun `ambiguous timeout after POST checks server and recovers with zero duplicate retries`() {
        val euc = Charset.forName("EUC-KR")
        val saveHits = AtomicInteger(0)
        val verifyHits = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                saveHits.incrementAndGet()
                // Simulate read timeout after POST body was already written & committed on server
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    body = "<script>alert('예약이 신청되었습니다.');</script>".toByteArray(euc),
                    delayMs = 300L
                )
            }
            server.route("/m/sub01_07_02.html") {
                verifyHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-16</td><td>2코트 09 ~ 10</td><td><a href='del.php?idx=77'>취소</a></td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_timeout", "", "php_tmo", "")

            val tasksJson = """
                [{"accountId":"acc_timeout","name":"타임아웃복구","court":"2코트","date":"2026-12-16","time1":"09 ~ 10","time2":"선택안함","fallbackPolicy":"SAME_TIME_OTHER_COURT"}]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 500, readTimeoutMs = 100),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 3,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 2, staggerMs = 220L, enableScout = false)
            )

            assertEquals("Only single POST should execute before uncertainHold & server confirmation halt siblings & rounds", 1, saveHits.get())
            assertEquals(1, verifyHits.get())
            assertEquals(1, output.successCount)
            assertEquals(1, output.recoveredCount)
            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertEquals("RECOVERED", item0.getString("serverVerified"))
            assertEquals("COMPLETED", item0.getString("status"))

            // Even when both staggered wave-1 workers are simultaneously in-flight before timeout hits,
            // waves 2..3 must NOT execute and verification executes once via roundWinnerGate/completed guard.
            saveHits.set(0)
            verifyHits.set(0)
            val overlappingRunner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 500, readTimeoutMs = 180),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )
            val out2 = overlappingRunner.runBatch(
                tasksJson = tasksJson,
                retryCount = 3,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 2, staggerMs = 20L, enableScout = false)
            )
            assertTrue("Overlapping wave-1 timeout must still halt rounds 2..3 (hits=${saveHits.get()})", saveHits.get() <= 2)
            assertEquals(1, verifyHits.get())
            assertEquals(1, out2.recoveredCount)
        }
    }

    @Test
    fun `ambiguous dropped connection with UNVERIFIED server halts retries instead of double booking`() {
        val saveHits = AtomicInteger(0)
        val verifyHits = AtomicInteger(0)

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                saveHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(closeWithoutResponse = true)
            }
            server.route("/m/sub01_07_02.html") {
                verifyHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(statusCode = 503, body = "Service Unavailable".toByteArray())
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemStore(), TestCipher())
            vault.saveCredentials("acc_unver", "", "php_unver", "")

            val tasksJson = """
                [{"accountId":"acc_unver","name":"미확인중단","court":"1코트","date":"2026-12-17","time1":"10 ~ 11","time2":"선택안함","fallbackPolicy":"SAME_TIME_OTHER_COURT"}]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true, connectTimeoutMs = 500, readTimeoutMs = 500),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 4,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 2, staggerMs = 60L, enableScout = false)
            )

            assertEquals("Must not blindly retry after ambiguous POST when verification is UNVERIFIED", 1, saveHits.get())
            assertEquals(1, verifyHits.get())
            assertEquals(0, output.successCount)
            assertEquals(1, output.failCount)
            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertEquals("FAILED", item0.getString("status"))
            assertEquals("UNVERIFIED", item0.getString("serverVerified"))
            assertTrue(item0.getString("responseMsg").contains("중복 방지를 위해 재시도 중단"))
        }
    }

    @Test
    fun `ambiguous 502 with proven UNCONFIRMED state safely retries and succeeds on next round`() {
        val euc = Charset.forName("EUC-KR")
        val saveHits = AtomicInteger(0)
        val booked = AtomicBoolean(false)

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                val n = saveHits.incrementAndGet()
                if (n == 1) {
                    LocalTestHttpServer.TestResponse(statusCode = 502, body = "Bad Gateway".toByteArray())
                } else {
                    booked.set(true)
                    LocalTestHttpServer.TestResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                        body = "<script>alert('예약이 신청되었습니다.');</script>".toByteArray(euc)
                    )
                }
            }
            server.route("/m/sub01_07_02.html") {
                val html = if (booked.get()) {
                    "<html><table><tr><td>2026-12-18</td><td>3코트 11 ~ 12</td><td><a href='del.php?idx=88'>취소</a></td></tr></table></html>"
                } else {
                    "<html><body>등록된 예약 내역이 없습니다.</body></html>"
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
            vault.saveCredentials("acc_retry_ok", "", "php_ok", "")

            val tasksJson = """
                [{"accountId":"acc_retry_ok","name":"안전재시도","court":"3코트","date":"2026-12-18","time1":"11 ~ 12","time2":"선택안함","fallbackPolicy":"NONE"}]
            """.trimIndent()
            val endpoints = ServerEndpointConfig(
                baseUrl = base,
                saveUrl = "$base/m/sub01_07_01_save.php",
                scheduleUrl = "$base/m/sub01_07_01.html",
                autoDetect = false
            )
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault
            )

            val output = runner.runBatch(
                tasksJson = tasksJson,
                retryCount = 3,
                initialEndpoints = endpoints,
                agentConfig = AgentSwarmConfig(agentCount = 1, staggerMs = 0L, enableScout = false)
            )

            assertEquals(2, saveHits.get())
            assertEquals(1, output.successCount)
            assertEquals(1, output.confirmedCount)
            val item0 = JSONObject(output.reportJson).getJSONArray("items").getJSONObject(0)
            assertEquals("CONFIRMED", item0.getString("serverVerified"))
        }
    }
}
