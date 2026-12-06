package com.aurora.reservation

import android.content.SharedPreferences
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.Charset
import java.security.GeneralSecurityException
import java.util.AbstractMap
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

class OperationalStabilityV110Test {

    private class MemVaultStore : VaultStore {
        val map = mutableMapOf<String, String>()
        override fun getString(key: String): String? = map[key]
        override fun putString(key: String, value: String) { map[key] = value }
        override fun remove(key: String) { map.remove(key) }
        override fun keys(): Set<String> = map.keys.toSet()
    }

    private class CorruptibleCipher : SecretCipher {
        var throwDecryptError: Boolean = false
        override fun encrypt(plainText: String): String = "enc:$plainText"
        override fun decrypt(cipherPayload: String): String {
            if (throwDecryptError) {
                throw GeneralSecurityException("Simulated KeyPermanentlyInvalidatedException")
            }
            return cipherPayload.removePrefix("enc:")
        }
    }

    private class MemJournalStore : ExecutionJournal.JournalStore {
        val map = mutableMapOf<String, String>()
        override fun getString(key: String): String? = map[key]
        override fun putStringCommit(key: String, value: String) { map[key] = value }
        override fun removeCommit(key: String) { map.remove(key) }
    }

    @Test
    fun `KstClock stays invariant across UTC and PST timezones at midnight boundary`() {
        val prevTz = TimeZone.getDefault()
        try {
            // 2026-12-06 14:59:59 UTC == 2026-12-06 23:59:59 KST
            val beforeMidMs = 1796569199_000L
            // 2026-12-06 15:00:00 UTC == 2026-12-07 00:00:00 KST
            val atMidMs = 1796569200_000L

            for (tzId in listOf("UTC", "America/Los_Angeles", "Asia/Seoul")) {
                TimeZone.setDefault(TimeZone.getTimeZone(tzId))
                assertEquals("2026-12-06", KstClock.todayYmd(beforeMidMs))
                assertEquals("2026-12-07", KstClock.todayYmd(atMidMs))
                assertEquals(0L, KstClock.daysBetweenKst("2026-12-06", beforeMidMs))
                assertEquals(-1L, KstClock.daysBetweenKst("2026-12-06", atMidMs))
                assertEquals("23:59:59", KstClock.formatHms(beforeMidMs))
                assertEquals("00:00:00", KstClock.formatHms(atMidMs))
            }
        } finally {
            TimeZone.setDefault(prevTz)
        }
    }

