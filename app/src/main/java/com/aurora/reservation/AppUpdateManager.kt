package com.aurora.reservation

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

data class AppUpdateConfig(
    val sourceMode: String = SOURCE_GITHUB_RELEASES,
    val githubRepo: String = DEFAULT_GITHUB_REPO,
    val customManifestUrl: String = "",
    val autoCheckEnabled: Boolean = true,
    val lastCheckEpochMs: Long = 0L,
    val ignoredVersionCode: Int = 0,
    val githubApiBaseUrl: String = DEFAULT_GITHUB_API_BASE,
    val githubWebBaseUrl: String = DEFAULT_GITHUB_WEB_BASE
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("sourceMode", sourceMode)
        put("githubRepo", githubRepo)
        put("customManifestUrl", customManifestUrl)
        put("autoCheckEnabled", autoCheckEnabled)
        put("lastCheckEpochMs", lastCheckEpochMs)
        put("ignoredVersionCode", ignoredVersionCode)
    }

    companion object {
        const val SOURCE_GITHUB_RELEASES = "GITHUB_RELEASES"
        const val SOURCE_CUSTOM_MANIFEST = "CUSTOM_MANIFEST"
        const val DEFAULT_GITHUB_REPO = "Jump2540/teco"
        const val DEFAULT_GITHUB_API_BASE = "https://api.github.com"
        const val DEFAULT_GITHUB_WEB_BASE = "https://github.com"

        private val REPO_PATTERN = Regex("^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$")

        fun sanitizeGithubRepo(raw: String?): String {
            val cleaned = (raw ?: "").trim().removePrefix("https://github.com/").removeSuffix(".git").trim('/')
            require(REPO_PATTERN.matches(cleaned)) {
                "올바른 GitHub 저장소 형식(owner/repo)이 아닙니다: $raw"
            }
            return cleaned
        }

        fun normalizeConfig(
            rawJson: String,
            existing: AppUpdateConfig = AppUpdateConfig(),
            allowLoopbackHttp: Boolean = false
        ): AppUpdateConfig {
            val trimmed = AppUpdateParser.stripJsonLeadingBom(rawJson)
            require(trimmed.startsWith("{")) {
                "매니페스트 응답이 올바른 JSON 객체 형식이 아닙니다."
            }
            val obj = JSONObject(trimmed)
            val modeRaw = AppUpdateParser.optNonNullString(obj, "sourceMode")
                .ifBlank { existing.sourceMode }
                .uppercase()
            val mode = if (modeRaw == SOURCE_CUSTOM_MANIFEST) SOURCE_CUSTOM_MANIFEST else SOURCE_GITHUB_RELEASES

            val repoRaw = AppUpdateParser.optNonNullString(obj, "githubRepo")
            val repo = if (repoRaw.isNotBlank()) {
                sanitizeGithubRepo(repoRaw)
            } else {
                existing.githubRepo
            }

            val customUrlRaw = AppUpdateParser.optNonNullString(obj, "customManifestUrl")
                .ifBlank { if (obj.has("customManifestUrl")) "" else existing.customManifestUrl }
            val customUrl = if (customUrlRaw.isEmpty()) {
                if (mode == SOURCE_CUSTOM_MANIFEST) {
                    throw IllegalArgumentException("커스텀 매니페스트 URL을 입력해 주세요.")
                }
                ""
            } else {
                ServerEndpointConfig.normalizeAndValidateUrl(customUrlRaw, allowLoopbackHttp)
            }

            val autoCheck = if (obj.has("autoCheckEnabled")) {
                obj.optBoolean("autoCheckEnabled", existing.autoCheckEnabled)
            } else {
                existing.autoCheckEnabled
            }

            return existing.copy(
                sourceMode = mode,
                githubRepo = repo,
                customManifestUrl = customUrl,
                autoCheckEnabled = autoCheck
            )
        }
    }
}

data class AppUpdateManifest(
    val versionCode: Int,
    val versionName: String,
    val apkUrl: String,
    val sha256: String = "",
    val fileSizeBytes: Long = 0L,
    val releaseNotes: String = "",
    val publishedAt: String = "",
    val mandatory: Boolean = false,
    val sourceLabel: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("versionCode", versionCode)
        put("versionName", versionName)
        put("apkUrl", apkUrl)
        put("sha256", sha256)
        put("fileSizeBytes", fileSizeBytes)
        put("releaseNotes", releaseNotes)
        put("publishedAt", publishedAt)
        put("mandatory", mandatory)
        put("sourceLabel", sourceLabel)
    }
}

data class AppUpdateCheckResult(
    val success: Boolean,
    val hasUpdate: Boolean = false,
    val manual: Boolean = false,
    val isSkippedVersion: Boolean = false,
    val currentVersionName: String = "",
    val currentVersionCode: Int = 0,
    val manifest: AppUpdateManifest? = null,
    val errorMessage: String = "",
    val checkedAtEpochMs: Long = System.currentTimeMillis()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("success", success)
        put("hasUpdate", hasUpdate)
        put("manual", manual)
        put("isSkippedVersion", isSkippedVersion)
        put("currentVersionName", currentVersionName)
        put("currentVersionCode", currentVersionCode)
        put("errorMessage", errorMessage)
        put("checkedAtEpochMs", checkedAtEpochMs)
        if (manifest != null) {
            put("manifest", manifest.toJson())
        } else {
            put("manifest", JSONObject.NULL)
        }
    }
}

