package com.aurora.reservation

import org.junit.Assert.assertEquals
import org.junit.Test
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets

class HttpCharsetDecoderTest {

    @Test
    fun `decodes Content-Type charset accurately`() {
        val sample = "비밀번호가 일치하지 않습니다."
        val eucBytes = sample.toByteArray(Charset.forName("EUC-KR"))
        val decoded = HttpCharsetDecoder.decode(eucBytes, "text/html; charset=euc-kr")
        assertEquals(sample, decoded)
    }

    @Test
    fun `decodes HTML meta charset accurately`() {
        val html = "<html><head><meta charset=\"EUC-KR\"></head><body>로그인 후 이용하세요.</body></html>"
        val bytes = html.toByteArray(Charset.forName("EUC-KR"))
        val decoded = HttpCharsetDecoder.decode(bytes, null)
        assertEquals(html, decoded)
    }

    @Test
    fun `handles unlabelled EUC-KR and unlabelled UTF-8 cleanly`() {
        val ko = "권한이 없습니다. 예약 내역 확인"
        val eucBytes = ko.toByteArray(Charset.forName("EUC-KR"))
        val utfBytes = ko.toByteArray(StandardCharsets.UTF_8)

        assertEquals(ko, HttpCharsetDecoder.decode(eucBytes))
        assertEquals(ko, HttpCharsetDecoder.decode(utfBytes))
    }

    @Test
    fun `strips UTF-8 BOM cleanly`() {
        val text = "예약 완료"
        val bomBytes = byteArrayOf(0xEF.toByte(), 0xBB.toByte(), 0xBF.toByte()) + text.toByteArray(StandardCharsets.UTF_8)
        assertEquals(text, HttpCharsetDecoder.decode(bomBytes))
    }
}
