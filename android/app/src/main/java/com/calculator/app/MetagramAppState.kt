package com.calculator.app

object MetagramAppState {
    @Volatile
    var isForeground: Boolean = false

    @Volatile
    var isCalculatorLocked: Boolean = true

    @Volatile
    var activeConversationId: String? = null

    @Volatile
    var isInCall: Boolean = false

    @Volatile
    var activeCallConversationId: String? = null
}