data class AppUpdateProgress(
    val stage: String,
    val percent: Int = 0,
    val downloadedBytes: Long = 0L,
    val totalBytes: Long = 0L,
    val message: String = "",
    val fileName: String = "",
    val sha256Verified: Boolean = false,
    val signatureVerified: Boolean = false
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("stage", stage)
        put("percent", percent)
        put("downloadedBytes", downloadedBytes)
        put("totalBytes", totalBytes)
        put("message", message)
        put("fileName", fileName)
        put("sha256Verified", sha256Verified)
        put("signatureVerified", signatureVerified)
    }

    companion object {
        const val STAGE_DOWNLOADING = "DOWNLOADING"
        const val STAGE_VERIFYING = "VERIFYING"
        const val STAGE_PERMISSION_REQUIRED = "PERMISSION_REQUIRED"
        const val STAGE_READY_TO_INSTALL = "READY_TO_INSTALL"
        const val STAGE_INSTALLER_LAUNCHED = "INSTALLER_LAUNCHED"
        const val STAGE_FAILED = "FAILED"
    }
}

object AppUpdateParser {

    private val SHA256_HEX = Regex("^[0-9a-f]{64}$")
    private val ALLOWED_GITHUB_HOSTS = setOf(
        "github.com",
        "api.github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "github-releases.githubusercontent.com"
    )

    fun stripJsonLeadingBom(raw: String?): String {
        return (raw ?: "").trimStart { it == '\uFEFF' || it.isWhitespace() }
    }

    fun optNonNullString(obj: JSONObject, key: String): String {
        if (!obj.has(key) || obj.isNull(key)) return ""
        val raw = obj.optString(key, "").trim()
        return if (raw.equals("null", ignoreCase = true)) "" else raw
    }

    fun normalizeVersionName(raw: String?): String {
        val trimmed = (raw ?: "").trim()
        return trimmed.removePrefix("v").removePrefix("V").trim()
    }

    fun parseNumericVersionParts(rawName: String): List<Int> {
        val core = normalizeVersionName(rawName)
            .substringBefore('+')
            .substringBefore('-')
            .trim()
        if (core.isEmpty()) return emptyList()
        return core.split('.').mapNotNull { seg ->
            val digits = seg.takeWhile { it.isDigit() }
            digits.toIntOrNull()
        }
    }

    fun compareVersionNames(remoteName: String, currentName: String): Int {
        val a = parseNumericVersionParts(remoteName)
        val b = parseNumericVersionParts(currentName)
        val len = maxOf(a.size, b.size)
        for (i in 0 until len) {
            val av = a.getOrElse(i) { 0 }
            val bv = b.getOrElse(i) { 0 }
            if (av != bv) return av.compareTo(bv)
        }
        return 0
    }

    fun extractVersionCodeFromTag(tag: String): Int {
        val plusIdx = tag.indexOf('+')
        if (plusIdx >= 0) {
            val digits = tag.substring(plusIdx + 1).takeWhile { it.isDigit() }
            digits.toIntOrNull()?.takeIf { it > 0 }?.let { return it }
        }
        val buildMatch = Regex("""(?:build|vc)[._-]?(\d+)""", RegexOption.IGNORE_CASE).find(tag)
        if (buildMatch != null) {
            buildMatch.groupValues[1].toIntOrNull()?.takeIf { it > 0 }?.let { return it }
        }
        return 0
    }

    fun isRemoteNewer(
        remoteCode: Int,
        remoteName: String,
        currentCode: Int,
        currentName: String
    ): Boolean {
        if (remoteCode > 0 && currentCode > 0) {
            if (remoteCode != currentCode) return remoteCode > currentCode
        }
        return compareVersionNames(remoteName, currentName) > 0
    }

    fun normalizeSha256Hex(raw: String?): String {
        val trimmed = (raw ?: "").trim().lowercase()
        if (trimmed.isEmpty()) return ""
        val clean = trimmed.removePrefix("sha256:")
        require(SHA256_HEX.matches(clean)) {
            "SHA-256 체크섬 형식이 올바르지 않습니다."
        }
        return clean
    }

    fun isTrustedDownloadHost(host: String?, sourceMode: String, allowLoopbackHttp: Boolean): Boolean {
        val h = (host ?: "").lowercase()
        if (h.isEmpty()) return false
        if (allowLoopbackHttp && ServerEndpointConfig.isLoopbackHost(h)) return true
        if (sourceMode == AppUpdateConfig.SOURCE_GITHUB_RELEASES) {
            return ALLOWED_GITHUB_HOSTS.contains(h) ||
                h.endsWith(".githubusercontent.com") ||
                h.endsWith(".github.com")
        }
        return true
    }

    fun resolveAndValidateUrl(
        rawUrl: String,
        baseUrl: String,
        sourceMode: String,
        allowLoopbackHttp: Boolean = false
    ): String {
        val trimmed = rawUrl.trim()
        require(trimmed.isNotEmpty() && !trimmed.any { it.isWhitespace() || it.isISOControl() }) {
            "APK 다운로드 주소가 유효하지 않습니다."
        }
        val lower = trimmed.lowercase()
        require(!lower.startsWith("javascript:") && !lower.startsWith("data:") && !lower.startsWith("file:")) {
            "허용되지 않는 다운로드 URL 스킴입니다."
        }
        val resolved = if (lower.startsWith("http://") || lower.startsWith("https://")) {
            URI(trimmed)
        } else {
            URI(baseUrl).resolve(trimmed)
        }
        val scheme = resolved.scheme?.lowercase() ?: ""
        val host = resolved.host ?: throw IllegalArgumentException("호스트가 없는 URL입니다.")
        require(resolved.rawUserInfo == null) { "URL에 인증 정보를 포함할 수 없습니다." }
        if (scheme != "https") {
            require(allowLoopbackHttp && scheme == "http" && ServerEndpointConfig.isLoopbackHost(host)) {
                "보안을 위해 HTTPS 다운로드 URL만 허용됩니다: $resolved"
            }
        }
        require(isTrustedDownloadHost(host, sourceMode, allowLoopbackHttp)) {
            "신뢰할 수 없는 업데이트 호스트입니다: $host"
        }
        return resolved.toString()
    }

