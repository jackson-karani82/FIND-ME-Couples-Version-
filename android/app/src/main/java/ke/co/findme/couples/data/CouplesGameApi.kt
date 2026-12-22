package ke.co.findme.couples.data

import ke.co.findme.couples.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class CouplesGameApi {
    private val endpoint = BuildConfig.SUPABASE_URL.trimEnd('/') + "/functions/v1/couples-game-native"
    suspend fun post(action: String, fields: Map<String, Any?>): JSONObject = withContext(Dispatchers.IO) {
        require(BuildConfig.SUPABASE_ANON_KEY.isNotBlank()) { "Add SUPABASE_ANON_KEY to your local Gradle properties before testing." }
        val payload = JSONObject().put("action", action)
        fields.forEach { (k, v) -> if (v != null) payload.put(k, v) }
        val c = URL(endpoint).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.connectTimeout = 15000; c.readTimeout = 20000; c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.setRequestProperty("apikey", BuildConfig.SUPABASE_ANON_KEY)
            c.setRequestProperty("Authorization", "Bearer " + BuildConfig.SUPABASE_ANON_KEY)
            c.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = c.responseCode
            val stream = if (status in 200..299) c.inputStream else c.errorStream
            val raw = stream.bufferedReader().use { it.readText() }
            val json = if (raw.isBlank()) JSONObject() else JSONObject(raw)
            if (status !in 200..299) error(json.optString("error", "Game request failed: " + status))
            json
        } finally { c.disconnect() }
    }
}
