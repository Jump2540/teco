package com.aurora.reservation

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class AccountSecrets(
    val userPw: String,
    val phpsessid: String,
    val uniqid: String,
    val updatedAt: Long,
    val userId: String = ""
)

data class AccountSecretStatus(
    val hasPassword: Boolean,
    val hasSession: Boolean,
    val maskedSession: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("hasPassword", hasPassword)
        put("hasSession", hasSession)
        put("maskedSession", maskedSession)
    }
}

interface SecretCipher {
    fun encrypt(plainText: String): String
    fun decrypt(cipherPayload: String): String
}

interface VaultStore {
    fun getString(key: String): String?
    fun putString(key: String, value: String)
    fun remove(key: String)
    fun keys(): Set<String>
}

class SharedPrefsVaultStore(private val prefs: SharedPreferences) : VaultStore {
    override fun getString(key: String): String? = prefs.getString(key, null)
    override fun putString(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }
    override fun remove(key: String) {
        prefs.edit().remove(key).apply()
    }
    override fun keys(): Set<String> = prefs.all.keys.toSet()
}

/**
 * Hardware-backed Android Keystore AES-256-GCM cipher (API 24+).
 */
class AndroidKeystoreSecretCipher(
    private val alias: String = KEY_ALIAS
) : SecretCipher {

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = ks.getKey(alias, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    override fun encrypt(plainText: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
        val combined = ByteArray(iv.size + encrypted.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(encrypted, 0, combined, iv.size, encrypted.size)
        return PREFIX + Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    override fun decrypt(cipherPayload: String): String {
        require(cipherPayload.startsWith(PREFIX)) { "Invalid vault payload header" }
        val combined = Base64.decode(cipherPayload.removePrefix(PREFIX), Base64.NO_WRAP)
        require(combined.size > GCM_IV_LENGTH) { "Corrupted vault payload" }
        val iv = combined.copyOfRange(0, GCM_IV_LENGTH)
        val ciphertext = combined.copyOfRange(GCM_IV_LENGTH, combined.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
        val plainBytes = cipher.doFinal(ciphertext)
        return String(plainBytes, StandardCharsets.UTF_8)
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "com.aurora.reservation.vault.aes256"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val PREFIX = "v1:"
        private const val GCM_IV_LENGTH = 12
        private const val GCM_TAG_BITS = 128
    }
}

/**
 * Encrypted credential vault keeping passwords (userPw) and session cookies
 * (PHPSESSID, uniq_id) out of WebView localStorage and plaintext SharedPreferences.
 */
class CredentialVault(
    private val store: VaultStore,
    private val cipher: SecretCipher
) {

    fun saveCredentials(
        accountId: String,
        userPw: String?,
        phpsessid: String?,
        uniqid: String?,
        userId: String? = null
    ) {
        if (accountId.isBlank()) return
        val existing = getCredentials(accountId)
        val nextUserId = if (!userId.isNullOrBlank()) userId.trim() else (existing?.userId ?: "")
        val nextPw = if (!userPw.isNullOrBlank()) userPw else (existing?.userPw ?: "")
        val nextPhp = if (phpsessid != null) phpsessid.trim() else (existing?.phpsessid ?: "")
        val nextUniq = if (uniqid != null) uniqid.trim() else (existing?.uniqid ?: "")

        val json = JSONObject().apply {
            put("userId", nextUserId)
            put("userPw", nextPw)
            put("phpsessid", nextPhp)
            put("uniqid", nextUniq)
            put("updatedAt", System.currentTimeMillis())
        }
        store.putString(keyFor(accountId), cipher.encrypt(json.toString()))
    }

    fun updateCookies(accountId: String, phpsessid: String, uniqid: String) {
        saveCredentials(
            accountId = accountId,
            userPw = null,
            phpsessid = phpsessid.trim(),
            uniqid = uniqid.trim()
        )
    }

    fun getCredentials(accountId: String): AccountSecrets? {
        if (accountId.isBlank()) return null
        val encoded = store.getString(keyFor(accountId)) ?: return null
        return runCatching {
            val raw = cipher.decrypt(encoded)
            val obj = JSONObject(raw)
            AccountSecrets(
                userPw = obj.optString("userPw", ""),
                phpsessid = obj.optString("phpsessid", ""),
                uniqid = obj.optString("uniqid", ""),
                updatedAt = obj.optLong("updatedAt", 0L),
                userId = obj.optString("userId", "")
            )
        }.getOrNull()
    }

    fun getStatus(accountId: String): AccountSecretStatus {
        val secrets = getCredentials(accountId)
        if (secrets == null) {
            return AccountSecretStatus(false, false, "")
        }
        val hasPw = secrets.userPw.isNotBlank()
        val hasSess = secrets.phpsessid.isNotBlank()
        return AccountSecretStatus(
            hasPassword = hasPw,
            hasSession = hasSess,
            maskedSession = maskToken(secrets.phpsessid)
        )
    }

    fun deleteCredentials(accountId: String) {
        if (accountId.isBlank()) return
        store.remove(keyFor(accountId))
    }

    /**
     * Migrates any inline userPw / phpsessid / uniqid in an accounts JSON array
     * into the encrypted vault, and returns scrubbed JSON with secrets stripped.
     */
    fun migrateAndScrubAccountsJson(accountsJson: String): String {
        val input = runCatching { JSONArray(accountsJson) }.getOrNull() ?: return "[]"
        val output = JSONArray()
        for (i in 0 until input.length()) {
            val obj = input.optJSONObject(i) ?: continue
            val clone = JSONObject(obj.toString())
            val accountId = resolveAccountKey(clone, i)
            clone.put("id", accountId)

            val rawUserId = clone.optString("userId", "").trim()
            val rawPw = clone.optString("userPw", "")
            val rawPhp = clone.optString("phpsessid", "")
            val rawUniq = clone.optString("uniqid", "").ifBlank { clone.optString("uniq_id", "") }
            if (rawUserId.isNotBlank() || rawPw.isNotBlank() || rawPhp.isNotBlank() || rawUniq.isNotBlank()) {
                saveCredentials(
                    accountId = accountId,
                    userPw = rawPw.ifBlank { null },
                    phpsessid = if (rawPhp.isNotBlank()) rawPhp else null,
                    uniqid = if (rawUniq.isNotBlank()) rawUniq else null,
                    userId = rawUserId.ifBlank { null }
                )
            }

            clone.remove("userPw")
            clone.remove("phpsessid")
            clone.remove("uniqid")
            clone.remove("uniq_id")

            val status = getStatus(accountId)
            clone.put("hasPassword", status.hasPassword)
            clone.put("hasSession", status.hasSession)
            clone.put("maskedSession", status.maskedSession)
            output.put(clone)
        }
        return output.toString()
    }

    /**
     * Migrates any inline credentials found in scheduled task items into the vault
     * and strips secret fields from tasksJson before persisting to SharedPreferences.
     */
    fun scrubTasksJson(tasksJson: String): String {
        val input = runCatching { JSONArray(tasksJson) }.getOrNull() ?: return "[]"
        val output = JSONArray()
        for (i in 0 until input.length()) {
            val task = input.optJSONObject(i) ?: continue
            val clone = JSONObject(task.toString())
            val accountId = clone.optString("accountId", "").ifBlank {
                clone.optString("userId", "").ifBlank { "task_acc_$i" }
            }
            clone.put("accountId", accountId)

            val rawUserId = clone.optString("userId", "").trim()
            val rawPw = clone.optString("userPw", "")
            val rawPhp = clone.optString("phpsessid", "")
            val rawUniq = clone.optString("uniqid", "").ifBlank { clone.optString("uniq_id", "") }
            if (rawUserId.isNotBlank() || rawPw.isNotBlank() || rawPhp.isNotBlank() || rawUniq.isNotBlank()) {
                saveCredentials(
                    accountId = accountId,
                    userPw = rawPw.ifBlank { null },
                    phpsessid = if (rawPhp.isNotBlank()) rawPhp else null,
                    uniqid = if (rawUniq.isNotBlank()) rawUniq else null,
                    userId = rawUserId.ifBlank { null }
                )
            }

            clone.remove("userPw")
            clone.remove("phpsessid")
            clone.remove("uniqid")
            clone.remove("uniq_id")
            output.put(clone)
        }
        return output.toString()
    }

    private fun resolveAccountKey(obj: JSONObject, index: Int): String {
        val existingId = obj.optString("id", "").trim()
        if (existingId.isNotEmpty()) return existingId
        val userId = obj.optString("userId", "").trim()
        if (userId.isNotEmpty()) return "uid_$userId"
        return "acc_$index"
    }

    private fun keyFor(accountId: String): String =
        "cred_${accountId.replace(Regex("[^A-Za-z0-9._-]"), "_")}"

    companion object {
        private const val VAULT_PREFS = "teco_vault_prefs"

        fun create(context: Context): CredentialVault {
            val prefs = context.getSharedPreferences(VAULT_PREFS, Context.MODE_PRIVATE)
            return CredentialVault(SharedPrefsVaultStore(prefs), AndroidKeystoreSecretCipher())
        }

        fun maskToken(token: String): String {
            val trimmed = token.trim()
            if (trimmed.isEmpty()) return ""
            if (trimmed.length <= 6) return "••••"
            return "${trimmed.take(3)}••••${trimmed.takeLast(2)}"
        }
    }
}
