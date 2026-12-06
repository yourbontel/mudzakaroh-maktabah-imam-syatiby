package id.imamsyatiby.mudzakaroh.data

import id.imamsyatiby.mudzakaroh.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class ApiException(val statusCode: Int, override val message: String) : Exception(message)

data class CloudAuthResult(
    val token: String,
    val user: UserAccount,
    val progress: CloudProgress,
    val accessConfig: AccessConfig
)

class SyncRepository {

    companion object {
        const val API_BASE_URL = "https://elmumtaz.web-id.id/mudzakaroh-api/index.php"
        const val AUDIO_PROXY_BASE_URL = "https://elmumtaz.web-id.id/mudzakaroh-api/audio-proxy.php"
        const val AUDIO_CACHE_VERSION = "v2_male_studio"
        const val REMOTE_VERSION_URL =
            "https://raw.githubusercontent.com/yourbontel/mudzakaroh-maktabah-imam-syatiby/main/public/version.json"

        fun kajianMarkersToJson(markers: Map<String, BookKajianMarkers>): JSONObject {
            val out = JSONObject()
            for ((bookId, bk) in markers) {
                val bObj = JSONObject()
                bk.planned?.let { bObj.put("planned", markerEntryToJson(it)) }
                bk.completed?.let { bObj.put("completed", markerEntryToJson(it)) }
                if (bObj.length() > 0) out.put(bookId, bObj)
            }
            return out
        }

        private fun markerEntryToJson(m: KajianMarkerEntry): JSONObject = JSONObject().apply {
            put("unitId", m.unitId)
            put("unitNumber", m.unitNumber)
            put("unitTitle", m.unitTitle)
            put("unitTitleAr", m.unitTitleAr)
            put("subtopicTitle", m.subtopicTitle)
            put("bookPage", m.bookPage)
            put("pageIdx", m.pageIdx)
            if (m.sentenceIndex != null && m.sentenceIndex >= 1) {
                put("sentenceIndex", m.sentenceIndex)
                put("sentenceLang", if (m.sentenceLang == "id") "id" else "ar")
                if (m.sentenceText.isNotBlank()) {
                    put("sentenceText", m.sentenceText)
                }
            }
            put("note", m.note)
            put("updatedAt", m.updatedAt)
            put("updatedBy", m.updatedBy)
        }

        fun parseKajianMarkers(obj: JSONObject?): Map<String, BookKajianMarkers> {
            if (obj == null) return emptyMap()
            val map = mutableMapOf<String, BookKajianMarkers>()
            for (bookId in obj.keys()) {
                val bObj = obj.optJSONObject(bookId) ?: continue
                val planned = parseMarkerEntry(bObj.optJSONObject("planned"))
                val completed = parseMarkerEntry(bObj.optJSONObject("completed"))
                if (planned != null || completed != null) {
                    map[bookId] = BookKajianMarkers(planned = planned, completed = completed)
                }
            }
            return map
        }

        private fun parseMarkerEntry(obj: JSONObject?): KajianMarkerEntry? {
            if (obj == null) return null
            val unitId = obj.optString("unitId", "")
            val bookPage = obj.optInt("bookPage", 0)
            if (unitId.isBlank() || bookPage <= 0) return null
            val rawSentenceIdx = obj.optInt("sentenceIndex", 0)
            val sentenceIndex = if (rawSentenceIdx >= 1) rawSentenceIdx else null
            val rawLang = obj.optString("sentenceLang", "ar")
            val sentenceLang = if (rawLang == "id") "id" else "ar"
            val sentenceText = if (sentenceIndex != null) obj.optString("sentenceText", "") else ""
            return KajianMarkerEntry(
                unitId = unitId,
                unitNumber = obj.optInt("unitNumber", 1),
                unitTitle = obj.optString("unitTitle", ""),
                unitTitleAr = obj.optString("unitTitleAr", ""),
                subtopicTitle = obj.optString("subtopicTitle", ""),
                bookPage = bookPage,
                pageIdx = obj.optInt("pageIdx", 0),
                sentenceIndex = sentenceIndex,
                sentenceLang = sentenceLang,
                sentenceText = sentenceText,
                note = obj.optString("note", ""),
                updatedAt = obj.optString("updatedAt", ""),
                updatedBy = obj.optString("updatedBy", "")
            )
        }

        private val SAFE_DRIVE_ID_REGEX = Regex("^[a-zA-Z0-9_-]{10,80}$")
        private val SAFE_KEY_ID_REGEX = Regex("^[a-zA-Z0-9_.:@-]{1,80}$")
        private val DRIVE_FILE_D_REGEX = Regex("/file/d/([a-zA-Z0-9_-]{10,80})")
        private val DRIVE_QUERY_ID_REGEX = Regex("[?&]id=([a-zA-Z0-9_-]{10,80})")
        private val DRIVE_SHORT_D_REGEX = Regex("/d/([a-zA-Z0-9_-]{10,80})")

        private val ALLOWED_DRIVE_HOSTS = setOf(
            "drive.google.com",
            "docs.google.com",
            "drive.usercontent.google.com"
        )

        fun extractDriveFileId(raw: String): String? {
            val trimmed = raw.trim()
            if (trimmed.isBlank()) return null
            if (SAFE_DRIVE_ID_REGEX.matches(trimmed)) return trimmed
            val parsed = runCatching { URL(trimmed) }.getOrNull() ?: return null
            val proto = parsed.protocol.lowercase()
            val host = parsed.host.lowercase()
            if ((proto != "https" && proto != "http") || !ALLOWED_DRIVE_HOSTS.contains(host)) {
                return null
            }
            val match = DRIVE_FILE_D_REGEX.find(trimmed)
                ?: DRIVE_QUERY_ID_REGEX.find(trimmed)
                ?: DRIVE_SHORT_D_REGEX.find(trimmed)
            val id = match?.groupValues?.getOrNull(1) ?: return null
            return if (SAFE_DRIVE_ID_REGEX.matches(id)) id else null
        }

        fun buildDriveViewUrl(driveFileId: String): String =
            "https://drive.google.com/file/d/$driveFileId/view?usp=sharing"

        fun buildAudioProxyManifestUrl(): String =
            "$AUDIO_PROXY_BASE_URL?manifest=1&v=${URLEncoder.encode(AUDIO_CACHE_VERSION, "UTF-8")}"

        fun buildAudioProxyPackZipUrl(packDriveFileId: String): String =
            "$AUDIO_PROXY_BASE_URL?id=${URLEncoder.encode(packDriveFileId, "UTF-8")}&v=${URLEncoder.encode(AUDIO_CACHE_VERSION, "UTF-8")}"

        fun buildAudioProxyTrackStreamUrl(bookId: String, unitNumber: Int, subtopicNumber1Based: Int): String =
            "$AUDIO_PROXY_BASE_URL?book=${URLEncoder.encode(bookId, "UTF-8")}&unit=$unitNumber&sub=$subtopicNumber1Based&v=${URLEncoder.encode(AUDIO_CACHE_VERSION, "UTF-8")}"

        fun buildAudioStreamUrl(driveFileId: String): String =
            "$API_BASE_URL?action=stream_audio&id=${URLEncoder.encode(driveFileId, "UTF-8")}"

        fun buildPackAudioStreamUrl(bookId: String, unitNumber: Int, subtopicNumber1Based: Int): String =
            "$API_BASE_URL?action=stream_pack_audio&book=${URLEncoder.encode(bookId, "UTF-8")}&unit=$unitNumber&sub=$subtopicNumber1Based&v=${URLEncoder.encode(AUDIO_CACHE_VERSION, "UTF-8")}"

        fun buildAudioPackZipUrl(packDriveFileId: String): String =
            "$API_BASE_URL?action=audio_pack&id=${URLEncoder.encode(packDriveFileId, "UTF-8")}&v=${URLEncoder.encode(AUDIO_CACHE_VERSION, "UTF-8")}"

        fun subtopicAudiosToJson(audios: Map<String, SubtopicAudioEntry>): JSONObject {
            val out = JSONObject()
            for ((key, entry) in audios) {
                val canonical = "${entry.bookId}::${entry.unitId}::${entry.subtopicIndex}"
                out.put(canonical.ifBlank { key }, JSONObject().apply {
                    put("bookId", entry.bookId)
                    put("unitId", entry.unitId)
                    put("subtopicIndex", entry.subtopicIndex)
                    put("driveFileId", entry.driveFileId)
                    put("driveUrl", entry.driveUrl.ifBlank { buildDriveViewUrl(entry.driveFileId) })
                    put("titleAr", entry.titleAr)
                    put("titleId", entry.titleId)
                    if (entry.durationSec > 0) put("durationSec", entry.durationSec)
                    if (entry.summaryTextAr.isNotBlank()) put("summaryTextAr", entry.summaryTextAr)
                    put("updatedAt", entry.updatedAt)
                    put("updatedBy", entry.updatedBy)
                })
            }
            return out
        }

        fun parseSubtopicAudios(obj: JSONObject?): Map<String, SubtopicAudioEntry> {
            if (obj == null) return emptyMap()
            val out = mutableMapOf<String, SubtopicAudioEntry>()
            for (rawKey in obj.keys()) {
                val item = obj.optJSONObject(rawKey) ?: continue
                var bookId = item.optString("bookId", "").ifBlank { item.optString("book_id", "") }.trim()
                var unitId = item.optString("unitId", "").ifBlank { item.optString("unit_id", "") }.trim()
                var subIdx = when {
                    item.has("subtopicIndex") -> item.optInt("subtopicIndex", -1)
                    item.has("subtopic_index") -> item.optInt("subtopic_index", -1)
                    item.has("subtopicNumber") -> item.optInt("subtopicNumber", 0) - 1
                    item.has("subtopic_number") -> item.optInt("subtopic_number", 0) - 1
                    else -> -1
                }
                if (bookId.isBlank() || unitId.isBlank() || subIdx < 0) {
                    val parts = rawKey.split("::")
                    if (parts.size == 3) {
                        if (bookId.isBlank()) bookId = parts[0]
                        if (unitId.isBlank()) unitId = parts[1]
                        if (subIdx < 0) subIdx = parts[2].toIntOrNull() ?: -1
                    }
                }
                if (!SAFE_KEY_ID_REGEX.matches(bookId) || !SAFE_KEY_ID_REGEX.matches(unitId) || subIdx !in 0..500) {
                    continue
                }
                val rawDrive = item.optString("driveFileId", "")
                    .ifBlank { item.optString("drive_file_id", "") }
                    .ifBlank { item.optString("driveUrl", "") }
                    .ifBlank { item.optString("drive_url", "") }
                    .ifBlank { item.optString("url", "") }
                val fileId = extractDriveFileId(rawDrive) ?: continue
                val canonical = "$bookId::$unitId::$subIdx"
                out[canonical] = SubtopicAudioEntry(
                    bookId = bookId,
                    unitId = unitId,
                    subtopicIndex = subIdx,
                    driveFileId = fileId,
                    driveUrl = item.optString("driveUrl", "").ifBlank { buildDriveViewUrl(fileId) },
                    titleAr = item.optString("titleAr", "").ifBlank { item.optString("title_ar", "") },
                    titleId = item.optString("titleId", "").ifBlank { item.optString("title_id", "") },
                    durationSec = item.optInt("durationSec", item.optInt("duration_sec", 0)).coerceAtLeast(0),
                    summaryTextAr = item.optString("summaryTextAr", "").ifBlank { item.optString("summary_text_ar", "") },
                    updatedAt = item.optString("updatedAt", ""),
                    updatedBy = item.optString("updatedBy", "")
                )
            }
            return out
        }

        fun parseBulkSubtopicAudios(rawJson: String): Pair<Map<String, SubtopicAudioEntry>, Int> {
            val trimmed = rawJson.trim()
            if (trimmed.isBlank()) return emptyMap<String, SubtopicAudioEntry>() to 0
            val out = mutableMapOf<String, SubtopicAudioEntry>()
            var totalCandidates = 0

            fun ingestArray(arr: JSONArray) {
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    totalCandidates++
                    val wrap = JSONObject().put("item_$i", item)
                    out.putAll(parseSubtopicAudios(wrap))
                }
            }

            if (trimmed.startsWith("[")) {
                ingestArray(JSONArray(trimmed))
            } else {
                val root = JSONObject(trimmed)
                val innerArr = root.optJSONArray("subtopic_audios")
                    ?: root.optJSONArray("audios")
                    ?: root.optJSONArray("items")
                val innerObj = root.optJSONObject("subtopic_audios")
                    ?: root.optJSONObject("audios")
                    ?: root.optJSONObject("items")
                when {
                    innerArr != null -> ingestArray(innerArr)
                    innerObj != null -> {
                        totalCandidates = innerObj.length()
                        out.putAll(parseSubtopicAudios(innerObj))
                    }
                    else -> {
                        totalCandidates = root.length()
                        out.putAll(parseSubtopicAudios(root))
                    }
                }
            }
            val skipped = (totalCandidates - out.size).coerceAtLeast(0)
            return out to skipped
        }
    }

    suspend fun login(username: String, password: String): CloudAuthResult = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("username", username)
            put("password", password)
        }
        val res = callJson("login", method = "POST", body = body)
        parseAuthResponse(res)
    }

    suspend fun register(name: String, username: String, classCode: String, password: String): CloudAuthResult =
        withContext(Dispatchers.IO) {
            val body = JSONObject().apply {
                put("name", name)
                put("username", username)
                put("classCode", classCode)
                put("password", password)
            }
            val res = callJson("register", method = "POST", body = body)
            parseAuthResponse(res)
        }

    suspend fun adminLogin(pin: String, token: String?): CloudAuthResult = withContext(Dispatchers.IO) {
        val body = JSONObject().apply { put("pin", pin) }
        val res = callJson("admin_login", method = "POST", token = token, body = body)
        parseAuthResponse(res)
    }

    suspend fun adminDemote(token: String): CloudAuthResult = withContext(Dispatchers.IO) {
        val res = callJson("admin_demote", method = "POST", token = token, body = JSONObject())
        parseAuthResponse(res, fallbackToken = token)
    }

    suspend fun logout(token: String) = withContext(Dispatchers.IO) {
        try {
            callJson("logout", method = "POST", token = token, body = JSONObject())
        } catch (_: Exception) {
            // Ignore offline logout error
        }
    }

    suspend fun getState(token: String): CloudAuthResult = withContext(Dispatchers.IO) {
        val res = callJson("get_state", method = "GET", token = token)
        parseAuthResponse(res, fallbackToken = token)
    }

    suspend fun saveProgress(token: String, progress: CloudProgress) = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("completedUnits", JSONArray(progress.completedUnits.toList()))
            val quizObj = JSONObject()
            for ((uk, ansMap) in progress.quizAnswers) {
                val uObj = JSONObject()
                for ((qIdx, optIdx) in ansMap) {
                    uObj.put(qIdx.toString(), optIdx)
                }
                quizObj.put(uk, uObj)
            }
            put("quizAnswers", quizObj)

            val bmObj = JSONObject()
            for ((bk, item) in progress.bookmarks) {
                bmObj.put(bk, JSONObject().apply {
                    put("bookId", item.bookId)
                    put("unitId", item.unitId)
                    put("pageIdx", item.pageIdx)
                    put("bookPage", item.bookPage)
                    put("unitNumber", item.unitNumber)
                    put("unitTitle", item.unitTitle)
                    put("bookTitle", item.bookTitle)
                    put("category", item.category)
                    put("savedAt", item.savedAt)
                })
            }
            put("bookmarks", bmObj)

            val flagObj = JSONObject()
            for ((fk, item) in progress.flaggedQuestions) {
                flagObj.put(fk, JSONObject().apply {
                    put("bookId", item.bookId)
                    put("unitId", item.unitId)
                    put("exId", item.exId)
                    put("exIdx", item.exIdx)
                    put("reason", item.reason)
                    put("note", item.note)
                    put("createdAt", item.createdAt)
                })
            }
            put("flaggedQuestions", flagObj)
            progress.scoreSummary?.let { ss ->
                put("scoreSummary", JSONObject().apply {
                    put("totalCorrect", ss.totalCorrect)
                    put("totalAnswered", ss.totalAnswered)
                    put("totalQuestions", ss.totalQuestions)
                    put("score", ss.score)
                    put("completedUnits", ss.completedUnits)
                    val booksObj = JSONObject()
                    for ((bookId, bs) in ss.books) {
                        val unitsObj = JSONObject()
                        for ((uId, us) in bs.units) {
                            unitsObj.put(uId, JSONObject().apply {
                                put("unitNumber", us.unitNumber)
                                put("unitTitle", us.unitTitle)
                                put("correct", us.correct)
                                put("answered", us.answered)
                                put("total", us.total)
                                put("score", us.score)
                            })
                        }
                        booksObj.put(bookId, JSONObject().apply {
                            put("bookTitle", bs.bookTitle)
                            put("category", bs.category)
                            put("correct", bs.correct)
                            put("answered", bs.answered)
                            put("totalQuestions", bs.totalQuestions)
                            put("score", bs.score)
                            put("completedUnits", bs.completedUnits)
                            put("units", unitsObj)
                        })
                    }
                    put("books", booksObj)
                })
            }
            put("preferences", JSONObject())
            put("clientUpdatedAt", System.currentTimeMillis())
        }
        callJson("save_progress", method = "POST", token = token, body = body)
        Unit
    }

    suspend fun getAccessConfig(): AccessConfig = withContext(Dispatchers.IO) {
        val res = callJson("get_access_config", method = "GET")
        parseAccessConfig(res.optJSONObject("accessConfig"))
    }

    suspend fun saveAccessConfig(token: String, cfg: AccessConfig): AccessConfig = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("updated_at", cfg.updatedAt)
            put("locked_books", JSONArray(cfg.lockedBooks.toList()))
            put("locked_materials", JSONArray(cfg.lockedMaterials.toList()))
            put("locked_quizzes", JSONArray(cfg.lockedQuizzes.toList()))
            put("kajian_markers", kajianMarkersToJson(cfg.kajianMarkers))
            put("subtopic_audios", subtopicAudiosToJson(cfg.subtopicAudios))
        }
        val res = callJson("save_access_config", method = "POST", token = token, body = body)
        parseAccessConfig(res.optJSONObject("accessConfig"))
    }

    suspend fun changeAdminPin(token: String, currentPin: String, newPin: String): String = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("currentPin", currentPin)
            put("newPin", newPin)
        }
        val res = callJson("change_admin_pin", method = "POST", token = token, body = body)
        res.optString("message", "PIN / kata sandi Super Admin berhasil diperbarui.")
    }

    suspend fun getLeaderboard(token: String): List<LeaderboardEntry> = withContext(Dispatchers.IO) {
        val res = callJson("get_leaderboard", method = "GET", token = token)
        val arr = res.optJSONArray("leaderboard") ?: JSONArray()
        (0 until arr.length()).mapNotNull { i ->
            val obj = arr.optJSONObject(i) ?: return@mapNotNull null
            LeaderboardEntry(
                participantKey = obj.optString("participantKey", ""),
                isMe = obj.optBoolean("isMe", false),
                username = obj.optString("username", ""),
                name = obj.optString("name", "Peserta"),
                classCode = obj.optString("classCode", "Pelajar"),
                totalCorrect = obj.optInt("totalCorrect", 0),
                totalAnswered = obj.optInt("totalAnswered", 0),
                totalQuestions = obj.optInt("totalQuestions", 0),
                score = obj.optInt("score", 0),
                completedUnits = obj.optInt("completedUnits", 0),
                books = parseScoreBooks(obj.optJSONObject("books")),
                updatedAt = obj.optString("updatedAt", "")
            )
        }
    }

    suspend fun adminListUsers(token: String): List<AdminManagedUser> = withContext(Dispatchers.IO) {
        val res = callJson("admin_list_users", method = "GET", token = token)
        val arr = res.optJSONArray("users") ?: JSONArray()
        (0 until arr.length()).mapNotNull { i ->
            val obj = arr.optJSONObject(i) ?: return@mapNotNull null
            AdminManagedUser(
                id = obj.optInt("id", 0),
                username = obj.optString("username", ""),
                name = obj.optString("name", "Pelajar"),
                classCode = obj.optString("classCode", "Pelajar"),
                isAdmin = obj.optBoolean("isAdmin", false),
                createdAt = obj.optString("createdAt", "")
            )
        }
    }

    suspend fun adminResetUserPassword(
        token: String,
        userId: Int,
        username: String,
        newPassword: String
    ): String = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("userId", userId)
            put("username", username)
            put("newPassword", newPassword)
        }
        val res = callJson("admin_reset_user_password", method = "POST", token = token, body = body)
        res.optString("message", "Kata sandi pelajar berhasil diperbarui.")
    }

    suspend fun fetchRemoteVersion(): VersionManifest? = withContext(Dispatchers.IO) {
        val conn = (URL("$REMOTE_VERSION_URL?t=${System.currentTimeMillis()}").openConnection() as HttpURLConnection).apply {
            connectTimeout = 6000
            readTimeout = 8000
            requestMethod = "GET"
        }
        try {
            if (conn.responseCode !in 200..299) return@withContext null
            val text = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val obj = JSONObject(text)
            VersionManifest(
                version = obj.optString("version", "2.1.0"),
                versionCode = obj.optInt("versionCode", 1),
                releasedAt = obj.optString("released_at", ""),
                apkUrl = obj.optString("apk_url", ""),
                releaseUrl = obj.optString("release_url", ""),
                notes = obj.optString("notes", ""),
                sha256 = obj.optString("sha256", "")
            )
        } catch (_: Exception) {
            null
        } finally {
            conn.disconnect()
        }
    }

    private fun callJson(
        action: String,
        method: String,
        token: String? = null,
        body: JSONObject? = null
    ): JSONObject {
        val encodedAction = URLEncoder.encode(action, "UTF-8")
        val cacheBust = if (method == "GET") "&_ts=${System.currentTimeMillis()}" else ""
        val url = URL("$API_BASE_URL?action=$encodedAction$cacheBust")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 9000
            readTimeout = 12000
            useCaches = false
            requestMethod = method
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Cache-Control", "no-cache")
            if (!token.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $token")
            }
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) {
                conn.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(body.toString()) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val text = stream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val json = JSONObject(text)
            if (code !in 200..299 || !json.optBoolean("ok", false)) {
                throw ApiException(code, json.optString("error", "HTTP $code"))
            }
            return json
        } finally {
            conn.disconnect()
        }
    }

    private fun parseAuthResponse(root: JSONObject, fallbackToken: String = ""): CloudAuthResult {
        val userObj = root.getJSONObject("user")
        val isAdmin = userObj.optBoolean("isAdmin", false)
        val canAdmin = userObj.optBoolean("canAdmin", isAdmin)
        val user = UserAccount(
            username = userObj.optString("username", ""),
            name = userObj.optString("name", "Pelajar"),
            classCode = userObj.optString("classCode", "Pelajar"),
            isAdmin = isAdmin,
            canAdmin = canAdmin
        )
        val token = root.optString("token", fallbackToken)
        val progress = parseProgress(root.optJSONObject("progress"))
        val access = parseAccessConfig(root.optJSONObject("accessConfig"))
        return CloudAuthResult(token = token, user = user, progress = progress, accessConfig = access)
    }

    private fun parseProgress(obj: JSONObject?): CloudProgress {
        if (obj == null) return CloudProgress()
        val compArr = obj.optJSONArray("completedUnits") ?: JSONArray()
        val completed = (0 until compArr.length()).map { compArr.getString(it) }.toSet()

        val quizObj = obj.optJSONObject("quizAnswers") ?: JSONObject()
        val quizMap = mutableMapOf<String, Map<Int, Int>>()
        for (uk in quizObj.keys()) {
            val inner = quizObj.optJSONObject(uk) ?: continue
            val ansMap = mutableMapOf<Int, Int>()
            for (k in inner.keys()) {
                k.toIntOrNull()?.let { idx -> ansMap[idx] = inner.getInt(k) }
            }
            quizMap[uk] = ansMap
        }

        val bmObj = obj.optJSONObject("bookmarks") ?: JSONObject()
        val bmMap = mutableMapOf<String, BookmarkItem>()
        for (bk in bmObj.keys()) {
            val it = bmObj.optJSONObject(bk) ?: continue
            bmMap[bk] = BookmarkItem(
                bookId = it.optString("bookId", ""),
                unitId = it.optString("unitId", ""),
                pageIdx = it.optInt("pageIdx", 0),
                bookPage = it.optInt("bookPage", 1),
                unitNumber = it.optInt("unitNumber", 1),
                unitTitle = it.optString("unitTitle", ""),
                bookTitle = it.optString("bookTitle", ""),
                category = it.optString("category", ""),
                savedAt = it.optString("savedAt", "")
            )
        }

        val flagObj = obj.optJSONObject("flaggedQuestions") ?: JSONObject()
        val flagMap = mutableMapOf<String, FlaggedQuestionItem>()
        for (fk in flagObj.keys()) {
            val it = flagObj.optJSONObject(fk) ?: continue
            flagMap[fk] = FlaggedQuestionItem(
                bookId = it.optString("bookId", ""),
                unitId = it.optString("unitId", ""),
                exId = it.optString("exId", ""),
                exIdx = it.optInt("exIdx", 0),
                reason = it.optString("reason", ""),
                note = it.optString("note", ""),
                createdAt = it.optString("createdAt", "")
            )
        }

        return CloudProgress(
            completedUnits = completed,
            quizAnswers = quizMap,
            bookmarks = bmMap,
            flaggedQuestions = flagMap
        )
    }

    private fun parseScoreBooks(obj: JSONObject?): Map<String, ScoreBookSummary> {
        if (obj == null) return emptyMap()
        val out = mutableMapOf<String, ScoreBookSummary>()
        for (bookId in obj.keys()) {
            val bObj = obj.optJSONObject(bookId) ?: continue
            val uObj = bObj.optJSONObject("units") ?: JSONObject()
            val uMap = mutableMapOf<String, ScoreUnitSummary>()
            for (uId in uObj.keys()) {
                val u = uObj.optJSONObject(uId) ?: continue
                uMap[uId] = ScoreUnitSummary(
                    unitNumber = u.optInt("unitNumber", 0),
                    unitTitle = u.optString("unitTitle", ""),
                    correct = u.optInt("correct", 0),
                    answered = u.optInt("answered", 0),
                    total = u.optInt("total", 0),
                    score = u.optInt("score", 0)
                )
            }
            out[bookId] = ScoreBookSummary(
                bookTitle = bObj.optString("bookTitle", bookId),
                category = bObj.optString("category", ""),
                correct = bObj.optInt("correct", 0),
                answered = bObj.optInt("answered", 0),
                totalQuestions = bObj.optInt("totalQuestions", 0),
                score = bObj.optInt("score", 0),
                completedUnits = bObj.optInt("completedUnits", 0),
                units = uMap
            )
        }
        return out
    }

    private fun parseAccessConfig(obj: JSONObject?): AccessConfig {
        if (obj == null) return AccessConfig()
        val lb = obj.optJSONArray("locked_books") ?: JSONArray()
        val lm = obj.optJSONArray("locked_materials") ?: JSONArray()
        val lq = obj.optJSONArray("locked_quizzes") ?: JSONArray()
        return AccessConfig(
            updatedAt = obj.optString("updated_at", ""),
            lockedBooks = (0 until lb.length()).map { lb.getString(it) }.toSet(),
            lockedMaterials = (0 until lm.length()).map { lm.getString(it) }.toSet(),
            lockedQuizzes = (0 until lq.length()).map { lq.getString(it) }.toSet(),
            kajianMarkers = parseKajianMarkers(obj.optJSONObject("kajian_markers")),
            subtopicAudios = parseSubtopicAudios(obj.optJSONObject("subtopic_audios"))
        )
    }
}
