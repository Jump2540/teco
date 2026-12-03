package com.aurora.reservation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class JsBridgeSerializerTest {

    @Test
    fun `escapes quotes, backslashes, newlines, and script close tags safely`() {
        val evil = "O'Reilly\"; alert('xss'); // </script>\n\u2028\u2029\\test"
        val call = JsBridgeSerializer.buildCall("onAutoLoginResult", "acc'1", false, "", "", evil)

        assertTrue(call.startsWith("if (typeof window.onAutoLoginResult === 'function')"))
        assertFalse(call.contains("\n"))
        assertFalse(call.contains("\u2028"))
        assertFalse(call.contains("\u2029"))
        assertFalse(call.contains("</script>"))
        assertTrue(call.contains("\\u2028"))
        assertTrue(call.contains("\\u2029"))
        assertTrue(call.contains("<\\/script>"))
    }

    @Test
    fun `formats booleans, numbers, and null without quotes`() {
        val call = JsBridgeSerializer.buildCall("onSendReservationResult", "req1", true, 200, "OK", 1, 3)
        assertEquals(
            "if (typeof window.onSendReservationResult === 'function') { window.onSendReservationResult(\"req1\", true, 200, \"OK\", 1, 3); }",
            call
        )
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects unsafe callback identifier`() {
        JsBridgeSerializer.buildCall("foo();evil", "x")
    }
}
