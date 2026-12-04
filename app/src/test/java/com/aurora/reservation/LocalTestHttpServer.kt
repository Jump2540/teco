package com.aurora.reservation

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Lightweight zero-dependency loopback HTTP/1.1 test server built on ServerSocket
 * so Android unit tests work cleanly under the Android bootclasspath without external server jars.
 */
class LocalTestHttpServer : Closeable {

    data class TestRequest(
        val method: String,
        val path: String,
        val headers: Map<String, String>,
        val body: ByteArray
    )

    data class TestResponse(
        val statusCode: Int = 200,
        val headers: Map<String, List<String>> = emptyMap(),
        val body: ByteArray = ByteArray(0),
        val delayMs: Long = 0L,
        val closeWithoutResponse: Boolean = false
    )

    private val serverSocket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    private val handlers = ConcurrentHashMap<String, (TestRequest) -> TestResponse>()
    private val executor = Executors.newCachedThreadPool()
    @Volatile
    private var running = true

    val port: Int get() = serverSocket.localPort

    fun route(path: String, handler: (TestRequest) -> TestResponse) {
        handlers[path] = handler
    }

    fun start() {
        executor.execute {
            while (running && !serverSocket.isClosed) {
                val client = runCatching { serverSocket.accept() }.getOrNull() ?: break
                executor.execute { handleClient(client) }
            }
        }
    }

    private fun handleClient(socket: Socket) {
        socket.use { sock ->
            val input = BufferedInputStream(sock.getInputStream())
            val rawHeaderBuf = ByteArrayOutputStream()
            var prev4 = 0
            while (true) {
                val b = input.read()
                if (b == -1) return
                rawHeaderBuf.write(b)
                prev4 = ((prev4 shl 8) or (b and 0xFF))
                if (prev4 == 0x0D0A0D0A) break
            }

            val headerLines = rawHeaderBuf.toString(StandardCharsets.ISO_8859_1.name())
                .split("\r\n")
                .filter { it.isNotEmpty() }
            if (headerLines.isEmpty()) return

            val parts = headerLines[0].split(" ")
            val method = parts.getOrElse(0) { "GET" }
            val fullTarget = parts.getOrElse(1) { "/" }
            val path = fullTarget.substringBefore("?")

            val reqHeaders = linkedMapOf<String, String>()
            for (line in headerLines.drop(1)) {
                val colon = line.indexOf(':')
                if (colon > 0) {
                    reqHeaders[line.substring(0, colon).trim().lowercase()] =
                        line.substring(colon + 1).trim()
                }
            }

            val contentLength = reqHeaders["content-length"]?.toIntOrNull() ?: 0
            val bodyBytes = if (contentLength > 0) {
                val buf = ByteArray(contentLength)
                var readTotal = 0
                while (readTotal < contentLength) {
                    val r = input.read(buf, readTotal, contentLength - readTotal)
                    if (r <= 0) break
                    readTotal += r
                }
                buf.copyOf(readTotal)
            } else {
                ByteArray(0)
            }

            val handler = handlers[path]
            val resp = handler?.invoke(TestRequest(method, path, reqHeaders, bodyBytes))
                ?: TestResponse(statusCode = 404, body = "Not Found".toByteArray())

            if (resp.delayMs > 0L) {
                try {
                    Thread.sleep(resp.delayMs)
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                    return
                }
            }
            if (resp.closeWithoutResponse) {
                return
            }

            val out = sock.getOutputStream()
            val headerOut = StringBuilder()
                .append("HTTP/1.1 ${resp.statusCode} OK\r\n")
                .append("Connection: close\r\n")
                .append("Content-Length: ${resp.body.size}\r\n")
            for ((k, values) in resp.headers) {
                for (v in values) {
                    headerOut.append("$k: $v\r\n")
                }
            }
            headerOut.append("\r\n")
            out.write(headerOut.toString().toByteArray(StandardCharsets.ISO_8859_1))
            if (resp.body.isNotEmpty()) {
                out.write(resp.body)
            }
            out.flush()
        }
    }

    override fun close() {
        running = false
        runCatching { serverSocket.close() }
        executor.shutdownNow()
    }
}
