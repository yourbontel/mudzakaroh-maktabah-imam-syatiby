package id.imamsyatiby.mudzakaroh.data

import android.content.Context
import id.imamsyatiby.mudzakaroh.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

class BookRepository(private val context: Context) {

    companion object {
        const val REMOTE_CATALOG_URL =
            "https://raw.githubusercontent.com/yourbontel/mudzakaroh-maktabah-imam-syatiby/main/public/data/library.json"
        private const val CATALOG_CACHE_FILE = "catalog_cache.json"
        private const val BOOKS_DIR_NAME = "maktabah_books"
        private const val PKG_META_FILE = ".pkg_meta.json"
    }

    private val booksRootDir: File
        get() = File(context.filesDir, BOOKS_DIR_NAME).apply { mkdirs() }

    suspend fun loadCatalog(preferNetwork: Boolean = true): LibraryCatalog = withContext(Dispatchers.IO) {
        val cacheFile = File(context.filesDir, CATALOG_CACHE_FILE)
        if (preferNetwork) {
            try {
                val remoteJson = fetchTextUrl("$REMOTE_CATALOG_URL?t=${System.currentTimeMillis()}")
                val parsed = parseCatalog(remoteJson)
                cacheFile.writeText(remoteJson, Charsets.UTF_8)
                return@withContext parsed
            } catch (_: Exception) {
                // Fall back to cache or bundled asset
            }
        }

        if (cacheFile.exists()) {
            try {
                return@withContext parseCatalog(cacheFile.readText(Charsets.UTF_8))
            } catch (_: Exception) {
                // Fall back to bundled asset
            }
        }

        val assetJson = context.assets.open("data/library.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        parseCatalog(assetJson)
    }

    fun listDownloadedBookIds(): Set<String> {
        val dirs = booksRootDir.listFiles() ?: return emptySet()
        return dirs.filter { it.isDirectory && File(it, "toc.json").exists() }
            .map { it.name }
            .toSet()
    }

    fun getInstalledBookMeta(bookId: String): InstalledBookMeta {
        val metaFile = File(File(booksRootDir, bookId), PKG_META_FILE)
        if (!metaFile.exists()) return InstalledBookMeta()
        return try {
            val obj = JSONObject(metaFile.readText(Charsets.UTF_8))
            InstalledBookMeta(
                filename = obj.optString("filename", ""),
                sizeKb = obj.optInt("size_kb", 0),
                dataVersion = obj.optString("data_version", "")
            )
        } catch (_: Exception) {
            InstalledBookMeta()
        }
    }

    suspend fun loadOfflineBook(bookId: String): BookData? = withContext(Dispatchers.IO) {
        val bookDir = File(booksRootDir, bookId)
        val tocFile = File(bookDir, "toc.json")
        if (!tocFile.exists()) return@withContext null

        val toc = parseToc(tocFile.readText(Charsets.UTF_8))
        val unitsDir = File(bookDir, "units")
        val unitsMap = mutableMapOf<String, UnitData>()
        unitsDir.listFiles()?.filter { it.extension == "json" }?.sortedBy { it.name }?.forEach { file ->
            val unit = parseUnit(file.readText(Charsets.UTF_8))
            unitsMap[unit.unitId] = unit
        }
        BookData(toc = toc, units = unitsMap)
    }

    suspend fun downloadAndExtractBook(
        book: BookMeta,
        onProgress: (Int) -> Unit
    ): BookData = withContext(Dispatchers.IO) {
        onProgress(5)
        val zipBytes = downloadBookZipBytes(book, onProgress)
        onProgress(70)

        val bookDir = File(booksRootDir, book.bookId)
        val unitsDir = File(bookDir, "units")
        if (bookDir.exists()) bookDir.deleteRecursively()
        unitsDir.mkdirs()

        var tocJson: String? = null
        val unitEntries = mutableMapOf<String, String>()

        ZipInputStream(BufferedInputStream(ByteArrayInputStream(zipBytes))).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                if (!entry.isDirectory) {
                    val name = entry.name.trimStart('/')
                    val content = zis.readBytes().toString(Charsets.UTF_8)
                    if (name == "toc.json") {
                        tocJson = content
                        File(bookDir, "toc.json").writeText(content, Charsets.UTF_8)
                    } else if (name.startsWith("units/") && name.endsWith(".json")) {
                        val fileName = name.removePrefix("units/")
                        File(unitsDir, fileName).writeText(content, Charsets.UTF_8)
                        unitEntries[fileName] = content
                    }
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }

        val resolvedTocText = tocJson ?: throw IllegalStateException("Paket ${book.pkg.filename} tidak memiliki toc.json")
        val toc = parseToc(resolvedTocText)
        val unitsMap = mutableMapOf<String, UnitData>()
        val totalUnits = unitEntries.size.coerceAtLeast(1)
        var i = 0
        for ((_, raw) in unitEntries.toSortedMap()) {
            val unit = parseUnit(raw)
            unitsMap[unit.unitId] = unit
            i++
            onProgress(70 + ((i * 28) / totalUnits))
        }

        val pkgMetaJson = JSONObject().apply {
            put("filename", book.pkg.filename)
            put("size_kb", book.pkg.sizeKb)
            put("data_version", book.pkg.dataVersion)
        }.toString()
        File(bookDir, PKG_META_FILE).writeText(pkgMetaJson, Charsets.UTF_8)

        onProgress(100)
        BookData(toc = toc, units = unitsMap)
    }

    suspend fun deleteOfflineBook(bookId: String) = withContext(Dispatchers.IO) {
        val dir = File(booksRootDir, bookId)
        if (dir.exists()) dir.deleteRecursively()
    }

    private fun downloadBookZipBytes(book: BookMeta, onProgress: (Int) -> Unit): ByteArray {
        val remoteFolder = REMOTE_CATALOG_URL.substringBeforeLast('/') + "/"
        val candidates = mutableListOf<String>()

        if (book.pkg.url.isNotBlank()) {
            val u = book.pkg.url.trim()
            if (u.startsWith("http://") || u.startsWith("https://")) {
                candidates.add(u)
            } else {
                val clean = u.removePrefix("./data/").removePrefix("./")
                candidates.add(remoteFolder + clean)
            }
        }
        if (book.pkg.filename.isNotBlank()) {
            val byName = remoteFolder + book.pkg.filename
            if (!candidates.contains(byName)) candidates.add(byName)
        }
        if (book.pkg.downloadUrl.isNotBlank() && !candidates.contains(book.pkg.downloadUrl)) {
            candidates.add(book.pkg.downloadUrl)
        }

        for (url in candidates) {
            try {
                return fetchBytesWithProgress(url, onProgress)
            } catch (_: Exception) {
                // Try next source or local bundled fallback
            }
        }

        // Bundled fallback inside APK assets/data/
        if (book.pkg.filename.isNotBlank()) {
            context.assets.open("data/${book.pkg.filename}").use { stream ->
                onProgress(55)
                return stream.readBytes()
            }
        }

        throw IllegalStateException("Gagal mengunduh paket kitab ${book.pkg.filename}")
    }

    private fun fetchTextUrl(urlStr: String): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 8000
            readTimeout = 10000
            requestMethod = "GET"
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    private fun fetchBytesWithProgress(urlStr: String, onProgress: (Int) -> Unit): ByteArray {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 10000
            readTimeout = 20000
            instanceFollowRedirects = true
            requestMethod = "GET"
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            val contentType = conn.contentType ?: ""
            if (contentType.contains("text/html", ignoreCase = true)) {
                throw IllegalStateException("Respons HTML bukan arsip .zip")
            }
            val total = conn.contentLength.takeIf { it > 0 } ?: 0
            val out = ByteArrayOutputStream()
            val buf = ByteArray(16 * 1024)
            var received = 0
            val input: InputStream = conn.inputStream
            input.use { stream ->
                while (true) {
                    val read = stream.read(buf)
                    if (read <= 0) break
                    out.write(buf, 0, read)
                    received += read
                    if (total > 0) {
                        onProgress(((received * 65L) / total).toInt().coerceIn(5, 65))
                    } else {
                        onProgress(40)
                    }
                }
            }
            return out.toByteArray()
        } finally {
            conn.disconnect()
        }
    }

