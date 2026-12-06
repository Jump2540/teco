package com.aurora.reservation

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.StandardCharsets
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class CredentialVaultTest {

    private class JvmAesGcmCipher : SecretCipher {
        private val key: SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

        override fun encrypt(plainText: String): String {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.ENCRYPT_MODE, key)
            val iv = c.iv
            val enc = c.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
            val combined = ByteArray(iv.size + enc.size)
            System.arraycopy(iv, 0, combined, 0, iv.size)
            System.arraycopy(enc, 0, combined, iv.size, enc.size)
            return "v1:" + Base64.getEncoder().encodeToString(combined)
        }

        override fun decrypt(cipherPayload: String): String {
            val combined = Base64.getDecoder().decode(cipherPayload.removePrefix("v1:"))
            val iv = combined.copyOfRange(0, 12)
            val ct = combined.copyOfRange(12, combined.size)
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
            return String(c.doFinal(ct), StandardCharsets.UTF_8)
        }
    }

    private class MemoryVaultStore : VaultStore {
        val map = mutableMapOf<String, String>()
        override fun getString(key: String): String? = map[key]
        override fun putString(key: String, value: String) { map[key] = value }
        override fun remove(key: String) { map.remove(key) }
        override fun keys(): Set<String> = map.keys.toSet()
    }

    @Test
    fun `encrypts credentials and scrubs plaintext fields from localStorage and tasks`() {
        val store = MemoryVaultStore()
        val vault = CredentialVault(store, JvmAesGcmCipher())

        val rawAccounts = """
            [
              {
                "id": "acc_alpha",
                "name": "홍길동",
                "userId": "hong123",
                "userPw": "SuperSecretPass!",
                "phpsessid": "php_session_token_987654",
                "uniqid": "uniq_xyz_999"
              }
            ]
        """.trimIndent()

        val scrubbed = vault.migrateAndScrubAccountsJson(rawAccounts)
        assertFalse(scrubbed.contains("SuperSecretPass!"))
        assertFalse(scrubbed.contains("php_session_token_987654"))
        assertFalse(scrubbed.contains("uniq_xyz_999"))

        val parsed = JSONArray(scrubbed).getJSONObject(0)
        assertTrue(parsed.getBoolean("hasPassword"))
        assertTrue(parsed.getBoolean("hasSession"))
        assertEquals("php••••54", parsed.getString("maskedSession"))

        // Verify stored value is encrypted ciphertext, not plaintext
        val storedCiphertext = store.map.values.single()
        assertTrue(storedCiphertext.startsWith("v1:"))
        assertFalse(storedCiphertext.contains("SuperSecretPass!"))

        // Verify vault returns decrypted credentials for native execution
        val secrets = vault.getCredentials("acc_alpha")
        assertNotNull(secrets)
        assertEquals("hong123", secrets!!.userId)
        assertEquals("SuperSecretPass!", secrets.userPw)
        assertEquals("php_session_token_987654", secrets.phpsessid)
        assertEquals("uniq_xyz_999", secrets.uniqid)

        // Verify tasks scrubbing also removes legacy secrets (including uniq_id) before Prefs save
        val rawTasks = """[{"accountId":"acc_alpha","userId":"hong123","userPw":"leak","phpsessid":"p2","uniq_id":"u2","date":"2026-12-01"}]"""
        val scrubbedTasks = vault.scrubTasksJson(rawTasks)
        assertFalse(scrubbedTasks.contains("leak"))
        assertFalse(scrubbedTasks.contains("\"phpsessid\""))
        assertFalse(scrubbedTasks.contains("\"uniqid\""))
        assertFalse(scrubbedTasks.contains("\"uniq_id\""))
        assertEquals("p2", vault.getCredentials("acc_alpha")!!.phpsessid)
        assertEquals("u2", vault.getCredentials("acc_alpha")!!.uniqid)
    }

    @Test
    fun `getStatus accepts PHPSESSID alone without requiring optional uniq_id`() {
        val store = MemoryVaultStore()
        val vault = CredentialVault(store, JvmAesGcmCipher())
        vault.saveCredentials(
            accountId = "acc_php_only",
            userPw = null,
            phpsessid = "php_only_token_123456",
            uniqid = ""
        )
        val status = vault.getStatus("acc_php_only")
        assertTrue(status.hasSession)
        assertFalse(status.hasPassword)
        assertEquals("php••••56", status.maskedSession)
    }

    @Test
    fun `normalizes modal prefixes, self-heals legacy modal keys, and prefers task accountId on migration`() {
        val store = MemoryVaultStore()
        val vault = CredentialVault(store, JvmAesGcmCipher())

        // Simulate saving from modal prefix directly as legacy build did
        vault.saveCredentials(
            accountId = "account_modal:acc_user1",
            userPw = "pw_secret",
            phpsessid = "php_modal_999",
            uniqid = "uniq_modal_999",
            userId = "hong_id"
        )
        // Looking up canonical key heals and retrieves cookies cleanly
        val healed = vault.getCredentials("acc_user1")
        assertNotNull(healed)
        assertEquals("php_modal_999", healed!!.phpsessid)
        assertEquals("uniq_modal_999", healed.uniqid)
        assertEquals("hong_id", healed.userId)
        assertTrue(vault.getStatus("modal:acc_user1").hasSession)

        // Task migration prefers accountId over task.id so secrets attach to the account key
        val rawTasksWithTaskId = """
            [{"id":"task_99","accountId":"acc_target","userId":"kim","userPw":"p123","phpsessid":"p_task","uniqid":"u_task"}]
        """.trimIndent()
        val scrubbed = vault.migrateAndScrubAccountsJson(rawTasksWithTaskId)
        assertFalse(scrubbed.contains("p_task"))
        assertEquals("p_task", vault.getCredentials("acc_target")!!.phpsessid)
        assertEquals("acc_target", JSONArray(scrubbed).getJSONObject(0).getString("accountId"))
    }

    @Test
    fun `corrupted decrypt payload degrades cleanly to null while valid encryption saves`() {
        val store = MemoryVaultStore()
        val inner = JvmAesGcmCipher()
        store.putString("cred_acc_corrupt", "v1:not_valid_base64_payload!!!")
        val vault = CredentialVault(store, inner)

        assertEquals(false, vault.getStatus("acc_corrupt").hasPassword)
        vault.saveCredentials("acc_recover", "pw_ok", "php_ok", "u_ok", userId = "uid_ok")
        val saved = vault.getCredentials("acc_recover")
        assertNotNull(saved)
        assertEquals("pw_ok", saved!!.userPw)
        assertEquals("php_ok", saved.phpsessid)
    }

    @Test
    fun `status cache stays coherent on direct store writes, delete evicts cache, and bulk status query batches accounts`() {
        var decryptCount = 0
        val baseCipher = JvmAesGcmCipher()
        val countingCipher = object : SecretCipher {
            override fun encrypt(plainText: String): String = baseCipher.encrypt(plainText)
            override fun decrypt(cipherPayload: String): String {
                decryptCount++
                return baseCipher.decrypt(cipherPayload)
            }
        }
        val store = MemoryVaultStore()
        val vault = CredentialVault(store, countingCipher)

        vault.saveCredentials("acc_1", "pw1", "php_11111111", "u1", "user1")
        vault.saveCredentials("acc_2", "", "php_22222222", "u2", "user2")
        val afterSaveDecrypts = decryptCount

        // Repeated getStatus calls with unchanged ciphertext must hit cache without re-decrypting
        repeat(20) {
            val st1 = vault.getStatus("acc_1")
            assertTrue(st1.hasPassword)
            assertTrue(st1.hasSession)
        }
        assertEquals(afterSaveDecrypts, decryptCount)

        // Direct store mutation invalidates cache coherence automatically because raw ciphertext differs
        val anotherVault = CredentialVault(store, baseCipher)
        anotherVault.updateCookies("acc_2", "php_updated_99", "u2_new")
        val freshStatus = vault.getStatus("acc_2")
        assertEquals("php••••99", freshStatus.maskedSession)

        // Bulk status JSON covers multiple IDs accurately
        val bulk = vault.getBulkStatusesJson("""["acc_1","acc_2","acc_missing"]""")
        assertTrue(bulk.getJSONObject("acc_1").getBoolean("hasPassword"))
        assertEquals("php••••99", bulk.getJSONObject("acc_2").getString("maskedSession"))
        assertFalse(bulk.getJSONObject("acc_missing").getBoolean("hasSession"))

        // Deletion evicts status cache cleanly
        vault.deleteCredentials("acc_1")
        val deletedStatus = vault.getStatus("acc_1")
        assertFalse(deletedStatus.hasPassword)
        assertFalse(deletedStatus.hasSession)
        assertFalse(deletedStatus.hasUniqid)
    }

    @Test
    fun `status tracks hasUniqid and updatedAtMs accurately across saves and decrypt errors`() {
        val store = MemoryVaultStore()
        val vault = CredentialVault(store, JvmAesGcmCipher())

        vault.saveCredentials("acc_with_uniq", "pw1", "php_abc12345", "uniq_999", userId = "u1")
        val st1 = vault.getStatus("acc_with_uniq")
        assertTrue(st1.hasUniqid)
        assertTrue(st1.updatedAtMs > 0L)
        assertTrue(st1.toJson().getBoolean("hasUniqid"))

        vault.saveCredentials("acc_no_uniq", "pw2", "php_def67890", "", userId = "u2")
        val st2 = vault.getStatus("acc_no_uniq")
        assertFalse(st2.hasUniqid)
        assertTrue(st2.hasSession)

        store.putString("cred_acc_bad", "v1:broken_payload_data")
        val bad = vault.getStatus("acc_bad")
        assertTrue(bad.decryptError)
        assertFalse(bad.hasUniqid)
        assertEquals(0L, bad.updatedAtMs)
    }
}