    @Test
    fun `BookingRuleGuard rejects past dates, out-of-hours, invalid courts, duplicate slots, and court4 07-09`() {
        val refMs = KstClock.parseYmdToKstMidnightMs("2026-12-10")!!
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-09", "2코트", "09 ~ 10", "선택안함", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("bad-date", "2코트", "09 ~ 10", "선택안함", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-11", "5코트", "09 ~ 10", "선택안함", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-11", "2코트", "06 ~ 07", "선택안함", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-11", "2코트", "18 ~ 19", "선택안함", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-11", "2코트", "09 ~ 10", "09 ~ 10", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-11", "4코트", "07 ~ 08", "선택안함", refMs).valid)
        assertFalse(BookingRuleGuard.validateTaskForExecution("2026-12-11", "4코트", "10 ~ 11", "08 ~ 09", refMs).valid)

        val valid = BookingRuleGuard.validateTaskForExecution("2026-12-11", "3", "9", "10", refMs)
        assertTrue(valid.valid)
        assertEquals("2026-12-11", valid.normalizedDate)
        assertEquals("3코트", valid.normalizedCourt)
        assertEquals("09 ~ 10", valid.normalizedTime1)
        assertEquals("10 ~ 11", valid.normalizedTime2)
    }

    @Test
    fun `ParallelAgentCoordinator blocks intra-batch duplicates, rule violations, and Keystore decrypt errors pre-dispatch`() {
        val euc = Charset.forName("EUC-KR")
        val saveHits = AtomicInteger(0)
        val cipher = CorruptibleCipher()
        val store = MemVaultStore()
        val vault = CredentialVault(store, cipher)
        vault.saveCredentials("acc_ok", "pw1", "php_ok", "")
        vault.saveCredentials("acc_corrupt", "pw2", "php_bad", "")

        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                saveHits.incrementAndGet()
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<script>alert('예약이 완료되었습니다.');</script>".toByteArray(euc)
                )
            }
            server.route("/m/sub01_07_02.html") {
                LocalTestHttpServer.TestResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "<html><table><tr><td>2026-12-15</td><td>1코트 09 ~ 10</td><td>접수</td></tr></table></html>".toByteArray(euc)
                )
            }
            server.start()

            // Simulate corrupted Keystore key for acc_corrupt only by poisoning ciphertext payload
            store.putString("cred_acc_corrupt", "CORRUPTED_BLOB")
            val decryptOnlyCorruptCipher = object : SecretCipher {
                override fun encrypt(plainText: String): String = "enc:$plainText"
                override fun decrypt(cipherPayload: String): String {
                    if (cipherPayload == "CORRUPTED_BLOB") throw GeneralSecurityException("AEADBadTagException")
                    return cipherPayload.removePrefix("enc:")
                }
            }
            val mixedVault = CredentialVault(store, decryptOnlyCorruptCipher)

            val refMs = KstClock.parseYmdToKstMidnightMs("2026-12-10")!!
            val tasks = JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "t1"); put("accountId", "acc_ok"); put("name", "정상")
                    put("court", "1코트"); put("date", "2026-12-15"); put("time1", "09 ~ 10"); put("time2", "선택안함")
                })
                put(JSONObject().apply {
                    put("id", "t2_dup"); put("accountId", "acc_ok"); put("name", "중복")
                    put("court", "2코트"); put("date", "2026-12-15"); put("time1", "10 ~ 11"); put("time2", "선택안함")
                })
                put(JSONObject().apply {
                    put("id", "t3_c4"); put("accountId", "acc_other"); put("name", "규칙위반")
                    put("court", "4코트"); put("date", "2026-12-15"); put("time1", "07 ~ 08"); put("time2", "선택안함")
                })
                put(JSONObject().apply {
                    put("id", "t4_vault"); put("accountId", "acc_corrupt"); put("name", "키손상")
                    put("court", "3코트"); put("date", "2026-12-16"); put("time1", "11 ~ 12"); put("time2", "선택안함")
                })
            }.toString()

            val base = "http://127.0.0.1:${server.port}"
            val ep = ServerEndpointConfig(base, "$base/m/sub01_07_01_save.php", "$base/m/sub01_07_01.html", autoDetect = false)
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = mixedVault,
                clock = { refMs }
            )
            val out = runner.runBatch(tasks, retryCount = 1, initialEndpoints = ep)
            assertEquals("Only the single valid non-duplicate task may transmit POST", 1, saveHits.get())
            assertEquals(1, out.successCount)
            assertEquals(3, out.failCount)

            val items = JSONObject(out.reportJson).getJSONArray("items")
            assertEquals("SUCCEEDED", items.getJSONObject(0).getString("executionState"))
            assertEquals("BLOCKED", items.getJSONObject(1).getString("status"))
            assertEquals("BLOCKED", items.getJSONObject(1).getString("executionState"))
            assertEquals("BLOCKED", items.getJSONObject(2).getString("status"))
            assertEquals("RECOVERY_NEEDED", items.getJSONObject(3).getString("status"))
            assertEquals("RECOVERY_NEEDED", items.getJSONObject(3).getString("executionState"))
        }
    }

    @Test
    fun `ExecutionJournal detects crash mid-run and CredentialVault surfaces and cleans Keystore decrypt error`() {
        val jStore = MemJournalStore()
        val sampleTasks = """[{"id":"t99","accountId":"acc_c","name":"갑","date":"2026-12-20","court":"2코트","time1":"09 ~ 10"}]"""
        ExecutionJournal.beginRun(jStore, "run_crash_1", "FOREGROUND", sampleTasks, nowMs = 1796569200_000L)
        assertNotNull(jStore.getString(ExecutionJournal.KEY_ACTIVE_JOURNAL_JSON))

        // Simulate crash before finishRun -> next app launch consumes interrupted report
        val recoveryJson = ExecutionJournal.consumeInterruptedRecoveryReport(jStore, nowMs = 1796569260_000L)
        assertNotNull(recoveryJson)
        assertNull(jStore.getString(ExecutionJournal.KEY_ACTIVE_JOURNAL_JSON))
        val recObj = JSONObject(recoveryJson!!)
        assertTrue(recObj.getBoolean("recoveredFromCrash"))
        assertTrue(recObj.getBoolean("needsRecovery"))
        assertEquals("RECOVERY_NEEDED", recObj.getJSONArray("items").getJSONObject(0).getString("executionState"))

        // Second consume is null
        assertNull(ExecutionJournal.consumeInterruptedRecoveryReport(jStore))

        // Keystore failure detection & cleanup
        val vStore = MemVaultStore()
        val cipher = CorruptibleCipher()
        val vault = CredentialVault(vStore, cipher)
        vault.saveCredentials("acc_x", "pw", "php", "uniq", "uid_x")
        assertTrue(vault.getStatus("acc_x").hasSession)
        cipher.throwDecryptError = true
        // Trigger in-process decryption failure OR fresh launch with invalidated Keystore
        assertNull(vault.getCredentials("acc_x"))
        val errStatus = CredentialVault(vStore, cipher).getStatus("acc_x")
        assertTrue(errStatus.decryptError)
        assertTrue(vault.getStatus("acc_x").decryptError)
        assertTrue(errStatus.toJson().getBoolean("recoveryRequired"))
        assertFalse(errStatus.hasSession)
        assertTrue(vault.recoverCorruptedEntry("acc_x"))
        cipher.throwDecryptError = false
        val cleanedStatus = vault.getStatus("acc_x")
        assertFalse(cleanedStatus.decryptError)
        assertFalse(cleanedStatus.hasSession)
    }

    @Test
    fun `cancelFlag interrupts sleepInterruptibly promptly and emits CANCELLED executionState`() {
        val euc = Charset.forName("EUC-KR")
        val hits = AtomicInteger(0)
        LocalTestHttpServer().use { server ->
            server.route("/m/sub01_07_01_save.php") {
                hits.incrementAndGet()
                LocalTestHttpServer.TestResponse(
                    statusCode = 429,
                    headers = mapOf("Retry-After" to listOf("5"), "Content-Type" to listOf("text/html; charset=euc-kr")),
                    body = "잠시 후 다시 시도해주세요".toByteArray(euc)
                )
            }
            server.start()

            val base = "http://127.0.0.1:${server.port}"
            val vault = CredentialVault(MemVaultStore(), CorruptibleCipher())
            vault.saveCredentials("acc_can", "pw", "php_can", "")
            val ep = ServerEndpointConfig(base, "$base/m/sub01_07_01_save.php", "$base/m/sub01_07_01.html", autoDetect = false)
            val refMs = KstClock.parseYmdToKstMidnightMs("2026-12-10")!!
            val cancelFlag = AtomicBoolean(false)
            val runner = ReservationBatchRunner(
                httpClient = DbgtaHttpClient(allowLoopbackHttp = true),
                endpointDetector = ServerEndpointDetector(allowLoopbackHttp = true),
                vault = vault,
                clock = { refMs }
            )
            val pool = Executors.newSingleThreadExecutor()
            val t0 = System.currentTimeMillis()
            val fut = pool.submit<ReservationBatchRunner.BatchRunOutput> {
                runner.runBatch(
                    """[{"id":"t_c","accountId":"acc_can","name":"취소테스트","court":"1코트","date":"2026-12-15","time1":"09 ~ 10"}]""",
                    retryCount = 3,
                    initialEndpoints = ep,
                    cancelFlag = cancelFlag
                )
            }
            // Wait until attempt 1 hits 429 and enters 5s Retry-After backoff, then flip cancelFlag
            val deadline = System.currentTimeMillis() + 2000L
            while (hits.get() < 1 && System.currentTimeMillis() < deadline) Thread.sleep(10)
            Thread.sleep(60)
            cancelFlag.set(true)
            val out = fut.get(1500, TimeUnit.MILLISECONDS)
            val elapsed = System.currentTimeMillis() - t0
            pool.shutdownNow()

            assertTrue("Expected interruptible sleep to abort far faster than 5000ms (saw ${elapsed}ms)", elapsed < 1500L)
            val item0 = JSONObject(out.reportJson).getJSONArray("items").getJSONObject(0)
            assertEquals("CANCELLED", item0.getString("status"))
            assertEquals("CANCELLED", item0.getString("executionState"))
        }
    }

    @Test
    fun `MainActivity bridge recovers corrupted vault entry with zero overloaded JavascriptInterface methods`() {
        val bridgeMethods = MainActivity.AndroidBridge::class.java.declaredMethods
            .filter { it.isAnnotationPresent(JavascriptInterface::class.java) }
        val overloaded = bridgeMethods.groupBy { it.name }.filterValues { it.size > 1 }
        assertTrue(overloaded.isEmpty())
        val byName = bridgeMethods.associateBy { it.name }
        assertEquals(1, byName["recoverVaultAccountNative"]?.parameterCount)
    }
}
