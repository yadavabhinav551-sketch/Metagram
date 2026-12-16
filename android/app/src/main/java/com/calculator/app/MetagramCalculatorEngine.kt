package com.calculator.app

import java.math.BigInteger
import java.util.Locale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

class MetagramCalculatorEngine {

    sealed class EqualsOutcome {
        data class UnlockAttempt(val code: String) : EqualsOutcome()
        data class Evaluated(val result: String) : EqualsOutcome()
    }

    var expression: String = ""
        private set
    var displayText: String = "0"
        private set
    var historyText: String = ""
        private set
    var justEvaluated: Boolean = false
        private set

    fun clear() {
        expression = ""
        displayText = "0"
        historyText = ""
        justEvaluated = false
    }

    fun backspace() {
        if (justEvaluated || expression.isEmpty()) {
            clear()
            return
        }
        expression = expression.dropLast(1)
        displayText = formatForDisplay(expression.ifEmpty { "0" })
        historyText = getPreview(expression)
    }

    fun appendValue(value: String) {
        if (value.length != 1 || value !in setOf("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "+", "-", "*", "/")) {
            return
        }
        if (justEvaluated && value[0] in '0'..'9' || (justEvaluated && value == ".")) {
            expression = ""
        }
        justEvaluated = false

        val last = expression.lastOrNull()
        val isOp = value in setOf("+", "-", "*", "/")
        if (isOp) {
            if (expression.isEmpty()) {
                if (value == "-") {
                    expression = "-"
                } else {
                    return
                }
            } else if (last != null && last in charArrayOf('+', '-', '*', '/')) {
                if (value == "-" && last != '-') {
                    expression += value
                } else if (expression.length > 1 || value == "-") {
                    expression = expression.dropLast(1) + value
                }
            } else {
                expression += value
            }
        } else if (value == ".") {
            val currentSegment = expression.split('+', '-', '*', '/').lastOrNull().orEmpty()
            if (currentSegment.contains('.')) return
            expression += if (currentSegment.isEmpty()) "0." else "."
        } else {
            expression += value
        }

        if (expression.length > 32) {
            expression = expression.take(32)
        }
        displayText = formatForDisplay(expression.ifEmpty { "0" })
        historyText = getPreview(expression)
    }

    fun toggleSign() {
        val current = expression.ifEmpty { displayText }
        val result = evaluateExpression(current)
        if (result == "Error") return
        val toggled = if (result.startsWith("-")) {
            result.removePrefix("-")
        } else if (result == "0") {
            "0"
        } else {
            "-$result"
        }
        expression = if (toggled == "0") "" else toggled
        displayText = toggled
        historyText = ""
        justEvaluated = false
    }

    fun percent() {
        val source = expression.ifEmpty { "0" }
        val evaluated = evaluateExpression(source)
        val numeric = evaluated.toDoubleOrNull() ?: return
        val result = formatDouble(numeric / 100.0)
        expression = if (result == "0" || result == "Error") "" else result
        displayText = result
        historyText = "${formatForDisplay(source)}%"
        justEvaluated = true
    }

    fun applyFunction(fn: String) {
        if (fn == "pi") {
            val piText = formatDouble(PI)
            if (justEvaluated) expression = ""
            justEvaluated = false
            expression = (expression + piText).take(32)
            displayText = formatForDisplay(expression)
            historyText = getPreview(expression)
            return
        }
        val source = expression.ifEmpty { displayText }
        val numeric = evaluateExpression(source).toDoubleOrNull() ?: run {
            displayText = "Error"
            expression = ""
            historyText = ""
            justEvaluated = true
            return
        }
        val computed = when (fn) {
            "sin" -> sin(Math.toRadians(numeric))
            "cos" -> cos(Math.toRadians(numeric))
            "tan" -> tan(Math.toRadians(numeric))
            "log" -> if (numeric > 0.0) ln(numeric) else Double.NaN
            "sqrt" -> if (numeric >= 0.0) sqrt(numeric) else Double.NaN
            "square" -> numeric * numeric
            "exp" -> exp(numeric)
            else -> return
        }
        val formatted = formatDouble(computed)
        historyText = "$fn(${formatForDisplay(source)})"
        expression = if (formatted == "Error") "" else formatted
        displayText = formatted
        justEvaluated = true
    }

    fun pressEquals(): EqualsOutcome {
        val trimmed = expression.trim()
        if (!justEvaluated && SIX_DIGIT_PIN_REGEX.matches(trimmed)) {
            return EqualsOutcome.UnlockAttempt(trimmed)
        }
        val evalTarget = trimmed.ifEmpty { "0" }
        val result = evaluateExpression(evalTarget)
        historyText = if (trimmed.isNotEmpty()) "${formatForDisplay(trimmed)} =" else ""
        displayText = result
        expression = if (result == "Error") "" else result
        justEvaluated = true
        return EqualsOutcome.Evaluated(result)
    }

    fun showCodeAsNormalResult(code: String) {
        expression = code
        displayText = code
        historyText = "$code ="
        justEvaluated = true
    }

    private fun getPreview(expr: String): String {
        val cleaned = expr.trim().replace(" ", "").trimEnd('+', '-', '*', '/')
        if (cleaned.isEmpty() || !cleaned.any { it in charArrayOf('+', '-', '*', '/') }) return ""
        val tokens = tokenize(cleaned) ?: return ""
        if (tokens.size < 3) return ""
        val res = evaluateExpression(cleaned)
        return if (res == "Error") "" else "= $res"
    }

    fun evaluateExpression(raw: String): String {
        val cleaned = raw.trim()
            .replace(" ", "")
            .replace("×", "*")
            .replace("÷", "/")
            .trimEnd('+', '-', '*', '/')
        if (cleaned.isEmpty()) return "0"
        if (!EXPRESSION_ALLOWED_REGEX.matches(cleaned)) return "Error"

        val tokens = tokenize(cleaned) ?: return "Error"
        if (tokens.isEmpty()) return "0"

        val canUseBigInt = !cleaned.contains('.') && !cleaned.contains('/')
        if (canUseBigInt) {
            return evaluateBigInt(tokens) ?: "Error"
        }
        return evaluateDouble(tokens) ?: "Error"
    }

    private fun tokenize(expr: String): List<String>? {
        val matches = TOKEN_REGEX.findAll(expr).map { it.value }.toList()
        if (matches.isEmpty()) return null
        val out = ArrayList<String>(matches.size)
        var i = 0
        while (i < matches.size) {
            val token = matches[i]
            if (token == "-" && (i == 0 || matches[i - 1] in OPS)) {
                val next = matches.getOrNull(i + 1) ?: return null
                if (!NUMBER_REGEX.matches(next)) return null
                out.add("-$next")
                i += 2
            } else {
                out.add(token)
                i += 1
            }
        }
        return out
    }

    private fun evaluateBigInt(tokens: List<String>): String? {
        val values = ArrayDeque<BigInteger>()
        val ops = ArrayDeque<String>()
        fun applyTop(): Boolean {
            if (ops.isEmpty() || values.size < 2) return false
            val op = ops.removeLast()
            val right = values.removeLast()
            val left = values.removeLast()
            val res = when (op) {
                "+" -> left.add(right)
                "-" -> left.subtract(right)
                "*" -> left.multiply(right)
                else -> return false
            }
            values.addLast(res)
            return true
        }
        for (token in tokens) {
            val num = token.toBigIntegerOrNull()
            if (num != null) {
                values.addLast(num)
                continue
            }
            while (ops.isNotEmpty() && precedence(ops.last()) >= precedence(token)) {
                if (!applyTop()) return null
            }
            ops.addLast(token)
        }
        while (ops.isNotEmpty()) {
            if (!applyTop()) return null
        }
        return if (values.size == 1) values.last().toString() else null
    }

    private fun evaluateDouble(tokens: List<String>): String? {
        val values = ArrayDeque<Double>()
        val ops = ArrayDeque<String>()
        fun applyTop(): Boolean {
            if (ops.isEmpty() || values.size < 2) return false
            val op = ops.removeLast()
            val right = values.removeLast()
            val left = values.removeLast()
            val res = when (op) {
                "+" -> left + right
                "-" -> left - right
                "*" -> left * right
                "/" -> if (right == 0.0) Double.NaN else left / right
                else -> return false
            }
            values.addLast(res)
            return true
        }
        for (token in tokens) {
            val num = token.toDoubleOrNull()
            if (num != null) {
                values.addLast(num)
                continue
            }
            while (ops.isNotEmpty() && precedence(ops.last()) >= precedence(token)) {
                if (!applyTop()) return null
            }
            ops.addLast(token)
        }
        while (ops.isNotEmpty()) {
            if (!applyTop()) return null
        }
        return if (values.size == 1) formatDouble(values.last()) else null
    }

    private fun precedence(op: String): Int = when (op) {
        "+", "-" -> 1
        "*", "/" -> 2
        else -> 0
    }

    private fun formatDouble(value: Double): String {
        if (!value.isFinite()) return "Error"
        val roundedLong = value.toLong()
        if (value == roundedLong.toDouble() && kotlin.math.abs(value) < 1e15) {
            return if (roundedLong == 0L) "0" else roundedLong.toString()
        }
        var formatted = String.format(Locale.US, "%.10G", value)
        if (!formatted.contains('E') && formatted.contains('.')) {
            formatted = formatted.trimEnd('0').trimEnd('.')
        }
        if (formatted == "-0") formatted = "0"
        return formatted
    }

    private fun formatForDisplay(raw: String): String {
        return raw.replace('*', '×').replace('/', '÷')
    }

    companion object {
        private val SIX_DIGIT_PIN_REGEX = Regex("^\\d{6}$")
        private val EXPRESSION_ALLOWED_REGEX = Regex("^[\\d+\\-*/.]+$")
        private val TOKEN_REGEX = Regex("\\d*\\.\\d+|\\d+|[+\\-*/]")
        private val NUMBER_REGEX = Regex("^\\d*\\.?\\d+$")
        private val OPS = setOf("+", "-", "*", "/")
    }
}