    private fun parseCatalog(jsonStr: String): LibraryCatalog {
        val root = JSONObject(jsonStr)
        val catsArr = root.optJSONArray("categories") ?: JSONArray()
        val categories = (0 until catsArr.length()).map { catsArr.getString(it) }

        val booksArr = root.optJSONArray("books") ?: JSONArray()
        val books = (0 until booksArr.length()).map { i ->
            val obj = booksArr.getJSONObject(i)
            val statsObj = obj.optJSONObject("stats") ?: JSONObject()
            val pkgObj = obj.optJSONObject("package") ?: JSONObject()
            BookMeta(
                bookId = obj.getString("book_id"),
                category = obj.optString("category", "Umum"),
                titleAr = obj.optString("title_ar", ""),
                titleId = obj.optString("title_id", ""),
                authorAr = obj.optString("author_ar", ""),
                authorId = obj.optString("author_id", ""),
                publisher = obj.optString("publisher", ""),
                stats = BookCatalogStats(
                    totalModules = statsObj.optInt("total_modules", 0),
                    totalUnits = statsObj.optInt("total_units", 0),
                    totalPages = statsObj.optInt("total_pages", statsObj.optInt("total_book_pages", 0)),
                    totalExercises = statsObj.optInt("total_exercises", 0)
                ),
                pkg = BookPackageMeta(
                    filename = pkgObj.optString("filename", ""),
                    sizeKb = pkgObj.optInt("size_kb", 0),
                    dataVersion = pkgObj.optString("data_version", ""),
                    url = pkgObj.optString("url", ""),
                    downloadUrl = pkgObj.optString("download_url", "")
                )
            )
        }

        return LibraryCatalog(
            schemaVersion = root.optString("schema_version", "1.0"),
            appName = root.optString("app_name", "Mudzakaroh Maktabah Imam Syatiby"),
            updatedAt = root.optString("updated_at", ""),
            categories = categories,
            books = books
        )
    }

