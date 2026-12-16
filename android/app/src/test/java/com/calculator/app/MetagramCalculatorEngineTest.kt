package com.calculator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MetagramCalculatorEngineTest {

    @Test
    fun `basic arithmetic follows operator precedence`() {
        val engine = MetagramCalculatorEngine()
        "2+3*4".forEach { engine.appendValue(it.toString()) }
        val outcome = engine.pressEquals()
        assertEquals(MetagramCalculatorEngine.EqualsOutcome.Evaluated("14"), outcome)
        assertEquals("14", engine.displayText)
    }

    @Test
    fun `division by zero returns Error safely`() {
        val engine = MetagramCalculatorEngine()
        "9/0".forEach { engine.appendValue(it.toString()) }
        val outcome = engine.pressEquals()
        assertEquals(MetagramCalculatorEngine.EqualsOutcome.Evaluated("Error"), outcome)
        assertEquals("Error", engine.displayText)
    }

    @Test
    fun `pure 6-digit entry triggers UnlockAttempt`() {
        val engine = MetagramCalculatorEngine()
        "246810".forEach { engine.appendValue(it.toString()) }
        val outcome = engine.pressEquals()
        assertEquals(MetagramCalculatorEngine.EqualsOutcome.UnlockAttempt("246810"), outcome)
    }

    @Test
    fun `6-digit arithmetic result does not falsely trigger UnlockAttempt`() {
        val engine = MetagramCalculatorEngine()
        "100000+23456".forEach { engine.appendValue(it.toString()) }
        val first = engine.pressEquals()
        assertEquals(MetagramCalculatorEngine.EqualsOutcome.Evaluated("123456"), first)
        assertTrue(engine.justEvaluated)
        val second = engine.pressEquals()
        assertTrue(second is MetagramCalculatorEngine.EqualsOutcome.Evaluated)
    }

    @Test
    fun `wrong pin keeps normal calculator look`() {
        val engine = MetagramCalculatorEngine()
        "111111".forEach { engine.appendValue(it.toString()) }
        val outcome = engine.pressEquals()
        assertEquals(MetagramCalculatorEngine.EqualsOutcome.UnlockAttempt("111111"), outcome)
        engine.showCodeAsNormalResult("111111")
        assertEquals("111111", engine.displayText)
        assertEquals("111111 =", engine.historyText)
    }
}
