package id.imamsyatiby.mudzakaroh.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

class AudioRepository(private val context: Context) {

    companion object {
        private const val AUDIO_CACHE_DIR = "maktabah_audio_cache"
        private const val MAX_AUDIO_BYTES = 45L * 1024L * 1024L
        private const val MAX_REDIRECTS = 6
        private val SAFE_DRIVE_ID_REGEX = Regex("^[a-zA-Z0-9_-]{10,80}$")
    }

    private val cacheRootDir: File
        get() = File(context.filesDir, AUDIO_CACHE_DIR).apply { mkdirs() }

    private fun safeAudioFile(driveFileId: String): File {
        require(SAFE_DRIVE_ID_REGEX.matches(driveFileId)) { "ID file Google Drive tidak valid" }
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

    private fun downloadUrlToFile(startUrl: String, destFile: File) {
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
                if (contentLength > MAX_AUDIO_BYTES) {
                    throw IllegalStateException("Ukuran file audio melebihi batas 45 MB")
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
                                val sample = String(buf, 0, minOf(n, 200), Charsets.UTF_8).trimStart().lowercase()
                                if (sample.startsWith("<!doctype html") || sample.startsWith("<html") || sample.startsWith("{\"ok\":false")) {
                                    throw IllegalStateException("Respons bukan file audio (periksa izin berbagi Google Drive)")
                                }
                            }
                            totalRead += n
                            if (totalRead > MAX_AUDIO_BYTES) {
                                throw IllegalStateException("Ukuran file audio melebihi batas 45 MB")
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