    fun parseManifestJson(
        rawJson: String,
        manifestBaseUrl: String,
        sourceMode: String = AppUpdateConfig.SOURCE_CUSTOM_MANIFEST,
        allowLoopbackHttp: Boolean = false,
        sourceLabel: String = "커스텀 매니페스트"
    ): AppUpdateManifest {
        val trimmed = stripJsonLeadingBom(rawJson)
        require(trimmed.startsWith("{")) {
            "매니페스트 응답이 올바른 JSON 객체 형식이 아닙니다."
        }
        val obj = JSONObject(trimmed)
        val versionCode = obj.optInt("versionCode", obj.optInt("buildNumber", 0))
        val versionNameRaw = optNonNullString(obj, "versionName").ifBlank { optNonNullString(obj, "version") }
        val versionName = normalizeVersionName(versionNameRaw)
        require(versionName.isNotEmpty() || versionCode > 0) {
            "매니페스트에 versionName 또는 versionCode가 없습니다."
        }
        val rawApkUrl = optNonNullString(obj, "apkUrl").ifBlank {
            optNonNullString(obj, "downloadUrl").ifBlank { optNonNullString(obj, "url") }
        }
        val validApkUrl = resolveAndValidateUrl(
            rawUrl = rawApkUrl,
            baseUrl = manifestBaseUrl,
            sourceMode = sourceMode,
            allowLoopbackHttp = allowLoopbackHttp
        )
        val sha256 = normalizeSha256Hex(optNonNullString(obj, "sha256").ifBlank { optNonNullString(obj, "checksum") })
        val size = obj.optLong("fileSizeBytes", obj.optLong("size", 0L)).coerceAtLeast(0L)
        val notes = optNonNullString(obj, "releaseNotes").ifBlank {
            optNonNullString(obj, "notes").ifBlank { optNonNullString(obj, "changelog") }
        }
        val publishedAt = optNonNullString(obj, "publishedAt")
        val mandatory = obj.optBoolean("mandatory", false)
        return AppUpdateManifest(
            versionCode = versionCode,
            versionName = versionName.ifBlank { versionCode.toString() },
            apkUrl = validApkUrl,
            sha256 = sha256,
            fileSizeBytes = size,
            releaseNotes = notes,
            publishedAt = publishedAt,
            mandatory = mandatory,
            sourceLabel = sourceLabel
        )
    }

    fun findManifestAssetUrl(
        assets: JSONArray,
        releaseApiUrl: String,
        allowLoopbackHttp: Boolean = false
    ): String? {
        for (i in 0 until assets.length()) {
            val a = assets.optJSONObject(i) ?: continue
            val name = a.optString("name", "").trim().lowercase()
            if (name == "version.json" || name == "update.json" || name == "manifest.json") {
                val url = a.optString("browser_download_url", "").trim()
                if (url.isNotBlank()) {
                    return resolveAndValidateUrl(
                        rawUrl = url,
                        baseUrl = releaseApiUrl,
                        sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                        allowLoopbackHttp = allowLoopbackHttp
                    )
                }
            }
        }
        return null
    }

    fun selectBestApkAsset(assets: JSONArray): JSONObject? {
        var best: JSONObject? = null
        var bestScore = Int.MIN_VALUE
        for (i in 0 until assets.length()) {
            val a = assets.optJSONObject(i) ?: continue
            val name = a.optString("name", "").trim()
            val lower = name.lowercase()
            if (!lower.endsWith(".apk")) continue
            val url = a.optString("browser_download_url", "").trim()
            if (url.isEmpty()) continue
            var score = 0
            if (lower.contains("release")) score += 20
            if (lower.contains("teco")) score += 10
            if (lower.contains("debug")) score -= 10
            if (lower.contains("unsigned")) score -= 20
            if (score > bestScore) {
                bestScore = score
                best = a
            }
        }
        return best
    }

