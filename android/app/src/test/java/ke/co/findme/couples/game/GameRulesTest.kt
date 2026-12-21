package ke.co.findme.couples.game

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class GameRulesTest {
    @Test
    fun paidPackAndRoundTimingMatchTheGameRules() {
        assertEquals(20, GameRules.PRICE_KES)
        assertEquals(6, GameRules.TOTAL_CYCLES)
        assertEquals(10, GameRules.ROUNDS_PER_CYCLE)
        assertEquals(8, GameRules.ROUND_SECONDS)
        assertEquals(listOf(12, 11, 10, 9, 8, 7, 6, 5, 4, 3), GameRules.doorCounts)
    }

    @Test
    fun surpriseWheelsContainOnlyTheApprovedOptions() {
        assertEquals(12, GameRules.wheelOne.size)
        assertEquals(23, GameRules.wheelTwo.size)
        assertFalse(GameRules.wheelTwo.any { it.name.equals("Picha ya Pesa", ignoreCase = true) })
    }
}
