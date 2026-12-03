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
                vault = vault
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
}