    fun parseGithubReleaseJson(
        releaseJson: String,
        releaseApiUrl: String,
        optionalSidecarManifestJson: String? = null,
        repoLabel: String = AppUpdateConfig.DEFAULT_GITHUB_REPO,
        allowLoopbackHttp: Boolean = false
    ): AppUpdateManifest {
        val trimmed = stripJsonLeadingBom(releaseJson)
        require(trimmed.startsWith("{")) {
            "릴리스 정보 응답이 올바른 JSON 형식이 아닙니다."
        }
        val obj = JSONObject(trimmed)
        if (obj.optBoolean("draft", false)) {
            throw IllegalStateException("아직 초안(draft) 릴리스만 존재합니다.")
        }
        val tagName = optNonNullString(obj, "tag_name").ifBlank { optNonNullString(obj, "name") }
        val releaseNotes = optNonNullString(obj, "body")
        val publishedAt = optNonNullString(obj, "published_at")
        val assets = obj.optJSONArray("assets") ?: JSONArray()

        if (!optionalSidecarManifestJson.isNullOrBlank()) {
            val sidecarParsed = runCatching {
                parseManifestJson(
                    rawJson = optionalSidecarManifestJson,
                    manifestBaseUrl = releaseApiUrl,
                    sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                    allowLoopbackHttp = allowLoopbackHttp,
                    sourceLabel = "GitHub Releases ($repoLabel)"
                )
            }.getOrNull()
            if (sidecarParsed != null) {
                return sidecarParsed.copy(
                    releaseNotes = sidecarParsed.releaseNotes.ifBlank { releaseNotes },
                    publishedAt = sidecarParsed.publishedAt.ifBlank { publishedAt }
                )
            }
        }

        val apkAsset = selectBestApkAsset(assets)
            ?: throw IllegalStateException("릴리스에 APK 파일이 첨부되어 있지 않습니다.")
        val rawUrl = optNonNullString(apkAsset, "browser_download_url")
        val apkUrl = resolveAndValidateUrl(
            rawUrl = rawUrl,
            baseUrl = releaseApiUrl,
            sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
            allowLoopbackHttp = allowLoopbackHttp
        )
        val versionName = normalizeVersionName(tagName).ifBlank {
            normalizeVersionName(optNonNullString(apkAsset, "name").substringBefore(".apk"))
        }
        val versionCode = extractVersionCodeFromTag(tagName)
        val digest = normalizeSha256Hex(optNonNullString(apkAsset, "digest"))
        val size = apkAsset.optLong("size", 0L).coerceAtLeast(0L)

        return AppUpdateManifest(
            versionCode = versionCode,
            versionName = versionName,
            apkUrl = apkUrl,
            sha256 = digest,
            fileSizeBytes = size,
            releaseNotes = releaseNotes,
            publishedAt = publishedAt,
            mandatory = false,
            sourceLabel = "GitHub Releases ($repoLabel)"
        )
    }

    fun selectBestApkUrlFromHtml(html: String, baseUrl: String, allowLoopbackHttp: Boolean = false): String? {
        val hrefRegex = Regex("""href\s*=\s*["']([^"']*?\.apk(?:\?[^"']*)?)["']""", RegexOption.IGNORE_CASE)
        var bestUrl: String? = null
        var bestScore = Int.MIN_VALUE
        for (match in hrefRegex.findAll(html)) {
            val rawHref = match.groupValues[1].trim()
            val candidate = runCatching {
                resolveAndValidateUrl(
                    rawUrl = rawHref,
                    baseUrl = baseUrl,
                    sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                    allowLoopbackHttp = allowLoopbackHttp
                )
            }.getOrNull() ?: continue
            val lower = candidate.lowercase()
            var score = 0
            if (lower.contains("release")) score += 20
            if (lower.contains("teco")) score += 10
            if (lower.contains("debug")) score -= 10
            if (lower.contains("unsigned")) score -= 20
            if (score > bestScore) {
                bestScore = score
                bestUrl = candidate
            }
        }
        return bestUrl
    }
}

