package com.aurora.reservation

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.security.MessageDigest

class AppUpdateManagerTest {

    @Test
    fun `version comparison handles semver numbers and build codes accurately`() {
        assertTrue(AppUpdateParser.isRemoteNewer(3, "1.1", 2, "1.1"))
        assertFalse(AppUpdateParser.isRemoteNewer(2, "1.9", 3, "1.1"))
        assertTrue(AppUpdateParser.isRemoteNewer(0, "v1.10", 0, "1.2"))
        assertFalse(AppUpdateParser.isRemoteNewer(0, "1.1.0", 0, "1.1"))
        assertEquals(7, AppUpdateParser.extractVersionCodeFromTag("v1.3.0+7"))
    }

    @Test
    fun `config sanitizer enforces valid repo format and HTTPS custom manifest URLs`() {
        val gh = AppUpdateConfig.normalizeConfig(
            """{"sourceMode":"GITHUB_RELEASES","githubRepo":"https://github.com/Jump2540/teco.git","autoCheckEnabled":true}"""
        )
        assertEquals("Jump2540/teco", gh.githubRepo)
        assertEquals(AppUpdateConfig.SOURCE_GITHUB_RELEASES, gh.sourceMode)

        val custom = AppUpdateConfig.normalizeConfig(
            """{"sourceMode":"CUSTOM_MANIFEST","customManifestUrl":"https://updates.example.com/teco/version.json","autoCheckEnabled":false}"""
        )
        assertEquals("https://updates.example.com/teco/version.json", custom.customManifestUrl)
        assertFalse(custom.autoCheckEnabled)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `config sanitizer rejects non-HTTPS custom manifest URL`() {
        AppUpdateConfig.normalizeConfig(
            """{"sourceMode":"CUSTOM_MANIFEST","customManifestUrl":"http://insecure.example.com/version.json"}"""
        )
    }

    @Test(expected = IllegalArgumentException::class)
    fun `parser rejects untrusted third-party host in GitHub Releases mode`() {
        AppUpdateParser.parseGithubReleaseJson(
            releaseJson = """{
                "tag_name":"v1.2",
                "assets":[{"name":"teco-release.apk","browser_download_url":"https://evil.example.com/malware.apk"}]
            }""",
            releaseApiUrl = "https://api.github.com/repos/Jump2540/teco/releases/latest",
            allowLoopbackHttp = false
        )
    }

    @Test
    fun `checks GitHub Releases API with sidecar version json and verifies downloaded APK sha256`() {
        val fakeApkBytes = "PK\u0003\u0004FAKE_SIGNED_TECO_APK_PAYLOAD".toByteArray()
        val expectedSha = MessageDigest.getInstance("SHA-256")
            .digest(fakeApkBytes)
            .joinToString("") { "%02x".format(it) }

        LocalTestHttpServer().use { server ->
            server.route("/repos/Jump2540/teco/releases/latest") {
                val json = """{
                    "tag_name": "v1.2",
                    "body": "- 자동 업데이트 지원",
                    "published_at": "2026-12-03T14:00:00Z",
                    "assets": [
                        {"name": "version.json", "browser_download_url": "http://127.0.0.1:${server.port}/dl/version.json"},
                        {"name": "teco-v1.2-release.apk", "browser_download_url": "http://127.0.0.1:${server.port}/dl/teco.apk", "size": ${fakeApkBytes.size}}
                    ]
                }"""
                LocalTestHttpServer.TestResponse(200, body = json.toByteArray())
            }
            server.route("/dl/version.json") {
                val manifest = """{
                    "versionCode": 105,
                    "versionName": "1.2",
                    "apkUrl": "http://127.0.0.1:${server.port}/dl/teco.apk",
                    "sha256": "$expectedSha",
                    "fileSizeBytes": ${fakeApkBytes.size},
                    "releaseNotes": "중앙 릴리스 v1.2 변경 내역"
                }"""
                LocalTestHttpServer.TestResponse(200, body = manifest.toByteArray())
            }
            server.route("/dl/teco.apk") {
                LocalTestHttpServer.TestResponse(200, body = fakeApkBytes)
            }
            server.start()

            val client = AppUpdateHttpClient(allowLoopbackHttp = true)
            val cfg = AppUpdateConfig(
                sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                githubRepo = "Jump2540/teco",
                ignoredVersionCode = 105,
                githubApiBaseUrl = "http://127.0.0.1:${server.port}"
            )

            // Auto check respects skipped version
            val autoRes = client.checkForUpdate(cfg, "1.1", 2, manual = false)
            assertTrue(autoRes.success)
            assertTrue(autoRes.hasUpdate)
            assertTrue(autoRes.isSkippedVersion)
            assertNotNull(autoRes.manifest)
            assertEquals(105, autoRes.manifest?.versionCode)

            // Manual check bypasses skip suppression and downloads verified APK
            val manualRes = client.checkForUpdate(cfg, "1.1", 2, manual = true)
            assertTrue(manualRes.hasUpdate)
            assertFalse(manualRes.isSkippedVersion)

            val tempDir = Files.createTempDirectory("teco_upd_ok").toFile()
            try {
                val downloaded = client.downloadAndVerifyApk(
                    manifest = manualRes.manifest!!,
                    updatesDir = tempDir,
                    sourceMode = cfg.sourceMode
                )
                assertTrue(downloaded.exists())
                assertEquals(fakeApkBytes.size.toLong(), downloaded.length())
            } finally {
                tempDir.deleteRecursively()
            }
        }
    }

    @Test
    fun `rejects and deletes APK when SHA-256 digest does not match`() {
        val payload = "CORRUPTED_APK_BYTES".toByteArray()
        LocalTestHttpServer().use { server ->
            server.route("/version.json") {
                val manifest = """{
                    "versionCode": 99,
                    "versionName": "1.9",
                    "apkUrl": "./bad.apk",
                    "sha256": "${"a".repeat(64)}",
                    "fileSizeBytes": ${payload.size}
                }"""
                LocalTestHttpServer.TestResponse(200, body = manifest.toByteArray())
            }
            server.route("/bad.apk") {
                LocalTestHttpServer.TestResponse(200, body = payload)
            }
            server.start()

            val client = AppUpdateHttpClient(allowLoopbackHttp = true)
            val cfg = AppUpdateConfig(
                sourceMode = AppUpdateConfig.SOURCE_CUSTOM_MANIFEST,
                customManifestUrl = "http://127.0.0.1:${server.port}/version.json"
            )
            val check = client.checkForUpdate(cfg, "1.1", 2, manual = true)
            assertTrue(check.success)
            assertTrue(check.hasUpdate)

            val tempDir = Files.createTempDirectory("teco_upd_bad").toFile()
            try {
                var thrown = false
                try {
                    client.downloadAndVerifyApk(check.manifest!!, tempDir, cfg.sourceMode)
                } catch (_: SecurityException) {
                    thrown = true
                }
                assertTrue(thrown)
                val leftovers = tempDir.listFiles()?.filter { it.isFile } ?: emptyList()
                assertEquals(0, leftovers.size)
            } finally {
                tempDir.deleteRecursively()
            }
        }
    }

    @Test
    fun `selectBestApkAsset strongly prefers signed release APK over release-unsigned APK`() {
        val assets = org.json.JSONArray("""
            [
                {"name": "teco-v1.3-release-unsigned.apk", "browser_download_url": "https://github.com/Jump2540/teco/releases/download/v1.3/teco-v1.3-release-unsigned.apk"},
                {"name": "teco-v1.3-release.apk", "browser_download_url": "https://github.com/Jump2540/teco/releases/download/v1.3/teco-v1.3-release.apk"},
                {"name": "teco-v1.3-debug.apk", "browser_download_url": "https://github.com/Jump2540/teco/releases/download/v1.3/teco-v1.3-debug.apk"}
            ]
        """.trimIndent())
        val chosen = AppUpdateParser.selectBestApkAsset(assets)
        assertNotNull(chosen)
        assertEquals("teco-v1.3-release.apk", chosen?.optString("name"))
    }

    @Test
    fun `parses UTF-8 BOM prefixed version json, GitHub release payload, and null JSON fields cleanly`() {
        val bom = "\uFEFF"
        val cfg = AppUpdateConfig.normalizeConfig(
            """$bom{"sourceMode":"GITHUB_RELEASES","githubRepo":"Jump2540/teco","customManifestUrl":null}"""
        )
        assertEquals("Jump2540/teco", cfg.githubRepo)
        assertEquals("", cfg.customManifestUrl)

        val fakeApk = "PK\u0003\u0004BOM_APK".toByteArray()
        val sha = MessageDigest.getInstance("SHA-256").digest(fakeApk).joinToString("") { "%02x".format(it) }
        val parsed = AppUpdateParser.parseGithubReleaseJson(
            releaseJson = """$bom{
                "tag_name": "v1.18",
                "assets": [
                    {"name": "teco-v1.18-release.apk", "browser_download_url": "https://github.com/Jump2540/teco/releases/download/v1.18/teco-v1.18-release.apk", "digest": null, "size": 2135000}
                ]
            }""",
            releaseApiUrl = "https://api.github.com/repos/Jump2540/teco/releases/latest",
            optionalSidecarManifestJson = """$bom{"versionCode": 19, "versionName": "1.18", "apkUrl": "https://github.com/Jump2540/teco/releases/download/v1.18/teco-v1.18-release.apk", "sha256": "$sha"}""",
            allowLoopbackHttp = false
        )
        assertEquals(19, parsed.versionCode)
        assertEquals("1.18", parsed.versionName)
        assertEquals(sha, parsed.sha256)

        // Broken sidecar must fall back to valid .apk asset in release payload (including null digest)
        val fallbackParsed = AppUpdateParser.parseGithubReleaseJson(
            releaseJson = """{"tag_name": "v1.18", "assets": [{"name": "teco-v1.18-release.apk", "browser_download_url": "https://github.com/Jump2540/teco/releases/download/v1.18/teco-v1.18-release.apk", "digest": null, "size": 2135000}]}""",
            releaseApiUrl = "https://api.github.com/repos/Jump2540/teco/releases/latest",
            optionalSidecarManifestJson = "<html>Not JSON</html>",
            allowLoopbackHttp = false
        )
        assertEquals("1.18", fallbackParsed.versionName)
        assertEquals("", fallbackParsed.sha256)
    }

    @Test
    fun `falls back to direct GitHub web release version json when GitHub API returns 403 rate limit`() {
        val fakeApkBytes = "PK\u0003\u0004DIRECT_WEB_FALLBACK_APK".toByteArray()
        val expectedSha = MessageDigest.getInstance("SHA-256")
            .digest(fakeApkBytes)
            .joinToString("") { "%02x".format(it) }

        LocalTestHttpServer().use { server ->
            server.route("/repos/Jump2540/teco/releases/latest") {
                LocalTestHttpServer.TestResponse(403, body = """{"message":"API rate limit exceeded"}""".toByteArray())
            }
            server.route("/Jump2540/teco/releases/latest/download/version.json") {
                val bomManifest = "\uFEFF" + """{
                    "versionCode": 19,
                    "versionName": "1.18",
                    "apkUrl": "http://127.0.0.1:${server.port}/Jump2540/teco/releases/download/v1.18/teco-v1.18-release.apk",
                    "sha256": "$expectedSha",
                    "fileSizeBytes": ${fakeApkBytes.size},
                    "releaseNotes": "웹 직접 폴백 성공"
                }"""
                LocalTestHttpServer.TestResponse(200, body = bomManifest.toByteArray())
            }
            server.start()

            val client = AppUpdateHttpClient(allowLoopbackHttp = true)
            val cfg = AppUpdateConfig(
                sourceMode = AppUpdateConfig.SOURCE_GITHUB_RELEASES,
                githubRepo = "Jump2540/teco",
                githubApiBaseUrl = "http://127.0.0.1:${server.port}",
                githubWebBaseUrl = "http://127.0.0.1:${server.port}"
            )
            val res = client.checkForUpdate(cfg, "1.17", 18, manual = true)
            assertTrue(res.success)
            assertTrue(res.hasUpdate)
            assertEquals(19, res.manifest?.versionCode)
            assertEquals("1.18", res.manifest?.versionName)
            assertEquals(expectedSha, res.manifest?.sha256)
        }
    }

    @Test
    fun `resolveInstallApkIntentFlags omits NEW_TASK for Activity contexts to prevent stale InstallFailed task hijack`() {
        val actFlags = AndroidApkVerifier.resolveInstallApkIntentFlags(isActivityContext = true)
        assertTrue((actFlags and Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0)
        assertTrue((actFlags and Intent.FLAG_ACTIVITY_CLEAR_TOP) != 0)
        assertEquals(0, actFlags and Intent.FLAG_ACTIVITY_NEW_TASK)

        val bgFlags = AndroidApkVerifier.resolveInstallApkIntentFlags(isActivityContext = false)
        assertTrue((bgFlags and Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0)
        assertTrue((bgFlags and Intent.FLAG_ACTIVITY_NEW_TASK) != 0)
        assertTrue((bgFlags and Intent.FLAG_ACTIVITY_CLEAR_TASK) != 0)
    }
}
