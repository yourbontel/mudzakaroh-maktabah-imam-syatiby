package id.imamsyatiby.mudzakaroh.data

import android.content.Context
import id.imamsyatiby.mudzakaroh.model.AudioManifest
import id.imamsyatiby.mudzakaroh.model.AudioPackItem
import id.imamsyatiby.mudzakaroh.model.BookAudioPackConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.zip.ZipInputStream

class AudioRepository(private val context: Context) {

    companion object {
        private const val AUDIO_CACHE_DIR = "maktabah_audio_cache"
        private const val MAX_AUDIO_BYTES = 45L * 1024L * 1024L
        private const val MAX_PACK_ZIP_BYTES = 25L * 1024L * 1024L
        private const val MAX_SINGLE_TRACK_BYTES = 15L * 1024L * 1024L
        private const val MAX_REDIRECTS = 6
        private val SAFE_DRIVE_ID_REGEX = Regex("^[a-zA-Z0-9_-]{10,80}$")
        private val PACK_TRACK_NAME_REGEX = Regex("u(\\d{1,3})_s(\\d{1,3})\\.mp3$", RegexOption.IGNORE_CASE)
        private val UNIT_DIGITS_REGEX = Regex("(\\d+)")

        fun parseUnitNumber(unitId: String, fallback: Int = 0): Int {
            val n = UNIT_DIGITS_REGEX.find(unitId)?.groupValues?.getOrNull(1)?.toIntOrNull()
            return if (n != null && n >= 1) n else fallback
        }

        fun packTrackCacheKey(bookId: String, unitNumber: Int, subtopicIndex: Int): String {
            val uPad = String.format(Locale.US, "%02d", unitNumber.coerceAtLeast(1))
            val sPad = String.format(Locale.US, "%02d", (subtopicIndex + 1).coerceAtLeast(1))
            return "pack_${bookId}_u${uPad}_s${sPad}"
        }

        fun findPackForUnit(manifest: AudioManifest, bookId: String, unitNumber: Int): AudioPackItem? {
            if (bookId.isBlank() || unitNumber < 1) return null
            val bookCfg = manifest.books[bookId] ?: return null
            return bookCfg.packages.firstOrNull { unitNumber in it.unitStart..it.unitEnd }
        }
    }

    private val cacheRootDir: File
        get() = File(context.filesDir, AUDIO_CACHE_DIR).apply { mkdirs() }