class AppUpdateHttpClient(
    private val allowLoopbackHttp: Boolean = false,
    private val connectTimeoutMs: Int = 10_000,
    private val readTimeoutMs: Int = 20_000
) {

    fun checkForUpdate(
        config: AppUpdateConfig,
        currentVersionName: String,
        currentVersionCode: Int,
        manual: Boolean
    ): AppUpdateCheckResult {
        return try {
            val manifest = if (config.sourceMode == AppUpdateConfig.SOURCE_CUSTOM_MANIFEST) {
                val manifestUrl = ServerEndpointConfig.normalizeAndValidateUrl(
                    config.customManifestUrl,
                    allowLoopbackHttp
                )
                val body = fetchTextWithHttpsRedirects(manifestUrl, AppUpdateConfig.SOURCE_CUSTOM_MANIFEST, currentVersionName)
                AppUpdateParser.parseManifestJson(
                    rawJson = body,
                    manifestBaseUrl = manifestUrl,
                    sourceMode = AppUpdateConfig.SOURCE_CUSTOM_MANIFEST,
                    allowLoopbackHttp = allowLoopbackHttp,
                    sourceLabel = URI(manifestUrl).host ?: "커스텀 매니페스트"
                )
            } else {
                val repo = AppUpdateConfig.sanitizeGithubRepo(config.githubRepo)
                val apiBase = ServerEndpointConfig.normalizeAndValidateUrl(config.githubApiBaseUrl, allowLoopbackHttp)
                val webBase = ServerEndpointConfig.normalizeAndValidateUrl(config.githubWebBaseUrl, allowLoopbackHttp)
                val releaseUrl = "${apiBase.trimEnd('/')}/repos/$repo/releases/latest"
                try {
                    val releaseJson = fetchTextWithHttpsRedirects(releaseUrl, AppUpdateConfig.SOURCE_GITHUB_RELEASES, currentVersionName)
                    val relObj = JSONObject(AppUpdateParser.stripJsonLeadingBom(releaseJson))
                    val assets = relObj.optJSONArray("assets") ?: JSONArray()
                    val sidecarUrl = AppUpdateParser.findManifestAssetUrl(assets, releaseUrl, allowLoopbackHttp)
                    val sidecarJson = if (!sidecarUrl.isNullOrBlank()) {
                        runCatching {
                            fetchTextWithHttpsRedirects(sidecarUrl, AppUpdateConfig.SOURCE_GITHUB_RELEASES, currentVersionName)
                        }.getOrNull()
                    } else {
                        null
                    }
                    AppUpdateParser.parseGithubReleaseJson(
                        releaseJson = releaseJson,
                        releaseApiUrl = releaseUrl,
                        optionalSidecarManifestJson = sidecarJson,
                        repoLabel = repo,
                        allowLoopbackHttp = allowLoopbackHttp
                    )
                } catch (primaryErr: Exception) {
                    val allowWebFallback = config.githubApiBaseUrl == AppUpdateConfig.DEFAULT_GITHUB_API_BASE ||
                        config.githubWebBaseUrl != AppUpdateConfig.DEFAULT_GITHUB_WEB_BASE
                    val webFallback = if (allowWebFallback) {
                        runCatching {
                            checkGithubWebDirectFallback(repo, webBase, currentVersionName)
                        }.getOrNull()
                    } else {
                        null
                    }
                    webFallback ?: throw primaryErr
                }
            }

            val hasUpdate = AppUpdateParser.isRemoteNewer(
                remoteCode = manifest.versionCode,
                remoteName = manifest.versionName,
                currentCode = currentVersionCode,
                currentName = currentVersionName
            )
            val isSkipped = hasUpdate && !manual && config.ignoredVersionCode > 0 &&
                manifest.versionCode > 0 && manifest.versionCode == config.ignoredVersionCode &&
                !manifest.mandatory

            AppUpdateCheckResult(
                success = true,
                hasUpdate = hasUpdate,
                manual = manual,
                isSkippedVersion = isSkipped,
                currentVersionName = currentVersionName,
                currentVersionCode = currentVersionCode,
                manifest = manifest,
                errorMessage = "",
                checkedAtEpochMs = System.currentTimeMillis()
            )
        } catch (e: org.json.JSONException) {
            AppUpdateCheckResult(
                success = false,
                hasUpdate = false,
                manual = manual,
                currentVersionName = currentVersionName,
                currentVersionCode = currentVersionCode,
                errorMessage = "업데이트 JSON 파싱 실패 (손상된 응답 데이터)",
                checkedAtEpochMs = System.currentTimeMillis()
            )
        } catch (e: Exception) {
            AppUpdateCheckResult(
                success = false,
                hasUpdate = false,
                manual = manual,
                currentVersionName = currentVersionName,
                currentVersionCode = currentVersionCode,
                errorMessage = if (e is IllegalStateException || e is IllegalArgumentException || e is SecurityException) {
                    e.message ?: "업데이트 확인 중 오류가 발생했습니다."
                } else {
                    DbgtaHttpClient.classifyNetworkException(e, afterBodySent = false)
                },
                checkedAtEpochMs = System.currentTimeMillis()
            )
        }
    }

    fun downloadAndVerifyApk(
        manifest: AppUpdateManifest,
        updatesDir: File,
        sourceMode: String,
        cancelFlag: AtomicBoolean = AtomicBoolean(false),
        userAgentVersion: String = "1.1",
        onProgress: (percent: Int, downloadedBytes: Long, totalBytes: Long) -> Unit = { _, _, _ -> }
    ): File {
        if (!updatesDir.exists() && !updatesDir.mkdirs()) {
            throw IllegalStateException("업데이트 임시 디렉터리를 생성할 수 없습니다.")
        }
        cleanupUpdateDirectory(updatesDir)

        val validUrl = AppUpdateParser.resolveAndValidateUrl(
            rawUrl = manifest.apkUrl,
            baseUrl = manifest.apkUrl,
            sourceMode = sourceMode,
            allowLoopbackHttp = allowLoopbackHttp
        )
        val stem = "teco_v${manifest.versionName.ifBlank { manifest.versionCode.toString() }}"
        val finalFile = FileSafety.resolveWithinDirectory(updatesDir, "$stem.apk", ".apk", "teco_update")
        val partFile = FileSafety.resolveWithinDirectory(updatesDir, "${stem}.part", ".part", "teco_update_part")

        var currentUrl = validUrl
        var redirects = 0
        var conn: HttpURLConnection? = null
        try {
            while (true) {
                conn = openValidatedConnection(currentUrl, sourceMode, userAgentVersion, readTimeoutMs = 60_000)
                val code = conn.responseCode
                if (code in listOf(301, 302, 303, 307, 308)) {
                    val location = conn.getHeaderField("Location").orEmpty()
                    conn.disconnect()
                    if (location.isBlank() || ++redirects > MAX_REDIRECTS) {
                        throw IllegalStateException("리다이렉트 제한을 초과했습니다.")
                    }
                    currentUrl = AppUpdateParser.resolveAndValidateUrl(
                        rawUrl = location,
                        baseUrl = currentUrl,
                        sourceMode = sourceMode,
                        allowLoopbackHttp = allowLoopbackHttp
                    )
                    continue
                }
                if (code !in 200..299) {
                    throw IllegalStateException("APK 다운로드 실패 (HTTP $code)")
                }
                break
            }

            val total = conn!!.contentLengthLong.let { if (it > 0L) it else manifest.fileSizeBytes }
            if (total > MAX_APK_BYTES) {
                throw SecurityException("APK 파일 크기가 허용 한도(100MB)를 초과합니다.")
            }

            val digest = MessageDigest.getInstance("SHA-256")
            var downloaded = 0L
            var lastEmitMs = 0L
            var lastPercent = -1

            conn.inputStream.use { input ->
                FileOutputStream(partFile).use { output ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        if (cancelFlag.get()) {
                            throw IllegalStateException("다운로드가 취소되었습니다.")
                        }
                        val read = input.read(buf)
                        if (read < 0) break
                        if (read == 0) continue
                        downloaded += read
                        if (downloaded > MAX_APK_BYTES) {
                            throw SecurityException("APK 파일 크기가 허용 한도(100MB)를 초과합니다.")
                        }
                        digest.update(buf, 0, read)
                        output.write(buf, 0, read)

                        val nowMs = System.currentTimeMillis()
                        val pct = if (total > 0L) ((downloaded * 100L) / total).toInt().coerceIn(0, 99) else 0
                        if (pct >= lastPercent + 4 || (nowMs - lastEmitMs) >= 180L) {
                            lastEmitMs = nowMs
                            lastPercent = pct
                            onProgress(pct, downloaded, total)
                        }
                    }
                    output.flush()
                }
            }

            if (downloaded <= 0L) {
                throw IllegalStateException("다운로드된 APK가 비어 있습니다.")
            }
            onProgress(100, downloaded, total.coerceAtLeast(downloaded))

            val actualHex = digest.digest().joinToString("") { "%02x".format(it) }
            val expectedHex = AppUpdateParser.normalizeSha256Hex(manifest.sha256)
            if (expectedHex.isNotEmpty() && !actualHex.equals(expectedHex, ignoreCase = true)) {
                throw SecurityException("APK 무결성 검증(SHA-256)에 실패했습니다.")
            }

            if (finalFile.exists()) finalFile.delete()
            if (!partFile.renameTo(finalFile)) {
                partFile.copyTo(finalFile, overwrite = true)
                partFile.delete()
            }
            return finalFile
        } catch (t: Throwable) {
            runCatching { partFile.delete() }
            runCatching { finalFile.delete() }
            throw t
        } finally {
            conn?.disconnect()
        }
    }

    private fun fetchTextWithHttpsRedirects(
        startUrl: String,
        sourceMode: String,
        userAgentVersion: String
    ): String {
        var currentUrl = AppUpdateParser.resolveAndValidateUrl(
            rawUrl = startUrl,
            baseUrl = startUrl,
            sourceMode = sourceMode,
            allowLoopbackHttp = allowLoopbackHttp
        )
        var redirects = 0
        while (true) {
            val conn = openValidatedConnection(currentUrl, sourceMode, userAgentVersion, readTimeoutMs = readTimeoutMs)
            try {
                conn.setRequestProperty("Accept", "application/vnd.github+json, application/json")
                val code = conn.responseCode
                if (code in listOf(301, 302, 303, 307, 308)) {
                    val location = conn.getHeaderField("Location").orEmpty()
                    if (location.isBlank() || ++redirects > MAX_REDIRECTS) {
                        throw IllegalStateException("업데이트 서버 리다이렉트가 너무 많습니다.")
                    }
                    currentUrl = AppUpdateParser.resolveAndValidateUrl(
                        rawUrl = location,
                        baseUrl = currentUrl,
                        sourceMode = sourceMode,
                        allowLoopbackHttp = allowLoopbackHttp
                    )
                    continue
                }
                if (code !in 200..299) {
                    val hint = if (code == 404) " (릴리스 또는 매니페스트 없음)" else if (code == 403 || code == 429) " (요청 제한 또는 권한 거부)" else ""
                    throw IllegalStateException("업데이트 확인 응답 오류: ${DbgtaHttpClient.classifyHttpStatusMessage(code)}$hint")
                }
                val out = ByteArrayOutputStream()
                conn.inputStream.use { input ->
                    val buf = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val read = input.read(buf)
                        if (read < 0) break
                        total += read
                        if (total > MAX_MANIFEST_BYTES) {
                            throw SecurityException("매니페스트 크기가 허용 한도를 초과했습니다.")
                        }
                        out.write(buf, 0, read)
                    }
                }
                return out.toString(StandardCharsets.UTF_8.name())
            } finally {
                conn.disconnect()
            }
        }
    }

    private fun checkGithubWebDirectFallback(
        repo: String,
        webBaseUrl: String,
        currentVersionName: String
    ): AppUpdateManifest? {
        val cleanBase = webBaseUrl.trimEnd('/')
        for (manifestFile in listOf("version.json", "update.json", "manifest.json")) {
            val directManifestUrl = "$cleanBase/$repo/releases/latest/download/$manifestFile"
            val manifestBody = runCatching {
                fetchTextWithHttpsRedirects(
                    startUrl = directManifestUrl,
                    sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                    userAgentVersion = currentVersionName
                )
            }.getOrNull() ?: continue
            val parsed = runCatching {
                AppUpdateParser.parseManifestJson(
                    rawJson = manifestBody,
                    manifestBaseUrl = directManifestUrl,
                    sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                    allowLoopbackHttp = allowLoopbackHttp,
                    sourceLabel = "GitHub Releases ($repo)"
                )
            }.getOrNull()
            if (parsed != null) return parsed
        }

        // Last-resort HTML fallback via /releases/latest redirect tag + /releases/expanded_assets/<tag>
        val latestPageUrl = "$cleanBase/$repo/releases/latest"
        val conn = openValidatedConnection(latestPageUrl, AppUpdateConfig.SOURCE_GITHUB_RELEASES, currentVersionName, readTimeoutMs = readTimeoutMs)
        val tagName = try {
            val code = conn.responseCode
            val loc = if (code in listOf(301, 302, 303, 307, 308)) conn.getHeaderField("Location").orEmpty() else ""
            val tagMatch = Regex("""/releases/tag/([^/?#]+)""").find(loc)
            tagMatch?.groupValues?.getOrNull(1).orEmpty()
        } finally {
            conn.disconnect()
        }
        if (tagName.isBlank()) return null

        val expandedUrl = "$cleanBase/$repo/releases/expanded_assets/$tagName"
        val html = runCatching {
            fetchTextWithHttpsRedirects(expandedUrl, AppUpdateConfig.SOURCE_GITHUB_RELEASES, currentVersionName)
        }.getOrNull().orEmpty()
        val apkUrl = AppUpdateParser.selectBestApkUrlFromHtml(html, cleanBase, allowLoopbackHttp) ?: return null
        val versionName = AppUpdateParser.normalizeVersionName(tagName)
        val versionCode = AppUpdateParser.extractVersionCodeFromTag(tagName)
        return AppUpdateManifest(
            versionCode = versionCode,
            versionName = versionName,
            apkUrl = apkUrl,
            sha256 = "",
            fileSizeBytes = 0L,
            releaseNotes = "",
            publishedAt = "",
            mandatory = false,
            sourceLabel = "GitHub Releases ($repo)"
        )
    }

    private fun openValidatedConnection(
        validatedUrl: String,
        sourceMode: String,
        userAgentVersion: String,
        readTimeoutMs: Int
    ): HttpURLConnection {
        // Re-verify right before opening socket
        AppUpdateParser.resolveAndValidateUrl(validatedUrl, validatedUrl, sourceMode, allowLoopbackHttp)
        val conn = (URL(validatedUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            instanceFollowRedirects = false
            connectTimeout = connectTimeoutMs
            this.readTimeout = readTimeoutMs
            setRequestProperty("User-Agent", "TECO-Android/$userAgentVersion")
        }
        return conn
    }

    companion object {
        const val MAX_REDIRECTS = 6
        const val MAX_MANIFEST_BYTES = 2 * 1024 * 1024
        const val MAX_APK_BYTES = 100L * 1024L * 1024L

        fun cleanupUpdateDirectory(updatesDir: File) {
            updatesDir.listFiles()?.forEach { file ->
                if (file.isFile && (file.name.endsWith(".apk") || file.name.endsWith(".part"))) {
                    runCatching { file.delete() }
                }
            }
        }
    }
}

