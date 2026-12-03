package com.aurora.reservation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class FileSafetyTest {

    @Rule
    @JvmField
    val tempFolder = TemporaryFolder()

    @Test
    fun `strips traversal segments and illegal characters`() {
        assertEquals("secret.png", FileSafety.sanitizeFileName("../../etc/secret.png", ".png"))
        assertEquals("report_1.json", FileSafety.sanitizeFileName("..\\..\\report<1>", ".json"))
        assertEquals("teco_export.png", FileSafety.sanitizeFileName("...", ".png"))
    }

    @Test
    fun `resolved file always stays inside base directory`() {
        val baseDir = tempFolder.newFolder("reports")
        val target = FileSafety.resolveWithinDirectory(baseDir, "../../../escape/evil.png", ".png")
        assertEquals(baseDir.canonicalFile, target.parentFile?.canonicalFile)
        assertFalse(target.name.contains(".."))
        assertTrue(target.name.endsWith(".png"))
        val outside = File(tempFolder.root, "evil.png").canonicalPath
        assertFalse(target.canonicalPath == outside)
    }
}