    private fun parseToc(jsonStr: String): BookToc {
        val root = JSONObject(jsonStr)
        val statsObj = root.optJSONObject("stats") ?: JSONObject()
        val modsArr = root.optJSONArray("modules") ?: JSONArray()
        val modules = (0 until modsArr.length()).map { mIdx ->
            val m = modsArr.getJSONObject(mIdx)
            val unitsArr = m.optJSONArray("units") ?: JSONArray()
            val units = (0 until unitsArr.length()).map { uIdx ->
                val u = unitsArr.getJSONObject(uIdx)
                UnitSummary(
                    unitId = u.getString("unit_id"),
                    unitNumber = u.optInt("unit_number", uIdx + 1),
                    titleAr = u.optString("title_ar", ""),
                    titleId = u.optString("title_id", ""),
                    bookPageStart = u.optInt("book_page_start", 1),
                    bookPageEnd = u.optInt("book_page_end", 1),
                    pageCount = u.optInt("page_count", 0),
                    exerciseCount = u.optInt("exercise_count", 0),
                    subtopics = parseSubtopics(u.optJSONArray("subtopics"))
                )
            }
            TocModule(
                moduleId = m.getString("module_id"),
                moduleNumber = m.optInt("module_number", mIdx),
                titleAr = m.optString("title_ar", ""),
                titleId = m.optString("title_id", ""),
                bookPageStart = m.optInt("book_page_start", 1),
                bookPageEnd = m.optInt("book_page_end", 1),
                unitCount = m.optInt("unit_count", units.size),
                units = units
            )
        }

        return BookToc(
            stats = BookCatalogStats(
                totalModules = statsObj.optInt("total_modules", modules.size),
                totalUnits = statsObj.optInt("total_units", modules.sumOf { it.units.size }),
                totalPages = statsObj.optInt("total_pages", statsObj.optInt("total_book_pages", 0)),
                totalExercises = statsObj.optInt("total_exercises", 0)
            ),
            modules = modules
        )
    }

    private fun parseUnit(jsonStr: String): UnitData {
        val root = JSONObject(jsonStr)
        val pagesArr = root.optJSONArray("pages") ?: JSONArray()
        val pages = (0 until pagesArr.length()).map { i ->
            val p = pagesArr.getJSONObject(i)
            BookPage(
                bookPage = p.optInt("book_page", i + 1),
                textAr = p.optString("text_ar", ""),
                textId = p.optString("text_id", "")
            )
        }

        val exArr = root.optJSONArray("exercises") ?: JSONArray()
        val exercises = (0 until exArr.length()).map { i ->
            val ex = exArr.getJSONObject(i)
            val optArArr = ex.optJSONArray("options_ar") ?: JSONArray()
            val optIdArr = ex.optJSONArray("options_id") ?: JSONArray()
            Exercise(
                id = ex.optString("id", "ex_${i + 1}"),
                questionAr = ex.optString("question_ar", ""),
                questionId = ex.optString("question_id", ""),
                optionsAr = (0 until optArArr.length()).map { optArArr.getString(it) },
                optionsId = (0 until optIdArr.length()).map { optIdArr.getString(it) },
                correctIndex = ex.optInt("correct_index", 0),
                explanationAr = ex.optString("explanation_ar", ""),
                explanationId = ex.optString("explanation_id", "")
            )
        }

        return UnitData(
            unitId = root.getString("unit_id"),
            unitNumber = root.optInt("unit_number", 1),
            moduleId = root.optString("module_id", "mod_00"),
            titleAr = root.optString("title_ar", ""),
            titleId = root.optString("title_id", ""),
            bookPageStart = root.optInt("book_page_start", 1),
            bookPageEnd = root.optInt("book_page_end", 1),
            subtopics = parseSubtopics(root.optJSONArray("subtopics")),
            pages = pages,
            exercises = exercises
        )
    }

    private fun parseSubtopics(arr: JSONArray?): List<Subtopic> {
        if (arr == null) return emptyList()
        return (0 until arr.length()).map { i ->
            val s = arr.getJSONObject(i)
            Subtopic(
                titleAr = s.optString("title_ar", ""),
                titleId = s.optString("title_id", ""),
                bookPage = s.optInt("book_page", 1)
            )
        }
    }
}