class PrefsUpdateConfigRepository(private val prefs: SharedPreferences) {

    fun load(): AppUpdateConfig {
        val rawMode = prefs.getString(KEY_SOURCE_MODE, AppUpdateConfig.SOURCE_GITHUB_RELEASES) ?: AppUpdateConfig.SOURCE_GITHUB_RELEASES
        val mode = if (rawMode == AppUpdateConfig.SOURCE_CUSTOM_MANIFEST) {
            AppUpdateConfig.SOURCE_CUSTOM_MANIFEST
        } else {
            AppUpdateConfig.SOURCE_GITHUB_RELEASES
        }
        val repo = runCatching {
            AppUpdateConfig.sanitizeGithubRepo(prefs.getString(KEY_GITHUB_REPO, AppUpdateConfig.DEFAULT_GITHUB_REPO))
        }.getOrDefault(AppUpdateConfig.DEFAULT_GITHUB_REPO)
        val customUrl = runCatching {
            val raw = prefs.getString(KEY_CUSTOM_MANIFEST_URL, "") ?: ""
            if (raw.isBlank()) "" else ServerEndpointConfig.normalizeAndValidateUrl(raw, false)
        }.getOrDefault("")
        return AppUpdateConfig(
            sourceMode = mode,
            githubRepo = repo,
            customManifestUrl = customUrl,
            autoCheckEnabled = prefs.getBoolean(KEY_AUTO_CHECK, true),
            lastCheckEpochMs = prefs.getLong(KEY_LAST_CHECK_MS, 0L),
            ignoredVersionCode = prefs.getInt(KEY_IGNORED_VERSION_CODE, 0)
        )
    }

