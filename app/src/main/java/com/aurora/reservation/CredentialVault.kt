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
import java.util.concurrent.ConcurrentHashMap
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
    val maskedSession: String,
    val decryptError: Boolean = false,
    val decryptErrorDetail: String = "",
    val hasUniqid: Boolean = false,
    val updatedAtMs: Long = 0L
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("hasPassword", hasPassword)
        put("hasSession", hasSession)
        put("hasUniqid", hasUniqid)
        put("updatedAtMs", updatedAtMs)
        put("maskedSession", maskedSession)
        put("decryptError", decryptError)
        put("recoveryRequired", decryptError)
        put("errorMessage", decryptErrorDetail)
    }
}

private data class DecryptRecordResult(
    val secrets: AccountSecrets?,
    val corruptPayloadPresent: Boolean = false,
    val errorDetail: String = ""
)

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
        prefs.edit().putString(key, value).commit()
    }
    override fun remove(key: String) {
        prefs.edit().remove(key).commit()
    }
    override fun keys(): Set<String> = prefs.all.keys.toSet()
}

/**
 * Hardware-backed Android Keystore AES-256-GCM cipher (API 24+).
 */
class AndroidKeystoreSecretCipher(
    private val alias: String = KEY_ALIAS
) : SecretCipher {

    @Volatile
    private var cachedKey: SecretKey? = null

    private fun getOrCreateKey(): SecretKey {
        cachedKey?.let { return it }
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = ks.getKey(alias, null) as? SecretKey
        if (existing != null) {
            cachedKey = existing
            return existing
        }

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
        return generator.generateKey().also { cachedKey = it }
    }

    override fun encrypt(plainText: String): String {
        return try {
            encryptWithKey(getOrCreateKey(), plainText)
        } catch (firstError: Exception) {
            if (!isRecoverableKeystoreError(firstError)) throw firstError
            // Reset corrupted/invalidated Android Keystore alias so new credentials can still be protected
            deleteAliasQuietly()
            encryptWithKey(getOrCreateKey(), plainText)
        }
    }

    private fun encryptWithKey(secretKey: SecretKey, plainText: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
        val combined = ByteArray(iv.size + encrypted.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(encrypted, 0, combined, iv.size, encrypted.size)
        return PREFIX + Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun deleteAliasQuietly() {
        cachedKey = null
        runCatching {
            val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
            if (ks.containsAlias(alias)) {
                ks.deleteEntry(alias)
            }
        }
    }

    private fun isRecoverableKeystoreError(t: Throwable): Boolean =
        t is java.security.UnrecoverableKeyException ||
            t is java.security.InvalidKeyException ||
            t is java.security.KeyStoreException ||
            t.javaClass.name.contains("KeyPermanentlyInvalidatedException")

    override fun decrypt(cipherPayload: String): String {
        require(cipherPayload.startsWith(PREFIX)) { "Invalid vault payload header" }
        val combined = Base64.decode(cipherPayload.removePrefix(PREFIX), Base64.NO_WRAP)
        require(combined.size > GCM_IV_LENGTH) { "Corrupted vault payload" }
        val iv = combined.copyOfRange(0, GCM_IV_LENGTH)
        val ciphertext = combined.copyOfRange(GCM_IV_LENGTH, combined.size)
        return try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
            val plainBytes = cipher.doFinal(ciphertext)
            String(plainBytes, StandardCharsets.UTF_8)
        } catch (e: Exception) {
            if (isRecoverableKeystoreError(e)) {
                cachedKey = null
            }
            throw e
        }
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
    // Cache status keyed by canonical accountId + observed raw encoded payload to avoid
    // repeated Keystore/AES-GCM decryptions while remaining coherent across direct store updates.
    private val statusCache = ConcurrentHashMap<String, Pair<String?, AccountSecretStatus>>()

    fun saveCredentials(
        accountId: String,
        userPw: String?,
        phpsessid: String?,
        uniqid: String?,
        userId: String? = null
    ) {
        val canonicalId = normalizeAccountId(accountId)
        if (canonicalId.isBlank()) return
        synchronized(VAULT_LOCK) {
            val existing = getCredentialsLocked(canonicalId)
            val nextUserId = if (!userId.isNullOrBlank()) userId.trim() else (existing?.userId ?: "")
            val nextPw = if (!userPw.isNullOrBlank()) userPw else (existing?.userPw ?: "")
            val nextPhp = if (phpsessid != null) phpsessid.trim() else (existing?.phpsessid ?: "")
            val nextUniq = if (uniqid != null) uniqid.trim() else (existing?.uniqid ?: "")

            val nowMs = System.currentTimeMillis()
            val json = JSONObject().apply {
                put("userId", nextUserId)
                put("userPw", nextPw)
                put("phpsessid", nextPhp)
                put("uniqid", nextUniq)
                put("updatedAt", nowMs)
            }
            val encrypted = cipher.encrypt(json.toString())
            store.putString(keyFor(canonicalId), encrypted)
            statusCache[canonicalId] = encrypted to AccountSecretStatus(
                hasPassword = nextPw.isNotBlank(),
                hasSession = nextPhp.isNotBlank(),
                maskedSession = maskToken(nextPhp),
                hasUniqid = nextUniq.isNotBlank(),
                updatedAtMs = nowMs
            )
        }
    }

    fun updateCookies(accountId: String, phpsessid: String, uniqid: String) {
        saveCredentials(
            accountId = accountId,
            userPw = null,
            phpsessid = phpsessid.trim().ifBlank { null },
            uniqid = uniqid.trim().ifBlank { null }
        )
    }

    fun clearSessionCookies(accountId: String) {
        saveCredentials(
            accountId = accountId,
            userPw = null,
            phpsessid = "",
            uniqid = ""
        )
    }

    fun getCredentials(accountId: String): AccountSecrets? {
        val canonicalId = normalizeAccountId(accountId)
        if (canonicalId.isBlank()) return null
        return synchronized(VAULT_LOCK) {
            getCredentialsLocked(canonicalId)
        }
    }

    private fun getCredentialsLocked(canonicalId: String): AccountSecrets? {
        val res = getCredentialsWithStatusLocked(canonicalId)
        if (res.corruptPayloadPresent && res.secrets == null) {
            val latestEncoded = store.getString(keyFor(canonicalId))
            statusCache[canonicalId] = latestEncoded to AccountSecretStatus(
                hasPassword = false,
                hasSession = false,
                maskedSession = "",
                decryptError = true,
                decryptErrorDetail = res.errorDetail
            )
        }
        return res.secrets
    }

    private fun getCredentialsWithStatusLocked(canonicalId: String): DecryptRecordResult {
        val primary = decryptRecordWithStatus(keyFor(canonicalId))
        // Heal legacy modal/account_modal prefixed records saved by older builds
        val legacyKeys = listOf("account_modal:$canonicalId", "modal:$canonicalId")
        for (legacyId in legacyKeys) {
            val legacyRes = decryptRecordWithStatus(keyFor(legacyId))
            val legacy = legacyRes.secrets ?: continue
            val pSec = primary.secrets
            val mergedUserId = pSec?.userId?.ifBlank { null } ?: legacy.userId
            val mergedPw = pSec?.userPw?.ifBlank { null } ?: legacy.userPw
            val mergedPhp = pSec?.phpsessid?.ifBlank { null } ?: legacy.phpsessid
            val mergedUniq = pSec?.uniqid?.ifBlank { null } ?: legacy.uniqid
            val merged = AccountSecrets(
                userPw = mergedPw,
                phpsessid = mergedPhp,
                uniqid = mergedUniq,
                updatedAt = maxOf(pSec?.updatedAt ?: 0L, legacy.updatedAt),
                userId = mergedUserId
            )
            val json = JSONObject().apply {
                put("userId", merged.userId)
                put("userPw", merged.userPw)
                put("phpsessid", merged.phpsessid)
                put("uniqid", merged.uniqid)
                put("updatedAt", System.currentTimeMillis())
            }
            store.putString(keyFor(canonicalId), cipher.encrypt(json.toString()))
            store.remove(keyFor(legacyId))
            return DecryptRecordResult(merged)
        }
        return primary
    }

    private fun decryptRecordWithStatus(storageKey: String): DecryptRecordResult {
        val encoded = store.getString(storageKey) ?: return DecryptRecordResult(null, false, "")
        return try {
            val raw = cipher.decrypt(encoded)
            val obj = JSONObject(raw)
            DecryptRecordResult(
                secrets = AccountSecrets(
                    userPw = obj.optString("userPw", ""),
                    phpsessid = obj.optString("phpsessid", ""),
                    uniqid = obj.optString("uniqid", ""),
                    updatedAt = obj.optLong("updatedAt", 0L),
                    userId = obj.optString("userId", "")
                ),
                corruptPayloadPresent = false
            )
        } catch (e: Exception) {
            DecryptRecordResult(
                secrets = null,
                corruptPayloadPresent = true,
                errorDetail = "Keystore 복호화 실패 (${e.javaClass.simpleName}: ${e.message ?: "손상/키 변경"})"
            )
        }
    }

    fun getStatus(accountId: String): AccountSecretStatus {
        val canonicalId = normalizeAccountId(accountId)
        if (canonicalId.isBlank()) return AccountSecretStatus(false, false, "")
        val key = keyFor(canonicalId)
        val encoded = store.getString(key)
        val cached = statusCache[canonicalId]
        if (cached != null && cached.first == encoded) {
            if (encoded != null || (store.getString(keyFor("account_modal:$canonicalId")) == null && store.getString(keyFor("modal:$canonicalId")) == null)) {
                return cached.second
            }
        }
        val res = synchronized(VAULT_LOCK) { getCredentialsWithStatusLocked(canonicalId) }
        val secrets = res.secrets
        val latestEncoded = store.getString(key)
        val status = when {
            secrets != null -> AccountSecretStatus(
                hasPassword = secrets.userPw.isNotBlank(),
                hasSession = secrets.phpsessid.isNotBlank(),
                maskedSession = maskToken(secrets.phpsessid),
                hasUniqid = secrets.uniqid.isNotBlank(),
                updatedAtMs = secrets.updatedAt
            )
            res.corruptPayloadPresent -> AccountSecretStatus(
                hasPassword = false,
                hasSession = false,
                maskedSession = "",
                decryptError = true,
                decryptErrorDetail = res.errorDetail
            )
            else -> AccountSecretStatus(false, false, "")
        }
        statusCache[canonicalId] = latestEncoded to status
        return status
    }

    fun recoverCorruptedEntry(accountId: String): Boolean {
        val canonicalId = normalizeAccountId(accountId)
        if (canonicalId.isBlank()) return false
        return synchronized(VAULT_LOCK) {
            val res = getCredentialsWithStatusLocked(canonicalId)
            if (res.corruptPayloadPresent) {
                store.remove(keyFor(canonicalId))
                store.remove(keyFor("account_modal:$canonicalId"))
                store.remove(keyFor("modal:$canonicalId"))
                statusCache.remove(canonicalId)
                true
            } else {
                false
            }
        }
    }

    fun getBulkStatusesJson(accountIdsJson: String): JSONObject {
        val out = JSONObject()
        val ids = runCatching { JSONArray(accountIdsJson) }.getOrNull() ?: return out
        for (i in 0 until ids.length()) {
            val rawId = ids.optString(i, "").trim()
            if (rawId.isNotBlank()) {
                out.put(rawId, getStatus(rawId).toJson())
            }
        }
        return out
    }

    fun deleteCredentials(accountId: String) {
        val canonicalId = normalizeAccountId(accountId)
        if (canonicalId.isBlank()) return
        synchronized(VAULT_LOCK) {
            store.remove(keyFor(canonicalId))
            store.remove(keyFor("account_modal:$canonicalId"))
            store.remove(keyFor("modal:$canonicalId"))
            statusCache.remove(canonicalId)
        }
    }

    /**
     * Fast metadata-only scrub stripping inline secrets without modifying Keystore state.
     * Used when snapshotting registered account metadata into scheduler preferences.
     */
    fun scrubAccountsMetadataJson(accountsJson: String): String {
        val input = runCatching { JSONArray(accountsJson) }.getOrNull() ?: return "[]"
        val output = JSONArray()
        for (i in 0 until input.length()) {
            val obj = input.optJSONObject(i) ?: continue
            val clone = JSONObject()
            val accountId = resolveAccountKey(obj, i)
            clone.put("id", obj.optString("id", "").ifBlank { accountId })
            clone.put("accountId", accountId)
            val name = obj.optString("name", "").trim()
            if (name.isNotEmpty()) clone.put("name", name)
            val uid = obj.optString("userId", "").trim()
            if (uid.isNotEmpty()) clone.put("userId", uid)
            clone.put("hasPassword", obj.optBoolean("hasPassword", false))
            clone.put("hasSession", obj.optBoolean("hasSession", false))
            clone.put("vaultDecryptError", obj.optBoolean("vaultDecryptError", false))
            output.put(clone)
        }
        return output.toString()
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
            if (clone.has("accountId")) {
                clone.put("accountId", accountId)
            } else {
                clone.put("id", accountId)
            }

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
            val accountId = normalizeAccountId(
                clone.optString("accountId", "").ifBlank {
                    clone.optString("userId", "").ifBlank { "task_acc_$i" }
                }
            )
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
        val explicitAccountId = normalizeAccountId(obj.optString("accountId", ""))
        if (explicitAccountId.isNotEmpty()) return explicitAccountId
        val existingId = normalizeAccountId(obj.optString("id", ""))
        if (existingId.isNotEmpty()) return existingId
        val userId = obj.optString("userId", "").trim()
        if (userId.isNotEmpty()) return "uid_$userId"
        return "acc_$index"
    }

    private fun keyFor(accountId: String): String =
        "cred_${accountId.replace(Regex("[^A-Za-z0-9._-]"), "_")}"

    companion object {
        private const val VAULT_PREFS = "teco_vault_prefs"
        private val VAULT_LOCK = Any()

        fun normalizeAccountId(rawAccountId: String): String {
            var cleaned = rawAccountId.trim()
            if (cleaned.startsWith("account_modal:")) {
                cleaned = cleaned.removePrefix("account_modal:").trim()
            } else if (cleaned.startsWith("modal:")) {
                cleaned = cleaned.removePrefix("modal:").trim()
            }
            return cleaned
        }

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
