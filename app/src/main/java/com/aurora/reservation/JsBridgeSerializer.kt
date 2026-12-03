package com.aurora.reservation

import org.json.JSONObject

/**
 * Safely formats JavaScript bridge invocations for WebView.evaluateJavascript so
 * untrusted strings (quotes, backslashes, newlines, U+2028/U+2029, or </script)
 * cannot break out of string literals or cause syntax errors.
 */
object JsBridgeSerializer {

    fun quoteJsString(value: String?): String {
        if (value == null) return "null"
        return JSONObject.quote(value)
            .replace("</", "<\\/")
            .replace("\u2028", "\\u2028")
            .replace("\u2029", "\\u2029")
    }

    fun formatJsArg(value: Any?): String = when (value) {
        null -> "null"
        is Boolean, is Int, is Long, is Float, is Double -> value.toString()
        else -> quoteJsString(value.toString())
    }

    fun buildCall(functionName: String, vararg args: Any?): String {
        require(Regex("^[A-Za-z_$][A-Za-z0-9_$]*$").matches(functionName)) {
            "Unsafe JS function name: $functionName"
        }
        val formattedArgs = args.joinToString(", ") { formatJsArg(it) }
        return "if (typeof window.$functionName === 'function') { window.$functionName($formattedArgs); }"
    }
}