    fun save(config: AppUpdateConfig) {
        prefs.edit()
            .putString(KEY_SOURCE_MODE, config.sourceMode)
            .putString(KEY_GITHUB_REPO, config.githubRepo)
            .putString(KEY_CUSTOM_MANIFEST_URL, config.customManifestUrl)
            .putBoolean(KEY_AUTO_CHECK, config.autoCheckEnabled)
            .putLong(KEY_LAST_CHECK_MS, config.lastCheckEpochMs)
            .putInt(KEY_IGNORED_VERSION_CODE, config.ignoredVersionCode)
            .commit()
    }

    fun markChecked(epochMs: Long = System.currentTimeMillis()) {
        prefs.edit().putLong(KEY_LAST_CHECK_MS, epochMs).apply()
    }

    fun setIgnoredVersionCode(versionCode: Int) {
        prefs.edit().putInt(KEY_IGNORED_VERSION_CODE, versionCode).commit()
    }

    fun savePendingApk(apkPath: String, expectedSha256: String, awaitUnknownSourcesPermission: Boolean = false) {
        prefs.edit()
            .putString(KEY_PENDING_APK_PATH, apkPath)
            .putString(KEY_PENDING_APK_SHA256, expectedSha256)
            .putBoolean(KEY_AWAIT_INSTALL_PERM, awaitUnknownSourcesPermission)
            .commit()
    }

    fun getPendingApk(): Triple<String, String, Boolean> {
        val path = prefs.getString(KEY_PENDING_APK_PATH, "").orEmpty()
        val sha = prefs.getString(KEY_PENDING_APK_SHA256, "").orEmpty()
        val awaiting = prefs.getBoolean(KEY_AWAIT_INSTALL_PERM, false)
        return Triple(path, sha, awaiting)
    }

    fun clearPendingApk() {
        prefs.edit()
            .remove(KEY_PENDING_APK_PATH)
            .remove(KEY_PENDING_APK_SHA256)
            .remove(KEY_AWAIT_INSTALL_PERM)
            .commit()
    }

