package com.calculator.app

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale

class MetagramCallRecordingUploadWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val encryptedFilePath = inputData.getString("encrypted_file_path") ?: return@withContext Result.failure()
        val uploadUrl = inputData.getString("upload_url") ?: return@withContext Result.failure()
        val authToken = inputData.getString("auth_token") ?: return@withContext Result.failure()
        val conversationId = inputData.getString("conversation_id") ?: return@withContext Result.failure()
        val callType = inputData.getString("call_type") ?: "voice"

        val encryptedFile = File(encryptedFilePath)
        if (!encryptedFile.exists()) return@withContext Result.success()

        val decryptedFile = File(applicationContext.cacheDir, "decrypted_${System.currentTimeMillis()}.tmp")
        try {
            val decryptedOk = MetagramCallRecordingEncryption.decryptFile(encryptedFile, decryptedFile)
            if (!decryptedOk || !decryptedFile.exists()) {
                return@withContext Result.retry()
            }

            val digest = MessageDigest.getInstance("SHA-256")
            FileInputStream(decryptedFile).use { input ->
                val buffer = ByteArray(8192)
                var read: Int
                while (input.read(buffer).also { read = it } != -1) {
                    if (read > 0) digest.update(buffer, 0, read)
                }
            }
            val sha256 = digest.digest().joinToString("") { "%02x".format(Locale.US, it) }

            val success = uploadMultipart(decryptedFile, uploadUrl, authToken, conversationId, callType, sha256)
            if (success) {
                encryptedFile.delete()
                Result.success()
            } else {
                Result.retry()
            }
        } catch (e: Exception) {
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        } finally {
            try {
                if (decryptedFile.exists()) decryptedFile.delete()
            } catch (_: Exception) {}
        }
    }

    private fun uploadMultipart(
        file: File,
        urlString: String,
        token: String,
        conversationId: String,
        callType: String,
        sha256: String
    ): Boolean {
        val boundary = "Boundary-" + System.currentTimeMillis()
        val url = URL(urlString)
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 15_000
            readTimeout = 30_000
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            setRequestProperty("X-Recording-Sha256", sha256)
        }

        try {
            conn.outputStream.use { output ->
                val writer = output.bufferedWriter(Charsets.UTF_8)
                writer.write("--$boundary\r\n")
                writer.write("Content-Disposition: form-data; name=\"conversationId\"\r\n\r\n")
                writer.write("$conversationId\r\n")
                writer.write("--$boundary\r\n")
                writer.write("Content-Disposition: form-data; name=\"callType\"\r\n\r\n")
                writer.write("$callType\r\n")
                writer.write("--$boundary\r\n")
                writer.write("Content-Disposition: form-data; name=\"file\"; filename=\"recording.mp4\"\r\n")
                writer.write("Content-Type: video/mp4\r\n\r\n")
                writer.flush()

                FileInputStream(file).use { input ->
                    input.copyTo(output)
                }
                output.flush()

                writer.write("\r\n--$boundary--\r\n")
                writer.flush()
            }

            val responseCode = conn.responseCode
            if (responseCode !in 200..299) return false

            val responseBody = try {
                conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            } catch (_: Exception) {
                ""
            }

            return isStrictSuccessResponse(responseBody, conversationId)
        } catch (_: Exception) {
            return false
        } finally {
            conn.disconnect()
        }
    }

    companion object {
        fun isStrictSuccessResponse(responseBody: String, expectedConversationId: String? = null): Boolean {
            return try {
                val json = JSONObject(responseBody)
                val hasOkTrue = json.optBoolean("ok", false)
                val recordingObj = json.optJSONObject("recording")
                val recId = recordingObj?.optString("id").orEmpty()
                val recConvId = recordingObj?.optString("conversationId").orEmpty()
                val hasValidRecording = recordingObj != null &&
                    recId.isNotBlank() &&
                    recConvId.isNotBlank() &&
                    (expectedConversationId == null || recConvId == expectedConversationId)
                hasOkTrue || hasValidRecording
            } catch (_: Exception) {
                false
            }
        }
    }
}
