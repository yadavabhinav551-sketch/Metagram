package com.calculator.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MetagramCallRecordingUploadTest {

    @Test
    fun `accepts valid recording response object with matching conversationId`() {
        val json = "{\"recording\":{\"id\":\"rec-123\",\"conversationId\":\"conv-ab\"}}"
        assertTrue(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json, "conv-ab"))
    }

    @Test
    fun `rejects valid recording response object with mismatched conversationId`() {
        val json = "{\"recording\":{\"id\":\"rec-123\",\"conversationId\":\"conv-xy\"}}"
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json, "conv-ab"))
    }

    @Test
    fun `accepts ok true response`() {
        val json = "{\"ok\":true}"
        assertTrue(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json, "conv-ab"))
    }

    @Test
    fun `rejects ok false response`() {
        val json = "{\"ok\":false}"
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json, "conv-ab"))
    }

    @Test
    fun `rejects malformed json`() {
        val json = "not-json-at-all"
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json, "conv-ab"))
    }

    @Test
    fun `rejects error json containing word recording`() {
        val json = "{\"error\":\"Failed to save recording file.\"}"
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json, "conv-ab"))
    }

    @Test
    fun `rejects recording object missing id or conversationId`() {
        val json1 = "{\"recording\":{\"id\":\"\",\"conversationId\":\"conv-ab\"}}"
        val json2 = "{\"recording\":{\"id\":\"rec-123\",\"conversationId\":\"\"}}"
        val json3 = "{\"recording\":{}}"
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json1, "conv-ab"))
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json2, "conv-ab"))
        assertFalse(MetagramCallRecordingUploadWorker.isStrictSuccessResponse(json3, "conv-ab"))
    }
}