    fun loadAudioManifest(): AudioManifest {
        return try {
            val raw = context.assets.open("data/audio_manifest.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
            val root = JSONObject(raw)
            val booksObj = root.optJSONObject("books") ?: JSONObject()
            val booksMap = mutableMapOf<String, BookAudioPackConfig>()
            for (bookId in booksObj.keys()) {
                val bObj = booksObj.optJSONObject(bookId) ?: continue
                val pkgsArr = bObj.optJSONArray("packages") ?: continue
                val pkgs = mutableListOf<AudioPackItem>()
                for (i in 0 until pkgsArr.length()) {
                    val pObj = pkgsArr.optJSONObject(i) ?: continue
                    val unitsArr = pObj.optJSONArray("units") ?: continue
                    if (unitsArr.length() < 2) continue
                    val uStart = unitsArr.optInt(0, 0)
                    val uEnd = unitsArr.optInt(1, 0)
                    val fid = pObj.optString("drive_file_id", "")
                    if (uStart < 1 || uEnd < uStart || !SAFE_DRIVE_ID_REGEX.matches(fid)) continue
                    pkgs.add(
                        AudioPackItem(
                            part = pObj.optInt("part", i + 1),
                            unitStart = uStart,
                            unitEnd = uEnd,
                            trackCount = pObj.optInt("track_count", 0),
                            filename = pObj.optString("filename", ""),
                            sizeBytes = pObj.optLong("size_bytes", 0L),
                            driveFileId = fid,
                            viewUrl = pObj.optString("view_url", "")
                        )
                    )
                }
                if (pkgs.isNotEmpty()) {
                    booksMap[bookId] = BookAudioPackConfig(
                        totalTracks = bObj.optInt("total_tracks", pkgs.sumOf { it.trackCount }),
                        packages = pkgs
                    )
                }
            }
            AudioManifest(
                updatedAt = root.optString("updated_at", ""),
                totalTracks = root.optInt("total_tracks", booksMap.values.sumOf { it.totalTracks }),
                driveFolderUrl = root.optString("drive_folder_url", ""),
                books = booksMap
            )
        } catch (_: Exception) {
            AudioManifest()
        }
    }

    private fun safeAudioFile(driveFileId: String): File {
        require(SAFE_DRIVE_ID_REGEX.matches(driveFileId)) { "ID file audio tidak valid" }
        val rootCanon = cacheRootDir.canonicalFile
        val target = File(cacheRootDir, "$driveFileId.audio").canonicalFile
        require(target.path.startsWith(rootCanon.path + File.separator)) {
            "Jalur cache audio tidak valid"
        }
        return target
    }

    fun getCachedFile(driveFileId: String): File? {
        if (!SAFE_DRIVE_ID_REGEX.matches(driveFileId)) return null
        val file = safeAudioFile(driveFileId)
        return if (file.exists() && file.length() > 128L) file else null
    }

    fun listCachedFileIds(): Set<String> {
        val files = cacheRootDir.listFiles() ?: return emptySet()
        return files
            .filter { it.isFile && it.name.endsWith(".audio") && it.length() > 128L }
            .map { it.name.removeSuffix(".audio") }
            .filter { SAFE_DRIVE_ID_REGEX.matches(it) }
            .toSet()
    }

    fun getCacheStats(): Pair<Int, Long> {
        val files = cacheRootDir.listFiles() ?: return 0 to 0L
        var count = 0
        var totalBytes = 0L
        files.forEach { f ->
            if (f.isFile && f.name.endsWith(".audio") && f.length() > 128L) {
                count++
                totalBytes += f.length()
            }
        }
        return count to totalBytes
    }

    suspend fun clearCache() = withContext(Dispatchers.IO) {
        cacheRootDir.listFiles()?.forEach { f ->
            runCatching { f.delete() }
        }
    }

    suspend fun getOrDownloadPackAudioFile(
        cacheKey: String,
        bookId: String,
        unitNumber: Int,
        subtopicIndex: Int,
        packDriveFileId: String
    ): Pair<File, Boolean> = withContext(Dispatchers.IO) {
        getCachedFile(cacheKey)?.let { return@withContext it to true }

        val target = safeAudioFile(cacheKey)
        // 1. Coba unduh cepat 1 track MP3 (~300 KB) dari endpoint server cPanel
        try {
            val singleUrl = SyncRepository.buildPackAudioStreamUrl(bookId, unitNumber, subtopicIndex + 1)
            downloadUrlToFile(singleUrl, target)
            return@withContext target to false
        } catch (_: Exception) {
            // Lanjut ke fallback paket ZIP langsung dari Google Drive / proxy
        }

        // 2. Fallback: unduh paket ZIP (~5 MB) lalu ekstrak seluruh track unit tersebut ke cache offline
        require(SAFE_DRIVE_ID_REGEX.matches(packDriveFileId)) { "ID paket audio tidak valid" }
        val tmpZip = File(cacheRootDir, "pack_${packDriveFileId}.zip.tmp")
        val packCandidates = listOf(
            "https://drive.usercontent.google.com/download?id=$packDriveFileId&export=download&confirm=t",
            SyncRepository.buildAudioPackZipUrl(packDriveFileId),
            "https://drive.google.com/uc?export=download&confirm=t&id=$packDriveFileId"
        )

        var lastError: Exception? = null
        var downloaded = false
        for (url in packCandidates) {
            try {
                downloadUrlToFile(url, tmpZip, maxBytes = MAX_PACK_ZIP_BYTES, expectZipMagic = true)
                downloaded = true
                break
            } catch (e: Exception) {
                lastError = e
                runCatching { tmpZip.delete() }
            }
        }

        if (!downloaded || !tmpZip.exists()) {
            throw lastError ?: IllegalStateException(
                "Gagal mengunduh paket audio dari Google Drive. Periksa koneksi internet Anda."
            )
        }

        try {
            extractAudioPackZip(tmpZip, bookId)
        } finally {
            runCatching { tmpZip.delete() }
        }

        val resolved = getCachedFile(cacheKey)
            ?: throw IllegalStateException("Track audio sub-bab tidak ditemukan di dalam paket Google Drive.")
        resolved to false
    }

    private fun extractAudioPackZip(zipFile: File, bookId: String) {
        val buf = ByteArray(16 * 1024)
        ZipInputStream(BufferedInputStream(FileInputStream(zipFile))).use { zis ->
            var entry = zis.nextEntry
            var count = 0
            while (entry != null && count < 200) {
                if (!entry.isDirectory) {
                    val m = PACK_TRACK_NAME_REGEX.find(entry.name)
                    if (m != null) {
                        val uNum = m.groupValues[1].toIntOrNull() ?: 0
                        val sNum = m.groupValues[2].toIntOrNull() ?: 0
                        if (uNum >= 1 && sNum >= 1) {
                            val key = packTrackCacheKey(bookId, uNum, sNum - 1)
                            val dest = safeAudioFile(key)
                            val tmpOut = File(cacheRootDir, "${dest.name}.tmp")
                            var written = 0L
                            var ok = true
                            try {
                                FileOutputStream(tmpOut).use { fos ->
                                    while (true) {
                                        val n = zis.read(buf)
                                        if (n < 0) break
                                        written += n
                                        if (written > MAX_SINGLE_TRACK_BYTES) {
                                            ok = false
                                            break
                                        }
                                        fos.write(buf, 0, n)
                                    }
                                }
                                if (ok && written > 128L) {
                                    if (dest.exists()) dest.delete()
                                    if (!tmpOut.renameTo(dest)) {
                                        tmpOut.copyTo(dest, overwrite = true)
                                        tmpOut.delete()
                                    }
                                    count++
                                } else {
                                    tmpOut.delete()
                                }
                            } catch (_: Exception) {
                                runCatching { tmpOut.delete() }
                            }
                        }
                    }
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }
    }

    suspend fun getOrDownloadAudioFile(driveFileId: String): Pair<File, Boolean> = withContext(Dispatchers.IO) {
        getCachedFile(driveFileId)?.let { return@withContext it to true }

        val target = safeAudioFile(driveFileId)
        val candidates = listOf(
            "https://drive.usercontent.google.com/download?id=$driveFileId&export=download&confirm=t",
            SyncRepository.buildAudioStreamUrl(driveFileId),
            "https://drive.google.com/uc?export=download&confirm=t&id=$driveFileId"
        )

        var lastError: Exception? = null
        for (candidate in candidates) {
            try {
                downloadUrlToFile(candidate, target)
                return@withContext target to false
            } catch (e: Exception) {
                lastError = e
            }
        }
        throw lastError ?: IllegalStateException(
            "Gagal mengunduh audio dari Google Drive. Pastikan koneksi aktif dan izin file diset publik (Anyone with the link - Viewer)."
        )
    }

    private fun downloadUrlToFile(
        startUrl: String,
        destFile: File,
        maxBytes: Long = MAX_AUDIO_BYTES,
        expectZipMagic: Boolean = false
    ) {
        var currentUrl = startUrl
        var redirects = 0
        while (redirects <= MAX_REDIRECTS) {
            require(BookRepository.isAllowedHttpsUrl(currentUrl)) {
                "URL audio tidak diizinkan"
            }
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 45000
                requestMethod = "GET"
                setRequestProperty("User-Agent", "MudzakarohAndroid/2.1")
                setRequestProperty("Accept", "audio/*,application/octet-stream;q=0.9,*/*;q=0.5")
            }
            try {
                val code = conn.responseCode
                if (code in listOf(301, 302, 303, 307, 308)) {
                    val loc = conn.getHeaderField("Location")
                        ?: throw IllegalStateException("Redirect audio tanpa tujuan")
                    currentUrl = URL(URL(currentUrl), loc).toString()
                    redirects++
                    continue
                }
                if (code !in 200..299) {
                    throw IllegalStateException("HTTP $code saat mengambil audio")
                }
                val contentType = (conn.contentType ?: "").lowercase()
                if (contentType.contains("text/html") || contentType.contains("application/json")) {
                    throw IllegalStateException("File Google Drive belum diset publik (Anyone with the link - Viewer)")
                }
                val contentLength = conn.contentLengthLong
                if (contentLength > maxBytes) {
                    throw IllegalStateException("Ukuran file audio melebihi batas maksimum")
                }

                val tmpFile = File(cacheRootDir, "${destFile.name}.tmp")
                var totalRead = 0L
                BufferedInputStream(conn.inputStream).use { input ->
                    FileOutputStream(tmpFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        var firstChunk = true
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            if (n == 0) continue
                            if (firstChunk) {
                                firstChunk = false
                                if (expectZipMagic) {
                                    val isZip = n >= 4 &&
                                        buf[0] == 0x50.toByte() &&
                                        buf[1] == 0x4B.toByte() &&
                                        buf[2] == 0x03.toByte() &&
                                        buf[3] == 0x04.toByte()
                                    if (!isZip) {
                                        throw IllegalStateException("Respons bukan paket ZIP audio yang valid")
                                    }
                                } else {
                                    val sample = String(buf, 0, minOf(n, 200), Charsets.UTF_8).trimStart().lowercase()
                                    if (sample.startsWith("<!doctype html") || sample.startsWith("<html") || sample.startsWith("{\"ok\":false")) {
                                        throw IllegalStateException("Respons bukan file audio (periksa izin berbagi Google Drive)")
                                    }
                                }
                            }
                            totalRead += n
                            if (totalRead > maxBytes) {
                                throw IllegalStateException("Ukuran file audio melebihi batas maksimum")
                            }
                            output.write(buf, 0, n)
                        }
                    }
                }
                if (totalRead <= 128L) {
                    tmpFile.delete()
                    throw IllegalStateException("File audio kosong atau rusak")
                }
                if (destFile.exists()) destFile.delete()
                if (!tmpFile.renameTo(destFile)) {
                    tmpFile.copyTo(destFile, overwrite = true)
                    tmpFile.delete()
                }
                return
            } catch (e: Exception) {
                File(cacheRootDir, "${destFile.name}.tmp").delete()
                throw e
            } finally {
                conn.disconnect()
            }
        }
        throw IllegalStateException("Terlalu banyak redirect saat mengambil audio Google Drive")
    }
}
