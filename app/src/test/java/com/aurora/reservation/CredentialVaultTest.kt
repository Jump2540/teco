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
}