    companion object {
        private const val KEY_SOURCE_MODE = "update_source_mode"
        private const val KEY_GITHUB_REPO = "update_github_repo"
        private const val KEY_CUSTOM_MANIFEST_URL = "update_custom_manifest_url"
        private const val KEY_AUTO_CHECK = "update_auto_check_enabled"
        private const val KEY_LAST_CHECK_MS = "update_last_check_epoch_ms"
        private const val KEY_IGNORED_VERSION_CODE = "update_ignored_version_code"
        private const val KEY_PENDING_APK_PATH = "update_pending_apk_path"
        private const val KEY_PENDING_APK_SHA256 = "update_pending_apk_sha256"
        private const val KEY_AWAIT_INSTALL_PERM = "update_await_install_perm"
    }
}

object AndroidApkVerifier {

    data class VerificationResult(
        val valid: Boolean,
        val archiveVersionName: String = "",
        val archiveVersionCode: Int = 0,
        val signatureVerified: Boolean = false,
        val errorMessage: String = ""
    )

    fun verifyDownloadedApk(
        context: Context,
        apkFile: File,
        currentVersionCode: Int
    ): VerificationResult {
        if (!apkFile.exists() || apkFile.length() <= 0L) {
            return VerificationResult(valid = false, errorMessage = "APK 파일이 존재하지 않습니다.")
        }
        val pm = context.packageManager
        val archiveInfo = getArchivePackageInfo(pm, apkFile.absolutePath)
            ?: return VerificationResult(valid = false, errorMessage = "유효한 Android APK 패키지가 아닙니다.")

        if (archiveInfo.packageName != context.packageName) {
            return VerificationResult(
                valid = false,
                errorMessage = "패키지 ID가 일치하지 않습니다 (${archiveInfo.packageName})."
            )
        }

        val archiveVersionCode = PackageInfoCompat.getLongVersionCode(archiveInfo).toInt()
        if (archiveVersionCode <= currentVersionCode) {
            return VerificationResult(
                valid = false,
                archiveVersionName = archiveInfo.versionName.orEmpty(),
                archiveVersionCode = archiveVersionCode,
                errorMessage = "다운로드된 APK 버전($archiveVersionCode)이 현재 버전($currentVersionCode)보다 높지 않습니다."
            )
        }

        val installedCerts = getInstalledSigningDigests(pm, context.packageName)
        val archiveCerts = extractSigningDigests(archiveInfo)
        if (installedCerts.isNotEmpty()) {
            if (archiveCerts.isEmpty() || archiveCerts.intersect(installedCerts).isEmpty()) {
                return VerificationResult(
                    valid = false,
                    archiveVersionName = archiveInfo.versionName.orEmpty(),
                    archiveVersionCode = archiveVersionCode,
                    signatureVerified = false,
                    errorMessage = "APK 서명 키가 현재 설치된 앱과 일치하지 않습니다. 동일한 서명 키로 빌드된 APK를 사용하세요."
                )
            }
        }

        return VerificationResult(
            valid = true,
            archiveVersionName = archiveInfo.versionName.orEmpty(),
            archiveVersionCode = archiveVersionCode,
            signatureVerified = installedCerts.isNotEmpty() && archiveCerts.intersect(installedCerts).isNotEmpty()
        )
    }

    fun canRequestPackageInstalls(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun computeFileSha256Hex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(16 * 1024)
            while (true) {
                val r = input.read(buf)
                if (r < 0) break
                if (r > 0) digest.update(buf, 0, r)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    @RequiresApi(Build.VERSION_CODES.O)
    fun buildManageUnknownSourcesIntent(context: Context): Intent {
        return Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}")
        )
    }

    fun resolveInstallApkIntentFlags(isActivityContext: Boolean): Int {
        val base = Intent.FLAG_GRANT_READ_URI_PERMISSION
        return if (isActivityContext) {
            base or Intent.FLAG_ACTIVITY_CLEAR_TOP
        } else {
            base or Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }
    }

    fun buildInstallApkIntent(context: Context, verifiedApk: File): Intent {
        val contentUri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            verifiedApk
        )
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(resolveInstallApkIntentFlags(context is android.app.Activity))
        }
    }

    @Suppress("DEPRECATION")
    private fun getArchivePackageInfo(pm: PackageManager, apkPath: String): PackageInfo? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageArchiveInfo(
                apkPath,
                PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
            )
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNING_CERTIFICATES)
        } else {
            pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNATURES)
        }
    }

    @Suppress("DEPRECATION")
    private fun getInstalledSigningDigests(pm: PackageManager, packageName: String): Set<String> {
        val pkgInfo = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(
                    packageName,
                    PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
                )
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pm.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            } else {
                pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES)
            }
        }.getOrNull() ?: return emptySet()
        return extractSigningDigests(pkgInfo)
    }

    @Suppress("DEPRECATION")
    private fun extractSigningDigests(pkgInfo: PackageInfo): Set<String> {
        val sigs: Array<Signature>? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = pkgInfo.signingInfo
            when {
                signingInfo == null -> null
                signingInfo.hasMultipleSigners() -> signingInfo.apkContentsSigners
                else -> signingInfo.signingCertificateHistory
            }
        } else {
            pkgInfo.signatures
        }
        if (sigs.isNullOrEmpty()) return emptySet()
        return sigs.mapNotNull { sig ->
            runCatching {
                val digest = MessageDigest.getInstance("SHA-256").digest(sig.toByteArray())
                digest.joinToString("") { "%02x".format(it) }
            }.getOrNull()
        }.toSet()
    }
}
