package id.imamsyatiby.mudzakaroh.viewmodel

import android.app.Application
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import id.imamsyatiby.mudzakaroh.BuildConfig
import id.imamsyatiby.mudzakaroh.data.ApiException
import id.imamsyatiby.mudzakaroh.data.AudioRepository
import id.imamsyatiby.mudzakaroh.data.BookRepository
import id.imamsyatiby.mudzakaroh.data.SecureTokenStorage
import id.imamsyatiby.mudzakaroh.data.SyncRepository
import id.imamsyatiby.mudzakaroh.model.*
import id.imamsyatiby.mudzakaroh.util.ArabicFormatter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class BookProgressStats(
    val completed: Int,
    val totalUnits: Int,
    val totalEx: Int,
    val answered: Int,
    val correct: Int
)

data class MainUiState(
    val isInitializing: Boolean = true,
    val loadError: String = "",
    val catalog: LibraryCatalog? = null,
    val booksData: Map<String, BookData> = emptyMap(),
    val downloadedBooks: Set<String> = emptySet(),
    val installedBookMeta: Map<String, InstalledBookMeta> = emptyMap(),
    val downloadingBookId: String? = null,
    val downloadProgress: Int = 0,
    val downloadError: String = "",
    val currentUser: UserAccount? = null,
    val authToken: String = "",
    val lastSyncedUsername: String = "",
    val authLoading: Boolean = false,
    val loginError: String = "",
    val showAdminModal: Boolean = false,
    val adminPinError: String = "",
    val showChangeAdminPinDialog: Boolean = false,
    val changePinLoading: Boolean = false,
    val changePinError: String = "",
    val screen: AppScreen = AppScreen.LIBRARY,
    val selectedCategory: String = "Semua",
    val libSearch: String = "",
    val tocSearch: String = "",
    val currentBookId: String = "ushul_fiqh_sulami",
    val currentUnitId: String = "unit_01",
    val currentPageIdx: Int = 0,
    val selectedSubtopicIdx: Int? = null,
    val expandedModules: Set<String> = setOf("mod_00"),
    val appTheme: AppTheme = AppTheme.CREAM,
    val readerMode: ReaderMode = ReaderMode.BILINGUAL,
    val arabicFontSize: Int = 22,
    val arabicFont: ArabicFontChoice = ArabicFontChoice.NASKH,
    val showHarakat: Boolean = true,
    val translateAllQuiz: Boolean = false,
    val translatedQuestions: Map<String, Boolean> = emptyMap(),
    val completedUnits: Set<String> = emptySet(),
    val quizAnswers: Map<String, Map<Int, Int>> = emptyMap(),
    val bookmarks: Map<String, BookmarkItem> = emptyMap(),
    val flaggedQuestions: Map<String, FlaggedQuestionItem> = emptyMap(),
    val accessConfig: AccessConfig = AccessConfig(),
    val audioManifest: AudioManifest = AudioManifest(),
    val audioPlayerState: AudioPlayerState = AudioPlayerState(),
    val cachedAudioIds: Set<String> = emptySet(),
    val audioCacheCount: Int = 0,
    val audioCacheBytes: Long = 0L,
    val bulkAudioMessage: String = "",
    val kajianSelectionKind: KajianMarkerKind? = null,
    val pendingScrollSentence: PendingScrollSentence? = null,
    val leaderboard: List<LeaderboardEntry> = emptyList(),
    val leaderboardLoading: Boolean = false,
    val leaderboardError: String = "",
    val leaderboardBookFilter: String = "all",
    val adminUsers: List<AdminManagedUser> = emptyList(),
    val adminUsersLoading: Boolean = false,
    val adminUsersError: String = "",
    val resetPasswordLoading: Boolean = false,
    val resetPasswordMessage: String = "",
    val syncStatus: SyncStatus = SyncStatus.OFFLINE,
    val syncPending: Boolean = false,
    val lastSyncAt: String = "",
    val syncMessage: String = "",
    val autoUpdateEnabled: Boolean = true,
    val appVersion: String = BuildConfig.VERSION_NAME,
    val remoteVersion: VersionManifest? = null,
    val updateStatus: UpdateStatus = UpdateStatus.IDLE,
    val updateProgress: Int = 0,
    val updateMessage: String = ""
)

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val bookRepo = BookRepository(application)
    private val audioRepo = AudioRepository(application)
    private val syncRepo = SyncRepository()
    private val prefs = application.getSharedPreferences("mudzakaroh_native_state_v1", Context.MODE_PRIVATE)
    private val tokenStorage = SecureTokenStorage(application)

    private val _uiState = MutableStateFlow(loadInitialState())
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    private var syncDebounceJob: Job? = null
    private var accessPushInFlight: Boolean = false
    private var lastAccessRefreshAtMs: Long = 0L

    private var mediaPlayer: MediaPlayer? = null
    private var audioLoadJob: Job? = null
    private var audioProgressJob: Job? = null
    private val audioManager = application.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    private var audioFocusRequest: AudioFocusRequest? = null
    private val audioFocusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS,
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                val mp = mediaPlayer
                if (mp != null && runCatching { mp.isPlaying }.getOrDefault(false)) {
                    runCatching { mp.pause() }
                    audioProgressJob?.cancel()
                    _uiState.update {
                        it.copy(audioPlayerState = it.audioPlayerState.copy(status = AudioPlaybackStatus.PAUSED))
                    }
                }
            }
        }
    }

    private fun requestPlaybackAudioFocus(): Boolean {
        val am = audioManager ?: return true
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val attrs = AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .build()
            val req = audioFocusRequest ?: AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setOnAudioFocusChangeListener(audioFocusChangeListener)
                .build()
                .also { audioFocusRequest = it }
            am.requestAudioFocus(req) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(
                audioFocusChangeListener,
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN
            ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        }
    }

    private fun abandonPlaybackAudioFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { runCatching { am.abandonAudioFocusRequest(it) } }
        } else {
            @Suppress("DEPRECATION")
            runCatching { am.abandonAudioFocus(audioFocusChangeListener) }
        }
    }

    init {
        initialize()
    }

    override fun onCleared() {
        super.onCleared()
        releaseMediaPlayer()
    }

    private fun initialize() {
        viewModelScope.launch {
            try {
                val catalog = bookRepo.loadCatalog(preferNetwork = true)
                val downloaded = bookRepo.listDownloadedBookIds()
                val loadedMap = mutableMapOf<String, BookData>()
                val installedMetaMap = mutableMapOf<String, InstalledBookMeta>()
                downloaded.forEach { bookId ->
                    bookRepo.loadOfflineBook(bookId)?.let {
                        loadedMap[bookId] = it
                        installedMetaMap[bookId] = bookRepo.getInstalledBookMeta(bookId)
                    }
                }
                withContext(Dispatchers.IO) { audioRepo.cleanupLegacyCaches() }
                val manifest = withContext(Dispatchers.IO) { audioRepo.loadAudioManifest(preferNetwork = true) }
                val (cachedCount, cachedBytes) = withContext(Dispatchers.IO) { audioRepo.getCacheStats() }
                val cachedIds = withContext(Dispatchers.IO) { audioRepo.listCachedFileIds() }

                _uiState.update { cur ->
                    val defaultBook = if (catalog.books.any { it.bookId == cur.currentBookId }) {
                        cur.currentBookId
                    } else {
                        catalog.books.firstOrNull()?.bookId ?: cur.currentBookId
                    }
                    cur.copy(
                        isInitializing = false,
                        loadError = "",
                        catalog = catalog,
                        downloadedBooks = loadedMap.keys,
                        booksData = loadedMap,
                        installedBookMeta = installedMetaMap,
                        currentBookId = defaultBook,
                        audioManifest = manifest,
                        cachedAudioIds = cachedIds,
                        audioCacheCount = cachedCount,
                        audioCacheBytes = cachedBytes
                    )
                }

                // Otomatis mutakhirkan data kitab offline lama (mis. v2.2/v2.1 -> v2.4/v2.3) dari paket terbaru
                val outdatedBooks = catalog.books.filter { book ->
                    loadedMap.containsKey(book.bookId) && hasBookDataUpdate(book)
                }
                if (outdatedBooks.isNotEmpty()) {
                    viewModelScope.launch {
                        outdatedBooks.forEach { meta ->
                            runCatching {
                                val refreshed = bookRepo.downloadAndExtractBook(meta) {}
                                val newMeta = InstalledBookMeta(
                                    filename = meta.pkg.filename,
                                    sizeKb = meta.pkg.sizeKb,
                                    dataVersion = meta.pkg.dataVersion
                                )
                                _uiState.update { cur ->
                                    cur.copy(
                                        booksData = cur.booksData + (meta.bookId to refreshed),
                                        downloadedBooks = cur.downloadedBooks + meta.bookId,
                                        installedBookMeta = cur.installedBookMeta + (meta.bookId to newMeta)
                                    )
                                }
                            }
                        }
                    }
                }

                val st = _uiState.value
                if (st.currentUser != null && st.authToken.isNotBlank()) {
                    syncProgressNow(forcePull = true)
                } else {
                    try {
                        val cfg = syncRepo.getAccessConfig()
                        _uiState.update { it.copy(accessConfig = cfg) }
                        persistState()
                    } catch (_: Exception) {
                    }
                }

                if (_uiState.value.autoUpdateEnabled) {
                    checkForAppUpdate(silent = true)
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isInitializing = false,
                        loadError = e.message ?: "Gagal memuat perpustakaan"
                    )
                }
            }
        }
    }

    fun uKey(bookId: String, unitId: String): String = "$bookId::$unitId"
    fun subtopicAudioKey(bookId: String, unitId: String, subtopicIndex: Int): String = "$bookId::$unitId::$subtopicIndex"
    fun bmKey(bookId: String, unitId: String, bookPage: Int): String = "$bookId::$unitId::$bookPage"
    fun fKey(bookId: String, unitId: String, exId: String): String = "$bookId::$unitId::$exId"

    fun isBookLocked(bookId: String): Boolean {
        val st = _uiState.value
        if (st.currentUser?.isAdmin == true) return false
        return st.accessConfig.lockedBooks.contains(bookId)
    }

    fun isMaterialLocked(bookId: String, unitId: String): Boolean {
        val st = _uiState.value
        if (st.currentUser?.isAdmin == true) return false
        return st.accessConfig.lockedBooks.contains(bookId) ||
            st.accessConfig.lockedMaterials.contains(uKey(bookId, unitId))
    }

    fun isQuizLocked(bookId: String, unitId: String): Boolean {
        val st = _uiState.value
        if (st.currentUser?.isAdmin == true) return false
        return st.accessConfig.lockedBooks.contains(bookId) ||
            st.accessConfig.lockedQuizzes.contains(uKey(bookId, unitId))
    }

    fun getUnitQuizStats(bookId: String, unitId: String): Triple<Int, Int, Int> {
        val st = _uiState.value
        val unit = st.booksData[bookId]?.units?.get(unitId) ?: return Triple(0, 0, 0)
        val ans = st.quizAnswers[uKey(bookId, unitId)].orEmpty()
        val total = unit.exercises.size
        var answered = 0
        var correct = 0
        unit.exercises.forEachIndexed { idx, ex ->
            val chosen = ans[idx]
            if (chosen != null) {
                answered++
                if (chosen == ex.correctIndex) correct++
            }
        }
        return Triple(total, answered, correct)
    }

    fun getBookStats(bookId: String): BookProgressStats {
        val st = _uiState.value
        val meta = st.catalog?.books?.find { it.bookId == bookId }
        val bd = st.booksData[bookId]
        if (bd == null) {
            val completed = st.completedUnits.count { it.startsWith("$bookId::") }
            return BookProgressStats(
                completed = completed,
                totalUnits = meta?.stats?.totalUnits ?: 0,
                totalEx = meta?.stats?.totalExercises ?: 0,
                answered = 0,
                correct = 0
            )
        }
        var completed = 0
        var totalEx = 0
        var answered = 0
        var correct = 0
        bd.units.keys.forEach { uid ->
            if (st.completedUnits.contains(uKey(bookId, uid))) completed++
            val (t, a, c) = getUnitQuizStats(bookId, uid)
            totalEx += t
            answered += a
            correct += c
        }
        return BookProgressStats(completed, bd.units.size, totalEx, answered, correct)
    }

    fun getAllBooksStats(): BookProgressStats {
        val books = _uiState.value.catalog?.books.orEmpty()
        var completed = 0
        var totalUnits = 0
        var totalEx = 0
        var answered = 0
        var correct = 0
        books.forEach { b ->
            val s = getBookStats(b.bookId)
            completed += s.completed
            totalUnits += s.totalUnits
            totalEx += s.totalEx
            answered += s.answered
            correct += s.correct
        }
        return BookProgressStats(completed, totalUnits, totalEx, answered, correct)
    }

    fun buildScoreSummary(): ScoreSummaryPayload {
        val st = _uiState.value
        val books = mutableMapOf<String, ScoreBookSummary>()
        var totalCorrect = 0
        var totalAnswered = 0
        var totalQuestions = 0
        var completedUnits = 0

        st.catalog?.books.orEmpty().forEach { meta ->
            val bd = st.booksData[meta.bookId]
            var bCorrect = 0
            var bAnswered = 0
            var bCompleted = 0
            val bTotalQ = bd?.units?.values?.sumOf { it.exercises.size } ?: meta.stats.totalExercises
            val unitScores = mutableMapOf<String, ScoreUnitSummary>()

            if (bd != null) {
                bd.units.values.forEach { u ->
                    if (st.completedUnits.contains(uKey(meta.bookId, u.unitId))) {
                        bCompleted++
                    }
                    val (uTotal, uAns, uCor) = getUnitQuizStats(meta.bookId, u.unitId)
                    bCorrect += uCor
                    bAnswered += uAns
                    if (uAns > 0) {
                        unitScores[u.unitId] = ScoreUnitSummary(
                            unitNumber = u.unitNumber,
                            unitTitle = u.titleId,
                            correct = uCor,
                            answered = uAns,
                            total = uTotal,
                            score = Math.round((uCor * 100.0) / uAns).toInt()
                        )
                    }
                }
            } else {
                bCompleted = st.completedUnits.count { it.startsWith("${meta.bookId}::") }
            }

            totalCorrect += bCorrect
            totalAnswered += bAnswered
            totalQuestions += bTotalQ
            completedUnits += bCompleted

            if (bAnswered > 0 || bCompleted > 0) {
                books[meta.bookId] = ScoreBookSummary(
                    bookTitle = meta.titleId,
                    category = meta.category,
                    correct = bCorrect,
                    answered = bAnswered,
                    totalQuestions = bTotalQ,
                    score = if (bAnswered > 0) Math.round((bCorrect * 100.0) / bAnswered).toInt() else 0,
                    completedUnits = bCompleted,
                    units = unitScores
                )
            }
        }

        return ScoreSummaryPayload(
            totalCorrect = totalCorrect,
            totalAnswered = totalAnswered,
            totalQuestions = totalQuestions,
            score = if (totalAnswered > 0) Math.round((totalCorrect * 100.0) / totalAnswered).toInt() else 0,
            completedUnits = completedUnits,
            books = books
        )
    }

    fun setTheme(theme: AppTheme) {
        _uiState.update { it.copy(appTheme = theme) }
        persistState()
    }

    fun setSelectedCategory(category: String) {
        _uiState.update { it.copy(selectedCategory = category) }
    }

    fun setLibSearch(q: String) {
        _uiState.update { it.copy(libSearch = q) }
    }

    fun setTocSearch(q: String) {
        _uiState.update { it.copy(tocSearch = q) }
    }

    fun clearDownloadError() {
        _uiState.update { it.copy(downloadError = "") }
    }

    fun switchScreen(screen: AppScreen) {
        val st = _uiState.value
        val resolved = if (screen == AppScreen.TOC && !st.booksData.containsKey(st.currentBookId)) {
            AppScreen.LIBRARY
        } else {
            screen
        }
        _uiState.update { it.copy(screen = resolved, kajianSelectionKind = null) }
        if (resolved in setOf(AppScreen.LIBRARY, AppScreen.TOC, AppScreen.PROGRESS)) {
            refreshAccessConfig()
        }
        if (resolved == AppScreen.PROGRESS) {
            refreshAudioCacheStats()
            loadLeaderboard()
            if (st.currentUser?.isAdmin == true) {
                loadAdminUsers()
            }
        }
    }

    fun handleHardwareBack(): Boolean {
        val st = _uiState.value
        if (st.showAdminModal) {
            closeAdminModal()
            return true
        }
        if (st.screen == AppScreen.READER && st.kajianSelectionKind != null) {
            cancelKajianSelection()
            return true
        }
        if (st.currentUser == null) return false
        return when (st.screen) {
            AppScreen.READER, AppScreen.QUIZ -> {
                switchScreen(AppScreen.TOC)
                true
            }
            AppScreen.TOC, AppScreen.PROGRESS -> {
                switchScreen(AppScreen.LIBRARY)
                true
            }
            AppScreen.LIBRARY -> false
        }
    }

    fun hasBookDataUpdate(book: BookMeta): Boolean {
        val st = _uiState.value
        if (!st.downloadedBooks.contains(book.bookId)) return false
        val installed = st.installedBookMeta[book.bookId] ?: return true
        if (installed.filename.isBlank()) return true
        if (installed.filename != book.pkg.filename) return true
        if (book.pkg.dataVersion.isNotBlank() && installed.dataVersion != book.pkg.dataVersion) return true
        if (book.pkg.sizeKb > 0 && installed.sizeKb > 0 && installed.sizeKb != book.pkg.sizeKb) return true
        return false
    }

    fun updateBookData(bookId: String) {
        if (isBookLocked(bookId)) return
        val st = _uiState.value
        val meta = st.catalog?.books?.find { it.bookId == bookId } ?: return
        if (st.downloadingBookId != null) return

        viewModelScope.launch {
            _uiState.update {
                it.copy(downloadingBookId = bookId, downloadProgress = 5, downloadError = "")
            }
            try {
                val data = bookRepo.downloadAndExtractBook(meta) { pct ->
                    _uiState.update { cur -> cur.copy(downloadProgress = pct) }
                }
                val newMeta = InstalledBookMeta(
                    filename = meta.pkg.filename,
                    sizeKb = meta.pkg.sizeKb,
                    dataVersion = meta.pkg.dataVersion
                )
                _uiState.update { cur ->
                    cur.copy(
                        booksData = cur.booksData + (bookId to data),
                        downloadedBooks = cur.downloadedBooks + bookId,
                        installedBookMeta = cur.installedBookMeta + (bookId to newMeta),
                        downloadingBookId = null,
                        downloadProgress = 0
                    )
                }
                persistState()
                Toast.makeText(getApplication(), "Data kitab ${meta.titleId} berhasil diperbarui.", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                _uiState.update { cur ->
                    cur.copy(
                        downloadingBookId = null,
                        downloadProgress = 0,
                        downloadError = "Gagal memperbarui ${meta.titleId}: ${e.message}"
                    )
                }
            }
        }
    }

    fun openBook(bookId: String) {
        if (isBookLocked(bookId)) return
        val st = _uiState.value
        val meta = st.catalog?.books?.find { it.bookId == bookId } ?: return

        // On-demand download: extract .zip & store offline, STAY on Library screen
        if (!st.downloadedBooks.contains(bookId)) {
            if (st.downloadingBookId != null) return
            viewModelScope.launch {
                _uiState.update {
                    it.copy(downloadingBookId = bookId, downloadProgress = 5, downloadError = "")
                }
                try {
                    val data = bookRepo.downloadAndExtractBook(meta) { pct ->
                        _uiState.update { cur -> cur.copy(downloadProgress = pct) }
                    }
                    val newMeta = InstalledBookMeta(
                        filename = meta.pkg.filename,
                        sizeKb = meta.pkg.sizeKb,
                        dataVersion = meta.pkg.dataVersion
                    )
                    _uiState.update { cur ->
                        cur.copy(
                            booksData = cur.booksData + (bookId to data),
                            downloadedBooks = cur.downloadedBooks + bookId,
                            installedBookMeta = cur.installedBookMeta + (bookId to newMeta),
                            downloadingBookId = null,
                            downloadProgress = 0
                        )
                    }
                    persistState()
                } catch (e: Exception) {
                    _uiState.update { cur ->
                        cur.copy(
                            downloadingBookId = null,
                            downloadProgress = 0,
                            downloadError = "Gagal mengunduh ${meta.titleId}: ${e.message}"
                        )
                    }
                }
            }
            return
        }

        // Open already downloaded book into TOC
        viewModelScope.launch {
            val existing = _uiState.value.booksData[bookId] ?: bookRepo.loadOfflineBook(bookId)
            if (existing == null) {
                _uiState.update { it.copy(downloadedBooks = it.downloadedBooks - bookId) }
                persistState()
                openBook(bookId)
                return@launch
            }
            _uiState.update { cur ->
                val validUnit = if (existing.units.containsKey(cur.currentUnitId)) {
                    cur.currentUnitId
                } else {
                    existing.units.keys.sorted().firstOrNull() ?: "unit_01"
                }
                val firstMod = existing.toc.modules.firstOrNull()?.moduleId ?: "mod_00"
                cur.copy(
                    booksData = cur.booksData + (bookId to existing),
                    currentBookId = bookId,
                    currentUnitId = validUnit,
                    currentPageIdx = if (validUnit == cur.currentUnitId) cur.currentPageIdx else 0,
                    expandedModules = setOf(firstMod),
                    tocSearch = "",
                    screen = AppScreen.TOC
                )
            }
            persistState()
            refreshAccessConfig(force = true)
        }
    }

    fun removeOfflineBook(bookId: String) {
        viewModelScope.launch {
            bookRepo.deleteOfflineBook(bookId)
            _uiState.update { cur ->
                cur.copy(
                    downloadedBooks = cur.downloadedBooks - bookId,
                    booksData = cur.booksData - bookId,
                    installedBookMeta = cur.installedBookMeta - bookId,
                    screen = if (cur.currentBookId == bookId && cur.screen != AppScreen.LIBRARY) AppScreen.LIBRARY else cur.screen
                )
            }
            persistState()
        }
    }

    fun toggleModule(modId: String) {
        _uiState.update { cur ->
            val next = cur.expandedModules.toMutableSet()
            if (!next.add(modId)) next.remove(modId)
            cur.copy(expandedModules = next)
        }
    }

    fun openUnitReader(unitId: String, pageIdx: Int = 0) {
        val st = _uiState.value
        if (isMaterialLocked(st.currentBookId, unitId)) return
        val unit = st.booksData[st.currentBookId]?.units?.get(unitId)
        val maxIdx = (unit?.pages?.size ?: 1) - 1
        _uiState.update {
            it.copy(
                currentUnitId = unitId,
                currentPageIdx = pageIdx.coerceIn(0, maxIdx.coerceAtLeast(0)),
                selectedSubtopicIdx = null,
                kajianSelectionKind = null,
                pendingScrollSentence = null,
                screen = AppScreen.READER
            )
        }
        persistState()
    }

    fun openUnitQuiz(unitId: String) {
        val st = _uiState.value
        if (isQuizLocked(st.currentBookId, unitId)) return
        _uiState.update {
            it.copy(
                currentUnitId = unitId,
                kajianSelectionKind = null,
                screen = AppScreen.QUIZ
            )
        }
        persistState()
    }

    fun openBookmark(bm: BookmarkItem) {
        if (isMaterialLocked(bm.bookId, bm.unitId)) return
        viewModelScope.launch {
            val st = _uiState.value
            val bd = st.booksData[bm.bookId] ?: bookRepo.loadOfflineBook(bm.bookId)
            if (bd == null) {
                switchScreen(AppScreen.LIBRARY)
                openBook(bm.bookId)
                return@launch
            }
            _uiState.update { cur ->
                cur.copy(
                    booksData = cur.booksData + (bm.bookId to bd),
                    downloadedBooks = cur.downloadedBooks + bm.bookId,
                    currentBookId = bm.bookId,
                    currentUnitId = bm.unitId,
                    currentPageIdx = bm.pageIdx.coerceAtLeast(0),
                    selectedSubtopicIdx = null,
                    screen = AppScreen.READER
                )
            }
            persistState()
        }
    }

    fun jumpToFlaggedQuestion(item: FlaggedQuestionItem) {
        if (isQuizLocked(item.bookId, item.unitId)) return
        viewModelScope.launch {
            val st = _uiState.value
            val bd = st.booksData[item.bookId] ?: bookRepo.loadOfflineBook(item.bookId)
            if (bd == null) {
                switchScreen(AppScreen.LIBRARY)
                openBook(item.bookId)
                return@launch
            }
            _uiState.update { cur ->
                cur.copy(
                    booksData = cur.booksData + (item.bookId to bd),
                    downloadedBooks = cur.downloadedBooks + item.bookId,
                    currentBookId = item.bookId,
                    currentUnitId = item.unitId,
                    screen = AppScreen.QUIZ
                )
            }
            persistState()
        }
    }

    fun jumpToBookPage(bookPage: Int, subtopicIdx: Int? = null) {
        val st = _uiState.value
        val unit = st.booksData[st.currentBookId]?.units?.get(st.currentUnitId) ?: return
        val idx = unit.pages.indexOfFirst { it.bookPage >= bookPage }
        if (idx >= 0) {
            _uiState.update {
                it.copy(
                    currentPageIdx = idx,
                    selectedSubtopicIdx = subtopicIdx,
                    kajianSelectionKind = null,
                    pendingScrollSentence = null
                )
            }
            persistState()
        }
    }

    fun selectSubtopicIdx(subtopicIdx: Int) {
        _uiState.update { it.copy(selectedSubtopicIdx = subtopicIdx) }
    }

    fun changePage(delta: Int) {
        val st = _uiState.value
        val unit = st.booksData[st.currentBookId]?.units?.get(st.currentUnitId) ?: return
        val next = st.currentPageIdx + delta
        if (next in unit.pages.indices) {
            _uiState.update {
                it.copy(
                    currentPageIdx = next,
                    selectedSubtopicIdx = null,
                    kajianSelectionKind = null,
                    pendingScrollSentence = null
                )
            }
            persistState()
        }
    }

    fun setReaderMode(mode: ReaderMode) {
        _uiState.update { it.copy(readerMode = mode) }
        persistState()
    }

    fun adjustFontSize(delta: Int) {
        _uiState.update { cur ->
            cur.copy(arabicFontSize = (cur.arabicFontSize + delta).coerceIn(17, 30))
        }
        persistState()
    }

    fun setArabicFont(font: ArabicFontChoice) {
        _uiState.update { it.copy(arabicFont = font) }
        persistState()
    }

    fun toggleHarakat() {
        _uiState.update { it.copy(showHarakat = !it.showHarakat) }
        persistState()
    }

    fun togglePageBookmark() {
        val st = _uiState.value
        val meta = st.catalog?.books?.find { it.bookId == st.currentBookId } ?: return
        val unit = st.booksData[st.currentBookId]?.units?.get(st.currentUnitId) ?: return
        val page = unit.pages.getOrNull(st.currentPageIdx) ?: return
        val key = bmKey(st.currentBookId, unit.unitId, page.bookPage)
        val next = st.bookmarks.toMutableMap()
        if (next.containsKey(key)) {
            next.remove(key)
        } else {
            next[key] = BookmarkItem(
                bookId = st.currentBookId,
                unitId = unit.unitId,
                pageIdx = st.currentPageIdx,
                bookPage = page.bookPage,
                unitNumber = unit.unitNumber,
                unitTitle = unit.titleId,
                bookTitle = meta.titleId,
                category = meta.category,
                savedAt = todayIso()
            )
        }
        _uiState.update { it.copy(bookmarks = next) }
        scheduleCloudSync()
    }

    fun removeBookmark(key: String) {
        _uiState.update { cur -> cur.copy(bookmarks = cur.bookmarks - key) }
        scheduleCloudSync()
    }

    fun toggleUnitComplete(unitId: String) {
        val st = _uiState.value
        val key = uKey(st.currentBookId, unitId)
        val next = st.completedUnits.toMutableSet()
        if (!next.add(key)) next.remove(key)
        _uiState.update { it.copy(completedUnits = next) }
        scheduleCloudSync()
    }

    fun answerQuiz(unitId: String, exIdx: Int, optIdx: Int) {
        val st = _uiState.value
        val key = uKey(st.currentBookId, unitId)
        val existingUnitAns = st.quizAnswers[key].orEmpty()
        if (existingUnitAns.containsKey(exIdx)) return
        val updatedUnitAns = existingUnitAns + (exIdx to optIdx)
        _uiState.update { cur -> cur.copy(quizAnswers = cur.quizAnswers + (key to updatedUnitAns)) }
        scheduleCloudSync()
    }

    fun toggleQuestionTranslation(unitId: String, exIdx: Int) {
        val st = _uiState.value
        val key = "${st.currentBookId}::${unitId}_$exIdx"
        val currentShown = if (st.translateAllQuiz) st.translatedQuestions[key] != false else st.translatedQuestions[key] == true
        _uiState.update { cur ->
            cur.copy(translatedQuestions = cur.translatedQuestions + (key to !currentShown))
        }
    }

    fun toggleTranslateAll() {
        _uiState.update { cur ->
            cur.copy(translateAllQuiz = !cur.translateAllQuiz, translatedQuestions = emptyMap())
        }
        persistState()
    }

    fun resetUnitQuiz(unitId: String) {
        val key = uKey(_uiState.value.currentBookId, unitId)
        _uiState.update { cur -> cur.copy(quizAnswers = cur.quizAnswers - key) }
        scheduleCloudSync()
    }

    fun getNextUnitId(unitId: String): String? {
        val st = _uiState.value
        val ids = st.booksData[st.currentBookId]?.units?.keys?.sorted() ?: return null
        val idx = ids.indexOf(unitId)
        return if (idx >= 0 && idx < ids.size - 1) ids[idx + 1] else null
    }

    fun saveQuestionFlag(bookId: String, unitId: String, exId: String, exIdx: Int, reason: String, note: String) {
        val key = fKey(bookId, unitId, exId)
        val item = FlaggedQuestionItem(
            bookId = bookId,
            unitId = unitId,
            exId = exId,
            exIdx = exIdx,
            reason = reason,
            note = note.trim(),
            createdAt = todayIso()
        )
        _uiState.update { cur -> cur.copy(flaggedQuestions = cur.flaggedQuestions + (key to item)) }
        scheduleCloudSync()
    }

    fun removeQuestionFlag(key: String) {
        _uiState.update { cur -> cur.copy(flaggedQuestions = cur.flaggedQuestions - key) }
        scheduleCloudSync()
    }

    fun buildFlaggedReportText(): String {
        val st = _uiState.value
        val lines = mutableListOf("Laporan Koreksi Soal — Mudzakaroh Maktabah Imam Syatiby", "")
        st.flaggedQuestions.values.forEachIndexed { idx, it ->
            val bm = st.catalog?.books?.find { b -> b.bookId == it.bookId }
            val u = st.booksData[it.bookId]?.units?.get(it.unitId)
            val bTitle = bm?.titleId ?: it.bookId
            val uLabel = if (u != null) "Unit ${u.unitNumber}" else it.unitId
            val notePart = if (it.note.isNotBlank()) " — ${it.note}" else ""
            lines.add("${idx + 1}. [$bTitle • $uLabel • Soal #${it.exIdx + 1} (${it.exId})] ${it.reason}$notePart")
        }
        return lines.joinToString("\n")
    }

    fun buildAccessConfigJson(): String {
        val cfg = _uiState.value.accessConfig
        return JSONObject().apply {
            put("updated_at", todayIso())
            put("locked_books", JSONArray(cfg.lockedBooks.toList()))
            put("locked_materials", JSONArray(cfg.lockedMaterials.toList()))
            put("locked_quizzes", JSONArray(cfg.lockedQuizzes.toList()))
            put("kajian_markers", SyncRepository.kajianMarkersToJson(cfg.kajianMarkers))
            put("subtopic_audios", SyncRepository.subtopicAudiosToJson(cfg.subtopicAudios))
        }.toString(2)
    }

    fun loginStudent(usernameInput: String, passwordInput: String) {
        if (_uiState.value.authLoading) return
        val uname = usernameInput.trim().lowercase()
        val pass = passwordInput.trim()

        if (uname.isBlank() || pass.isBlank()) {
            _uiState.update { it.copy(loginError = "Masukkan username/email dan kata sandi.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(authLoading = true, loginError = "") }
            try {
                val res = syncRepo.login(uname, pass)
                val shouldPush = applyCloudAuthSuccess(res)
                if (shouldPush) syncProgressNow(forcePull = false)
            } catch (e: ApiException) {
                _uiState.update { it.copy(authLoading = false, loginError = e.message) }
            } catch (_: Exception) {
                _uiState.update {
                    it.copy(
                        authLoading = false,
                        loginError = "Login wajib online. Periksa koneksi internet Anda ke server."
                    )
                }
            }
        }
    }

    fun registerStudent(nameInput: String, usernameInput: String, classInput: String, passwordInput: String) {
        if (_uiState.value.authLoading) return
        val name = nameInput.trim()
        val uname = usernameInput.trim().lowercase()
        val cls = classInput.trim().ifBlank { "Pelajar Umum" }
        val pass = passwordInput.trim()

        if (name.isBlank() || uname.isBlank() || pass.isBlank()) {
            _uiState.update { it.copy(loginError = "Nama lengkap, username/email, dan kata sandi wajib diisi.") }
            return
        }
        if (pass.length < 8 || pass.length > 128) {
            _uiState.update { it.copy(loginError = "Kata sandi harus terdiri dari 8–128 karakter.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(authLoading = true, loginError = "") }
            try {
                val res = syncRepo.register(name, uname, cls, pass)
                applyCloudAuthSuccess(res)
            } catch (e: ApiException) {
                _uiState.update { it.copy(authLoading = false, loginError = e.message) }
            } catch (_: Exception) {
                _uiState.update {
                    it.copy(
                        authLoading = false,
                        loginError = "Pendaftaran akun baru wajib online. Periksa koneksi internet Anda."
                    )
                }
            }
        }
    }

    fun openAdminModal() {
        val user = _uiState.value.currentUser
        if (user != null && !user.canAdmin && !user.isAdmin) return
        _uiState.update { it.copy(showAdminModal = true, adminPinError = "") }
    }

    fun closeAdminModal() {
        _uiState.update { it.copy(showAdminModal = false, adminPinError = "") }
    }

    fun loginAdmin(pinInput: String, fromModal: Boolean) {
        if (_uiState.value.authLoading) return
        val pin = pinInput.trim()
        if (pin.isBlank()) {
            _uiState.update {
                if (fromModal) it.copy(adminPinError = "Masukkan PIN / kata sandi Super Admin.")
                else it.copy(loginError = "Masukkan PIN / kata sandi Super Admin.")
            }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(authLoading = true, adminPinError = "", loginError = "") }
            try {
                val res = syncRepo.adminLogin(pin, _uiState.value.authToken.ifBlank { null })
                applyCloudAuthSuccess(res, forceAdmin = true, closeModal = true)
                if (_uiState.value.screen == AppScreen.PROGRESS) {
                    loadAdminUsers()
                }
            } catch (e: ApiException) {
                _uiState.update {
                    it.copy(
                        authLoading = false,
                        adminPinError = if (fromModal) e.message else "",
                        loginError = if (!fromModal) e.message else it.loginError
                    )
                }
            } catch (_: Exception) {
                val errMsg = "Verifikasi Super Admin wajib online. Periksa koneksi internet Anda."
                _uiState.update {
                    it.copy(
                        authLoading = false,
                        adminPinError = if (fromModal) errMsg else "",
                        loginError = if (!fromModal) errMsg else it.loginError
                    )
                }
            }
        }
    }

    fun openChangeAdminPinDialog() {
        _uiState.update { it.copy(showChangeAdminPinDialog = true, changePinError = "", changePinLoading = false) }
    }

    fun closeChangeAdminPinDialog() {
        _uiState.update { it.copy(showChangeAdminPinDialog = false, changePinError = "", changePinLoading = false) }
    }

    fun changeAdminPin(currentPinInput: String, newPinInput: String, confirmPinInput: String) {
        val st = _uiState.value
        if (st.currentUser?.isAdmin != true || st.changePinLoading) return
        val curPin = currentPinInput.trim()
        val newPin = newPinInput.trim()
        val confPin = confirmPinInput.trim()

        if (curPin.isBlank() || newPin.isBlank()) {
            _uiState.update { it.copy(changePinError = "Kata sandi lama dan baru wajib diisi.") }
            return
        }
        if (newPin.length < 8 || newPin.length > 128) {
            _uiState.update { it.copy(changePinError = "Kata sandi baru harus terdiri dari 8–128 karakter.") }
            return
        }
        if (newPin != confPin) {
            _uiState.update { it.copy(changePinError = "Konfirmasi kata sandi baru tidak cocok.") }
            return
        }

        val token = st.authToken
        if (token.isBlank()) {
            _uiState.update { it.copy(changePinError = "Sesi server diperlukan untuk mengubah sandi Super Admin.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(changePinLoading = true, changePinError = "") }
            try {
                val msg = syncRepo.changeAdminPin(token, curPin, newPin)
                _uiState.update {
                    it.copy(
                        changePinLoading = false,
                        showChangeAdminPinDialog = false,
                        changePinError = ""
                    )
                }
                persistState()
                Toast.makeText(getApplication(), msg, Toast.LENGTH_SHORT).show()
            } catch (e: ApiException) {
                if (e.statusCode == 401) {
                    handleSessionExpiredOn401()
                    return@launch
                }
                _uiState.update { it.copy(changePinLoading = false, changePinError = e.message) }
            } catch (_: Exception) {
                _uiState.update {
                    it.copy(
                        changePinLoading = false,
                        changePinError = "Gagal terhubung ke server elmumtaz.web-id.id. Pastikan online agar sandi tersimpan ke database."
                    )
                }
            }
        }
    }

    fun logoutSuperAdmin() {
        val prevToken = _uiState.value.authToken
        _uiState.update { cur ->
            cur.copy(
                currentUser = cur.currentUser?.copy(isAdmin = false),
                kajianSelectionKind = null,
                adminUsers = emptyList(),
                adminUsersError = ""
            )
        }
        persistState()
        if (prevToken.isNotBlank()) {
            viewModelScope.launch {
                try {
                    val res = syncRepo.adminDemote(prevToken)
                    if (res.token.isNotBlank()) {
                        _uiState.update { cur ->
                            cur.copy(
                                authToken = res.token,
                                currentUser = cur.currentUser?.copy(
                                    isAdmin = false,
                                    canAdmin = res.user.canAdmin
                                )
                            )
                        }
                        persistState()
                    }
                } catch (_: Exception) {
                    // Ignore network/legacy failure while keeping local admin exited
                }
            }
        }
    }

    fun logoutAccount() {
        stopAudio()
        val token = _uiState.value.authToken
        if (token.isNotBlank()) {
            viewModelScope.launch { syncRepo.logout(token) }
        }
        tokenStorage.clearToken()
        _uiState.update {
            it.copy(
                authToken = "",
                currentUser = null,
                showAdminModal = false,
                adminPinError = "",
                kajianSelectionKind = null,
                pendingScrollSentence = null,
                showChangeAdminPinDialog = false,
                changePinError = "",
                loginError = "",
                leaderboard = emptyList(),
                leaderboardError = "",
                adminUsers = emptyList(),
                adminUsersError = "",
                resetPasswordMessage = "",
                bulkAudioMessage = "",
                syncStatus = SyncStatus.OFFLINE
            )
        }
        persistState()
    }

    private fun handleSessionExpiredOn401(
        reason: String = "Sesi Anda telah berakhir atau direset. Silakan masuk kembali."
    ) {
        stopAudio()
        tokenStorage.clearToken()
        _uiState.update {
            it.copy(
                authToken = "",
                currentUser = null,
                showAdminModal = false,
                adminPinError = "",
                kajianSelectionKind = null,
                pendingScrollSentence = null,
                showChangeAdminPinDialog = false,
                changePinLoading = false,
                changePinError = "",
                loginError = reason,
                leaderboard = emptyList(),
                leaderboardLoading = false,
                leaderboardError = "",
                adminUsers = emptyList(),
                adminUsersLoading = false,
                adminUsersError = "",
                resetPasswordLoading = false,
                resetPasswordMessage = "",
                bulkAudioMessage = "",
                syncStatus = SyncStatus.OFFLINE,
                syncMessage = ""
            )
        }
        persistState()
    }

    fun setLeaderboardBookFilter(bookId: String) {
        _uiState.update { it.copy(leaderboardBookFilter = bookId) }
    }

    fun loadLeaderboard() {
        val st = _uiState.value
        if (st.authToken.isBlank() || st.currentUser == null) {
            _uiState.update { it.copy(leaderboardError = "Masuk akun cloud untuk melihat papan nilai peserta.") }
            return
        }
        if (st.leaderboardLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(leaderboardLoading = true, leaderboardError = "") }
            try {
                val items = syncRepo.getLeaderboard(st.authToken)
                _uiState.update { it.copy(leaderboard = items, leaderboardLoading = false, leaderboardError = "") }
            } catch (e: ApiException) {
                if (e.statusCode == 401) {
                    handleSessionExpiredOn401()
                    return@launch
                }
                _uiState.update {
                    it.copy(
                        leaderboardLoading = false,
                        leaderboardError = e.message
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        leaderboardLoading = false,
                        leaderboardError = e.message ?: "Gagal memuat papan nilai."
                    )
                }
            }
        }
    }

    fun loadAdminUsers() {
        val st = _uiState.value
        if (st.currentUser?.isAdmin != true || st.authToken.isBlank()) {
            _uiState.update { it.copy(adminUsersError = "Memerlukan sesi Super Admin terhubung ke server.") }
            return
        }
        if (st.adminUsersLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(adminUsersLoading = true, adminUsersError = "") }
            try {
                val list = syncRepo.adminListUsers(st.authToken)
                _uiState.update { it.copy(adminUsers = list, adminUsersLoading = false, adminUsersError = "") }
            } catch (e: ApiException) {
                if (e.statusCode == 401) {
                    handleSessionExpiredOn401()
                    return@launch
                }
                _uiState.update {
                    it.copy(
                        adminUsersLoading = false,
                        adminUsersError = e.message
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        adminUsersLoading = false,
                        adminUsersError = e.message ?: "Gagal memuat daftar pelajar."
                    )
                }
            }
        }
    }

    fun clearResetPasswordMessage() {
        _uiState.update { it.copy(resetPasswordMessage = "") }
    }

    fun resetStudentPassword(user: AdminManagedUser, newPasswordInput: String, onDone: (Boolean, String) -> Unit) {
        val st = _uiState.value
        val newPass = newPasswordInput.trim()
        if (st.currentUser?.isAdmin != true || st.authToken.isBlank()) {
            onDone(false, "Memerlukan sesi Super Admin yang tersinkron ke server.")
            return
        }
        if (newPass.length < 8 || newPass.length > 128) {
            onDone(false, "Kata sandi baru harus terdiri dari 8–128 karakter.")
            return
        }
        if (st.resetPasswordLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(resetPasswordLoading = true, resetPasswordMessage = "") }
            try {
                val msg = syncRepo.adminResetUserPassword(st.authToken, user.id, user.username, newPass)
                _uiState.update { it.copy(resetPasswordLoading = false, resetPasswordMessage = msg) }
                Toast.makeText(getApplication(), msg, Toast.LENGTH_SHORT).show()
                onDone(true, msg)
            } catch (e: ApiException) {
                if (e.statusCode == 401) {
                    handleSessionExpiredOn401()
                    onDone(false, "Sesi Anda telah berakhir. Silakan masuk kembali.")
                    return@launch
                }
                val errMsg = e.message
                _uiState.update { it.copy(resetPasswordLoading = false, resetPasswordMessage = errMsg) }
                onDone(false, errMsg)
            } catch (e: Exception) {
                val errMsg = e.message ?: "Gagal mereset kata sandi."
                _uiState.update { it.copy(resetPasswordLoading = false, resetPasswordMessage = errMsg) }
                onDone(false, errMsg)
            }
        }
    }

    fun toggleBookLock(bookId: String) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        _uiState.update { cur ->
            val next = cur.accessConfig.lockedBooks.toMutableSet()
            if (!next.add(bookId)) next.remove(bookId)
            cur.copy(accessConfig = cur.accessConfig.copy(lockedBooks = next))
        }
        pushAccessConfig()
    }

    fun toggleMaterialLock(bookId: String, unitId: String) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        val k = uKey(bookId, unitId)
        _uiState.update { cur ->
            val next = cur.accessConfig.lockedMaterials.toMutableSet()
            if (!next.add(k)) next.remove(k)
            cur.copy(accessConfig = cur.accessConfig.copy(lockedMaterials = next))
        }
        pushAccessConfig()
    }

    fun toggleQuizLock(bookId: String, unitId: String) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        val k = uKey(bookId, unitId)
        _uiState.update { cur ->
            val next = cur.accessConfig.lockedQuizzes.toMutableSet()
            if (!next.add(k)) next.remove(k)
            cur.copy(accessConfig = cur.accessConfig.copy(lockedQuizzes = next))
        }
        pushAccessConfig()
    }

    fun toggleModuleLock(bookId: String, modId: String) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        val mod = _uiState.value.booksData[bookId]?.toc?.modules?.find { it.moduleId == modId } ?: return
        _uiState.update { cur ->
            val mats = cur.accessConfig.lockedMaterials.toMutableSet()
            val quizzes = cur.accessConfig.lockedQuizzes.toMutableSet()
            val allLocked = mod.units.all {
                val k = uKey(bookId, it.unitId)
                mats.contains(k) && quizzes.contains(k)
            }
            mod.units.forEach {
                val k = uKey(bookId, it.unitId)
                if (allLocked) {
                    mats.remove(k)
                    quizzes.remove(k)
                } else {
                    mats.add(k)
                    quizzes.add(k)
                }
            }
            cur.copy(accessConfig = cur.accessConfig.copy(lockedMaterials = mats, lockedQuizzes = quizzes))
        }
        pushAccessConfig()
    }

    fun startKajianSelection(kind: KajianMarkerKind) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        _uiState.update { it.copy(kajianSelectionKind = kind) }
    }

    fun cancelKajianSelection() {
        _uiState.update { it.copy(kajianSelectionKind = null) }
    }

    fun consumePendingScrollSentence() {
        _uiState.update { it.copy(pendingScrollSentence = null) }
    }

    fun viewKajianInBilingual(lang: String, sentenceIndex: Int) {
        val resolvedLang = if (lang == "id") "id" else "ar"
        _uiState.update {
            it.copy(
                readerMode = ReaderMode.BILINGUAL,
                pendingScrollSentence = PendingScrollSentence(lang = resolvedLang, index = sentenceIndex)
            )
        }
        persistState()
    }

    fun saveKajianMarkerOnCurrentPage(
        kind: KajianMarkerKind,
        note: String,
        sentenceIndex: Int? = null,
        sentenceLang: String = "ar",
        sentenceText: String = ""
    ) {
        val st = _uiState.value
        if (st.currentUser?.isAdmin != true) return
        val unit = st.booksData[st.currentBookId]?.units?.get(st.currentUnitId) ?: return
        val page = unit.pages.getOrNull(st.currentPageIdx) ?: unit.pages.firstOrNull() ?: return
        val subtopic = unit.subtopics.lastOrNull { it.bookPage <= page.bookPage }
        val hasSentence = sentenceIndex != null && sentenceIndex >= 1
        val cleanSnippet = if (hasSentence) {
            ArabicFormatter.truncateSnippet(sentenceText, 300)
        } else {
            ""
        }
        val entry = KajianMarkerEntry(
            unitId = unit.unitId,
            unitNumber = unit.unitNumber,
            unitTitle = unit.titleId,
            unitTitleAr = unit.titleAr,
            subtopicTitle = subtopic?.titleId.orEmpty(),
            bookPage = page.bookPage,
            pageIdx = st.currentPageIdx,
            sentenceIndex = if (hasSentence) sentenceIndex else null,
            sentenceLang = if (hasSentence && sentenceLang == "id") "id" else "ar",
            sentenceText = cleanSnippet,
            note = note.trim(),
            updatedAt = todayIso(),
            updatedBy = st.currentUser?.name ?: "Super Admin"
        )
        _uiState.update { cur ->
            val currentMap = cur.accessConfig.kajianMarkers.toMutableMap()
            val prevBook = currentMap[cur.currentBookId] ?: BookKajianMarkers()
            currentMap[cur.currentBookId] = when (kind) {
                KajianMarkerKind.PLANNED -> prevBook.copy(planned = entry)
                KajianMarkerKind.COMPLETED -> prevBook.copy(completed = entry)
            }
            cur.copy(
                kajianSelectionKind = null,
                accessConfig = cur.accessConfig.copy(kajianMarkers = currentMap)
            )
        }
        pushAccessConfig()
        val label = if (kind == KajianMarkerKind.PLANNED) "Akan Dibahas" else "Batas Selesai Kajian"
        val posLabel = if (hasSentence) "Halaman ${page.bookPage} • Kalimat $sentenceIndex" else "Halaman ${page.bookPage}"
        Toast.makeText(getApplication(), "$posLabel ditandai: $label", Toast.LENGTH_SHORT).show()
    }

    fun clearKajianMarker(bookId: String, kind: KajianMarkerKind) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        _uiState.update { cur ->
            val currentMap = cur.accessConfig.kajianMarkers.toMutableMap()
            val prevBook = currentMap[bookId] ?: return@update cur
            val nextBook = when (kind) {
                KajianMarkerKind.PLANNED -> prevBook.copy(planned = null)
                KajianMarkerKind.COMPLETED -> prevBook.copy(completed = null)
            }
            if (nextBook.planned == null && nextBook.completed == null) {
                currentMap.remove(bookId)
            } else {
                currentMap[bookId] = nextBook
            }
            cur.copy(
                kajianSelectionKind = null,
                accessConfig = cur.accessConfig.copy(kajianMarkers = currentMap)
            )
        }
        pushAccessConfig()
        Toast.makeText(getApplication(), "Penanda kajian dihapus.", Toast.LENGTH_SHORT).show()
    }

    fun openKajianMarkerPage(bookId: String, kind: KajianMarkerKind) {
        val marker = _uiState.value.accessConfig.kajianMarkers[bookId]?.let {
            if (kind == KajianMarkerKind.PLANNED) it.planned else it.completed
        } ?: return
        if (isMaterialLocked(bookId, marker.unitId)) return
        val unit = _uiState.value.booksData[bookId]?.units?.get(marker.unitId) ?: return
        val idx = unit.pages.indexOfFirst { it.bookPage == marker.bookPage }.let {
            if (it >= 0) it else marker.pageIdx.coerceIn(0, (unit.pages.size - 1).coerceAtLeast(0))
        }
        val pending = if (marker.sentenceIndex != null && marker.sentenceIndex >= 1) {
            PendingScrollSentence(
                lang = if (marker.sentenceLang == "id") "id" else "ar",
                index = marker.sentenceIndex
            )
        } else {
            null
        }
        _uiState.update {
            it.copy(
                currentBookId = bookId,
                currentUnitId = marker.unitId,
                currentPageIdx = idx,
                kajianSelectionKind = null,
                pendingScrollSentence = pending,
                screen = AppScreen.READER
            )
        }
        persistState()
    }

    fun buildKajianWhatsAppText(bookId: String): String {
        val st = _uiState.value
        val meta = st.catalog?.books?.find { it.bookId == bookId }
        val markers = st.accessConfig.kajianMarkers[bookId]
        val lines = mutableListOf(
            "*📚 INFO KAJIAN KITAB*",
            "_Mudzakaroh Maktabah Imam Syatiby_",
            ""
        )
        if (meta != null) {
            lines.add("📖 *Kitab:* ${meta.titleId}")
            if (meta.titleAr.isNotBlank()) lines.add(meta.titleAr)
            lines.add("")
        }
        markers?.completed?.let { c ->
            lines.add("🏁 *Batas Selesai Kajian:*")
            lines.add("• Halaman *${c.bookPage}* (ص ${ArabicFormatter.toArabicDigits(c.bookPage)})")
            if (c.sentenceIndex != null && c.sentenceIndex >= 1) {
                val langLbl = if (c.sentenceLang == "id") "Terjemahan Indonesia" else "Teks Arab"
                lines.add("• Posisi: Kalimat ke-${c.sentenceIndex} ($langLbl)")
                if (c.sentenceText.isNotBlank()) {
                    lines.add("• Kalimat: \"${ArabicFormatter.truncateSnippet(c.sentenceText, 180)}\"")
                }
            }
            lines.add("• Unit ${c.unitNumber}: ${c.unitTitle}")
            if (c.subtopicTitle.isNotBlank()) lines.add("• Sub-bab: ${c.subtopicTitle}")
            if (c.note.isNotBlank()) lines.add("• Catatan: ${c.note}")
            if (c.updatedAt.isNotBlank()) lines.add("• Tanggal: ${c.updatedAt}")
            lines.add("")
        }
        markers?.planned?.let { p ->
            lines.add("📌 *Akan Dibahas di Kajian:*")
            lines.add("• Halaman *${p.bookPage}* (ص ${ArabicFormatter.toArabicDigits(p.bookPage)})")
            if (p.sentenceIndex != null && p.sentenceIndex >= 1) {
                val langLbl = if (p.sentenceLang == "id") "Terjemahan Indonesia" else "Teks Arab"
                lines.add("• Posisi: Kalimat ke-${p.sentenceIndex} ($langLbl)")
                if (p.sentenceText.isNotBlank()) {
                    lines.add("• Kalimat: \"${ArabicFormatter.truncateSnippet(p.sentenceText, 180)}\"")
                }
            }
            lines.add("• Unit ${p.unitNumber}: ${p.unitTitle}")
            if (p.subtopicTitle.isNotBlank()) lines.add("• Sub-bab: ${p.subtopicTitle}")
            if (p.note.isNotBlank()) lines.add("• Catatan: ${p.note}")
            if (p.updatedAt.isNotBlank()) lines.add("• Tanggal: ${p.updatedAt}")
            lines.add("")
        }
        if (markers?.completed == null && markers?.planned == null) {
            lines.add("Belum ada halaman kajian yang ditandai untuk kitab ini.")
            lines.add("")
        }
        lines.add("_Silakan buka posisi tersebut di aplikasi Mudzakaroh Maktabah Imam Syatiby._")
        return lines.joinToString("\n")
    }

    fun shareKajianToWhatsApp(bookId: String) {
        val text = buildKajianWhatsAppText(bookId)
        val appCtx = getApplication<Application>()
        val waUri = Uri.parse("https://wa.me/?text=${Uri.encode(text)}")
        val waIntent = Intent(Intent.ACTION_VIEW, waUri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            appCtx.startActivity(waIntent)
        } catch (_: Exception) {
            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, text)
            }
            val chooser = Intent.createChooser(sendIntent, "Bagikan Info Kajian").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            appCtx.startActivity(chooser)
        }
    }

    fun copyKajianSummary(bookId: String) {
        val text = buildKajianWhatsAppText(bookId)
        val appCtx = getApplication<Application>()
        val cm = appCtx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("Info Kajian", text))
        Toast.makeText(appCtx, "Teks info kajian disalin!", Toast.LENGTH_SHORT).show()
    }

    fun refreshAccessConfig(force: Boolean = false) {
        if (accessPushInFlight) return
        val now = System.currentTimeMillis()
        if (!force && now - lastAccessRefreshAtMs < 4000L) return
        lastAccessRefreshAtMs = now
        viewModelScope.launch {
            try {
                val cfg = syncRepo.getAccessConfig()
                if (cfg != _uiState.value.accessConfig) {
                    _uiState.update { it.copy(accessConfig = cfg) }
                    val active = _uiState.value.audioPlayerState.track
                    if (active != null && isMaterialLocked(active.entry.bookId, active.entry.unitId)) {
                        stopAudio()
                    }
                    persistState()
                }
            } catch (_: Exception) {
                // Ignore transient offline refresh failure
            }
        }
    }

    private fun pushAccessConfig() {
        persistState()
        val st = _uiState.value
        if (st.authToken.isBlank()) {
            Toast.makeText(
                getApplication(),
                "Masuk akun cloud Super Admin terlebih dahulu agar kunci tersimpan ke server.",
                Toast.LENGTH_SHORT
            ).show()
            return
        }
        accessPushInFlight = true
        viewModelScope.launch {
            try {
                val savedCfg = syncRepo.saveAccessConfig(st.authToken, st.accessConfig.copy(updatedAt = todayIso()))
                lastAccessRefreshAtMs = System.currentTimeMillis()
                _uiState.update {
                    it.copy(
                        accessConfig = savedCfg,
                        syncStatus = SyncStatus.SYNCED,
                        lastSyncAt = nowTime(),
                        syncMessage = ""
                    )
                }
                persistState()
            } catch (e: ApiException) {
                if (e.statusCode == 401) {
                    handleSessionExpiredOn401()
                    return@launch
                }
                _uiState.update {
                    it.copy(
                        syncStatus = SyncStatus.ERROR,
                        syncMessage = e.message
                    )
                }
                Toast.makeText(
                    getApplication(),
                    "Gagal menyimpan kunci ke server: ${e.message}",
                    Toast.LENGTH_SHORT
                ).show()
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        syncStatus = SyncStatus.ERROR,
                        syncMessage = e.message ?: "Gagal menyimpan perubahan akses ke server."
                    )
                }
                Toast.makeText(
                    getApplication(),
                    "Gagal menyimpan kunci ke server: ${e.message ?: "periksa koneksi internet"}",
                    Toast.LENGTH_SHORT
                ).show()
            } finally {
                accessPushInFlight = false
            }
        }
    }

    fun resetAllProgress() {
        _uiState.update {
            it.copy(completedUnits = emptySet(), quizAnswers = emptyMap())
        }
        scheduleCloudSync()
    }

    fun toggleAutoUpdate() {
        _uiState.update { it.copy(autoUpdateEnabled = !it.autoUpdateEnabled) }
        persistState()
    }

    fun checkForAppUpdate(silent: Boolean = false) {
        if (_uiState.value.updateStatus == UpdateStatus.CHECKING || _uiState.value.updateStatus == UpdateStatus.UPDATING) return
        viewModelScope.launch {
            if (!silent) {
                _uiState.update { it.copy(updateStatus = UpdateStatus.CHECKING, updateMessage = "") }
            }
            val latestCatalog = try {
                bookRepo.loadCatalog(preferNetwork = true)
            } catch (_: Exception) {
                null
            }
            val remote = syncRepo.fetchRemoteVersion()
            _uiState.update { cur ->
                val isNewer = remote != null && (
                    remote.versionCode > BuildConfig.VERSION_CODE ||
                        compareSemver(remote.version, cur.appVersion) > 0
                    )
                cur.copy(
                    catalog = latestCatalog ?: cur.catalog,
                    remoteVersion = remote,
                    updateStatus = when {
                        isNewer -> UpdateStatus.AVAILABLE
                        remote == null && !silent -> UpdateStatus.ERROR
                        !silent -> UpdateStatus.UP_TO_DATE
                        else -> cur.updateStatus
                    },
                    updateMessage = when {
                        isNewer -> remote?.notes.orEmpty()
                        remote == null && !silent -> "Gagal terhubung ke server pembaruan."
                        else -> ""
                    }
                )
            }
            if (!silent) {
                val st = _uiState.value
                val msg = when (st.updateStatus) {
                    UpdateStatus.AVAILABLE -> "Pembaruan v${st.remoteVersion?.version} tersedia!"
                    UpdateStatus.UP_TO_DATE -> "Sudah versi terbaru (v${st.appVersion}) & katalog tersinkron."
                    UpdateStatus.ERROR -> "Gagal memeriksa update. Periksa koneksi internet."
                    else -> ""
                }
                if (msg.isNotBlank()) {
                    Toast.makeText(getApplication(), msg, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    fun installAppUpdate() {
        val remote = _uiState.value.remoteVersion ?: return
        val appCtx = getApplication<Application>()
        val fallbackUrl = "https://github.com/yourbontel/mudzakaroh-maktabah-imam-syatiby/releases"
        val candidate = remote.apkUrl.ifBlank { remote.releaseUrl.ifBlank { fallbackUrl } }
        val safeUrl = try {
            val u = URL(candidate)
            val host = u.host.lowercase()
            val allowed = u.protocol.equals("https", ignoreCase = true) && (
                (host == "github.com" && u.path.startsWith("/yourbontel/mudzakaroh-maktabah-imam-syatiby/")) ||
                    host == "objects.githubusercontent.com"
                )
            if (allowed) candidate else fallbackUrl
        } catch (_: Exception) {
            fallbackUrl
        }
        val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        appCtx.startActivity(browserIntent)
    }

    fun syncProgressNow(forcePull: Boolean = false) {
        val st = _uiState.value
        if (st.currentUser == null || st.authToken.isBlank()) {
            _uiState.update {
                it.copy(syncStatus = SyncStatus.OFFLINE, syncMessage = "Belum masuk sesi cloud.")
            }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(syncStatus = SyncStatus.SYNCING, syncMessage = "") }
            try {
                val cur = _uiState.value
                if (forcePull && !cur.syncPending) {
                    val res = syncRepo.getState(cur.authToken)
                    applyCloudAuthSuccess(res, switchToLibrary = false)
                } else {
                    syncRepo.saveProgress(
                        cur.authToken,
                        CloudProgress(
                            completedUnits = cur.completedUnits,
                            quizAnswers = cur.quizAnswers,
                            bookmarks = cur.bookmarks,
                            flaggedQuestions = cur.flaggedQuestions,
                            scoreSummary = buildScoreSummary()
                        )
                    )
                    val cfg = try { syncRepo.getAccessConfig() } catch (_: Exception) { null }
                    if (cfg != null) _uiState.update { it.copy(accessConfig = cfg) }
                    _uiState.update {
                        it.copy(syncPending = false, syncStatus = SyncStatus.SYNCED, lastSyncAt = nowTime(), syncMessage = "")
                    }
                    persistState()
                }
            } catch (e: ApiException) {
                if (e.statusCode == 401) {
                    handleSessionExpiredOn401()
                    return@launch
                }
                _uiState.update {
                    it.copy(syncStatus = SyncStatus.OFFLINE, syncMessage = "Menunggu koneksi ke elmumtaz.web-id.id.")
                }
                persistState()
            } catch (_: Exception) {
                _uiState.update {
                    it.copy(syncStatus = SyncStatus.OFFLINE, syncMessage = "Menunggu koneksi ke elmumtaz.web-id.id.")
                }
            }
        }
    }

    private fun scheduleCloudSync() {
        _uiState.update { it.copy(syncPending = true) }
        persistState()
        val st = _uiState.value
        if (st.authToken.isBlank() || st.currentUser == null) {
            _uiState.update { it.copy(syncStatus = SyncStatus.OFFLINE) }
            return
        }
        syncDebounceJob?.cancel()
        syncDebounceJob = viewModelScope.launch {
            delay(650)
            syncProgressNow(forcePull = false)
        }
    }

    private fun applyCloudAuthSuccess(
        res: id.imamsyatiby.mudzakaroh.data.CloudAuthResult,
        forceAdmin: Boolean = false,
        closeModal: Boolean = false,
        switchToLibrary: Boolean = true
    ): Boolean {
        val st = _uiState.value
        val sameUser = st.lastSyncedUsername == res.user.username
        var hasLocalExtra = false

        val mergedCompleted: Set<String>
        val mergedQuiz: Map<String, Map<Int, Int>>
        val mergedBm: Map<String, BookmarkItem>
        val mergedFlags: Map<String, FlaggedQuestionItem>

        if (!sameUser) {
            mergedCompleted = res.progress.completedUnits
            mergedQuiz = res.progress.quizAnswers
            mergedBm = res.progress.bookmarks
            mergedFlags = res.progress.flaggedQuestions
        } else {
            val comp = res.progress.completedUnits.toMutableSet()
            st.completedUnits.forEach {
                if (!comp.contains(it)) hasLocalExtra = true
                comp.add(it)
            }
            mergedCompleted = comp

            val qMap = res.progress.quizAnswers.mapValues { it.value.toMutableMap() }.toMutableMap()
            st.quizAnswers.forEach { (uk, ans) ->
                val inner = qMap.getOrPut(uk) { mutableMapOf() }
                ans.forEach { (qIdx, optIdx) ->
                    if (!inner.containsKey(qIdx)) {
                        inner[qIdx] = optIdx
                        hasLocalExtra = true
                    }
                }
            }
            mergedQuiz = qMap

            val bmMap = res.progress.bookmarks.toMutableMap()
            st.bookmarks.forEach { (k, v) ->
                if (!bmMap.containsKey(k)) {
                    bmMap[k] = v
                    hasLocalExtra = true
                }
            }
            mergedBm = bmMap

            val flMap = res.progress.flaggedQuestions.toMutableMap()
            st.flaggedQuestions.forEach { (k, v) ->
                if (!flMap.containsKey(k)) {
                    flMap[k] = v
                    hasLocalExtra = true
                }
            }
            mergedFlags = flMap
        }

        val shouldPush = hasLocalExtra || st.syncPending
        _uiState.update { cur ->
            cur.copy(
                authLoading = false,
                authToken = res.token,
                currentUser = res.user.copy(
                    isAdmin = forceAdmin || res.user.isAdmin,
                    canAdmin = forceAdmin || res.user.canAdmin || res.user.isAdmin
                ),
                lastSyncedUsername = res.user.username,
                accessConfig = res.accessConfig,
                completedUnits = mergedCompleted,
                quizAnswers = mergedQuiz,
                bookmarks = mergedBm,
                flaggedQuestions = mergedFlags,
                syncStatus = SyncStatus.SYNCED,
                syncPending = shouldPush,
                lastSyncAt = nowTime(),
                syncMessage = "",
                showAdminModal = if (closeModal) false else cur.showAdminModal,
                screen = if (switchToLibrary && !closeModal) AppScreen.LIBRARY else cur.screen
            )
        }
        persistState()
        return shouldPush
    }

    private fun compareSemver(a: String, b: String): Int {
        val pa = a.removePrefix("v").split(".").map { it.toIntOrNull() ?: 0 }
        val pb = b.removePrefix("v").split(".").map { it.toIntOrNull() ?: 0 }
        val len = maxOf(pa.size, pb.size)
        for (i in 0 until len) {
            val da = pa.getOrElse(i) { 0 }
            val db = pb.getOrElse(i) { 0 }
            if (da != db) return da.compareTo(db)
        }
        return 0
    }

    private fun todayIso(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    private fun nowTime(): String = SimpleDateFormat("HH:mm", Locale.US).format(Date())

    private fun persistState() {
        val st = _uiState.value
        tokenStorage.saveToken(st.authToken)

        val root = JSONObject().apply {
            put("currentBookId", st.currentBookId)
            put("currentUnitId", st.currentUnitId)
            put("currentPageIdx", st.currentPageIdx)
            put("appTheme", st.appTheme.name)
            put("readerMode", st.readerMode.name)
            put("arabicFontSize", st.arabicFontSize)
            put("arabicFont", st.arabicFont.name)
            put("showHarakat", st.showHarakat)
            put("translateAllQuiz", st.translateAllQuiz)
            put("autoUpdateEnabled", st.autoUpdateEnabled)
            put("lastSyncedUsername", st.lastSyncedUsername)
            put("syncPending", st.syncPending)
            put("lastSyncAt", st.lastSyncAt)

            st.currentUser?.let { u ->
                put("currentUser", JSONObject().apply {
                    put("username", u.username)
                    put("name", u.name)
                    put("classCode", u.classCode)
                    put("isAdmin", u.isAdmin)
                    put("canAdmin", u.canAdmin)
                })
            }

            put("completedUnits", JSONArray(st.completedUnits.toList()))
            val qObj = JSONObject()
            st.quizAnswers.forEach { (uk, inner) ->
                val iObj = JSONObject()
                inner.forEach { (qIdx, optIdx) -> iObj.put(qIdx.toString(), optIdx) }
                qObj.put(uk, iObj)
            }
            put("quizAnswers", qObj)

            val bmObj = JSONObject()
            st.bookmarks.forEach { (k, b) ->
                bmObj.put(k, JSONObject().apply {
                    put("bookId", b.bookId)
                    put("unitId", b.unitId)
                    put("pageIdx", b.pageIdx)
                    put("bookPage", b.bookPage)
                    put("unitNumber", b.unitNumber)
                    put("unitTitle", b.unitTitle)
                    put("bookTitle", b.bookTitle)
                    put("category", b.category)
                    put("savedAt", b.savedAt)
                })
            }
            put("bookmarks", bmObj)

            val flObj = JSONObject()
            st.flaggedQuestions.forEach { (k, f) ->
                flObj.put(k, JSONObject().apply {
                    put("bookId", f.bookId)
                    put("unitId", f.unitId)
                    put("exId", f.exId)
                    put("exIdx", f.exIdx)
                    put("reason", f.reason)
                    put("note", f.note)
                    put("createdAt", f.createdAt)
                })
            }
            put("flaggedQuestions", flObj)

            put("accessConfig", JSONObject().apply {
                put("lockedBooks", JSONArray(st.accessConfig.lockedBooks.toList()))
                put("lockedMaterials", JSONArray(st.accessConfig.lockedMaterials.toList()))
                put("lockedQuizzes", JSONArray(st.accessConfig.lockedQuizzes.toList()))
                put("kajianMarkers", SyncRepository.kajianMarkersToJson(st.accessConfig.kajianMarkers))
                put("subtopicAudios", SyncRepository.subtopicAudiosToJson(st.accessConfig.subtopicAudios))
            })
        }
        prefs.edit().putString("state_json", root.toString()).apply()
    }

    private fun loadInitialState(): MainUiState {
        val raw = prefs.getString("state_json", null)
        val encryptedToken = tokenStorage.loadToken()
        if (raw == null) {
            return MainUiState(authToken = encryptedToken)
        }
        return try {
            val root = JSONObject(raw)
            val legacyToken = root.optString("authToken", "")
            val resolvedToken = encryptedToken.ifBlank {
                if (legacyToken.isNotBlank()) {
                    tokenStorage.saveToken(legacyToken)
                }
                legacyToken
            }

            val userObj = root.optJSONObject("currentUser")
            val user = if (resolvedToken.isNotBlank()) {
                userObj?.let {
                    val isAdmin = it.optBoolean("isAdmin", false)
                    UserAccount(
                        username = it.optString("username", ""),
                        name = it.optString("name", "Pelajar"),
                        classCode = it.optString("classCode", "Pelajar"),
                        isAdmin = isAdmin,
                        canAdmin = it.optBoolean("canAdmin", isAdmin)
                    )
                }
            } else {
                null
            }

            val compArr = root.optJSONArray("completedUnits") ?: JSONArray()
            val comp = (0 until compArr.length()).map { compArr.getString(it) }.toSet()

            val qObj = root.optJSONObject("quizAnswers") ?: JSONObject()
            val qMap = mutableMapOf<String, Map<Int, Int>>()
            for (uk in qObj.keys()) {
                val inner = qObj.optJSONObject(uk) ?: continue
                val m = mutableMapOf<Int, Int>()
                for (k in inner.keys()) k.toIntOrNull()?.let { idx -> m[idx] = inner.getInt(k) }
                qMap[uk] = m
            }

            val bmObj = root.optJSONObject("bookmarks") ?: JSONObject()
            val bmMap = mutableMapOf<String, BookmarkItem>()
            for (k in bmObj.keys()) {
                val it = bmObj.optJSONObject(k) ?: continue
                bmMap[k] = BookmarkItem(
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

            val flObj = root.optJSONObject("flaggedQuestions") ?: JSONObject()
            val flMap = mutableMapOf<String, FlaggedQuestionItem>()
            for (k in flObj.keys()) {
                val it = flObj.optJSONObject(k) ?: continue
                flMap[k] = FlaggedQuestionItem(
                    bookId = it.optString("bookId", ""),
                    unitId = it.optString("unitId", ""),
                    exId = it.optString("exId", ""),
                    exIdx = it.optInt("exIdx", 0),
                    reason = it.optString("reason", ""),
                    note = it.optString("note", ""),
                    createdAt = it.optString("createdAt", "")
                )
            }

            val acObj = root.optJSONObject("accessConfig") ?: JSONObject()
            val lb = acObj.optJSONArray("lockedBooks") ?: JSONArray()
            val lm = acObj.optJSONArray("lockedMaterials") ?: JSONArray()
            val lq = acObj.optJSONArray("lockedQuizzes") ?: JSONArray()
            val access = AccessConfig(
                lockedBooks = (0 until lb.length()).map { lb.getString(it) }.toSet(),
                lockedMaterials = (0 until lm.length()).map { lm.getString(it) }.toSet(),
                lockedQuizzes = (0 until lq.length()).map { lq.getString(it) }.toSet(),
                kajianMarkers = SyncRepository.parseKajianMarkers(acObj.optJSONObject("kajianMarkers")),
                subtopicAudios = SyncRepository.parseSubtopicAudios(acObj.optJSONObject("subtopicAudios"))
            )

            // Hapus sisa field sensitif lama dari state_json bila ada
            if (root.has("authToken") || root.has("localAdminPin") || root.has("registeredStudents")) {
                root.remove("authToken")
                root.remove("localAdminPin")
                root.remove("registeredStudents")
                prefs.edit().putString("state_json", root.toString()).apply()
            }

            MainUiState(
                currentBookId = root.optString("currentBookId", "ushul_fiqh_sulami"),
                currentUnitId = root.optString("currentUnitId", "unit_01"),
                currentPageIdx = root.optInt("currentPageIdx", 0),
                appTheme = runCatching { AppTheme.valueOf(root.optString("appTheme", "CREAM")) }.getOrDefault(AppTheme.CREAM),
                readerMode = runCatching { ReaderMode.valueOf(root.optString("readerMode", "BILINGUAL")) }.getOrDefault(ReaderMode.BILINGUAL),
                arabicFontSize = root.optInt("arabicFontSize", 22),
                arabicFont = runCatching { ArabicFontChoice.valueOf(root.optString("arabicFont", "NASKH")) }.getOrDefault(ArabicFontChoice.NASKH),
                showHarakat = root.optBoolean("showHarakat", true),
                translateAllQuiz = root.optBoolean("translateAllQuiz", false),
                autoUpdateEnabled = root.optBoolean("autoUpdateEnabled", true),
                authToken = resolvedToken,
                lastSyncedUsername = root.optString("lastSyncedUsername", ""),
                syncPending = root.optBoolean("syncPending", false),
                lastSyncAt = root.optString("lastSyncAt", ""),
                currentUser = user,
                completedUnits = comp,
                quizAnswers = qMap,
                bookmarks = bmMap,
                flaggedQuestions = flMap,
                accessConfig = access
            )
        } catch (_: Exception) {
            MainUiState(authToken = encryptedToken)
        }
    }

    // --- Ringkasan Audio Bahasa Arab per Sub-bab (Google Drive + Offline Cache) ---

    fun resolveActiveSubtopicInfo(
        unit: UnitData,
        bookPage: Int,
        explicitIdx: Int?
    ): Pair<Int, List<Int>> {
        val subs = unit.subtopics
        if (subs.isEmpty()) return -1 to emptyList()
        val pageIndices = subs.mapIndexedNotNull { idx, s -> if (s.bookPage == bookPage) idx else null }

        if (explicitIdx != null && explicitIdx in subs.indices) {
            val sel = subs[explicitIdx]
            val nextStart = subs.drop(explicitIdx + 1).firstOrNull { it.bookPage > sel.bookPage }?.bookPage
            val coversPage = sel.bookPage == bookPage ||
                (sel.bookPage <= bookPage && (nextStart == null || bookPage < nextStart))
            if (coversPage) return explicitIdx to pageIndices
        }

        if (pageIndices.isNotEmpty()) {
            val st = _uiState.value
            val preferred = pageIndices.firstOrNull { idx ->
                resolveSubtopicAudio(st.currentBookId, unit.unitId, idx, unit.unitNumber) != null
            }
            return (preferred ?: pageIndices.first()) to pageIndices
        }

        var activeIdx = 0
        for (i in subs.indices) {
            if (subs[i].bookPage <= bookPage) {
                activeIdx = i
            } else {
                break
            }
        }
        return activeIdx to pageIndices
    }

    fun resolveSubtopicAudio(
        bookId: String,
        unitId: String,
        subtopicIndex: Int,
        unitNumberHint: Int = 0
    ): SubtopicAudioEntry? {
        if (subtopicIndex < 0) return null
        val st = _uiState.value
        val key = subtopicAudioKey(bookId, unitId, subtopicIndex)
        val unit = st.booksData[bookId]?.units?.get(unitId)
        val sub = unit?.subtopics?.getOrNull(subtopicIndex)
        val subDuration = sub?.durationSec ?: 0
        val subTranscriptAr = sub?.audioScriptAr.orEmpty().trim()
        val custom = st.accessConfig.subtopicAudios[key]
        if (custom != null && custom.driveFileId.isNotBlank()) {
            return custom.copy(
                durationSec = if (custom.durationSec > 0) custom.durationSec else subDuration,
                summaryTextAr = custom.summaryTextAr.ifBlank { subTranscriptAr }
            )
        }

        val unitNum = when {
            unitNumberHint >= 1 -> unitNumberHint
            unit != null && unit.unitNumber >= 1 -> unit.unitNumber
            else -> AudioRepository.parseUnitNumber(unitId, 0)
        }
        if (unitNum < 1) return null
        if (unit != null && subtopicIndex >= unit.subtopics.size) return null

        val pkg = AudioRepository.findPackForUnit(st.audioManifest, bookId, unitNum) ?: return null
        return SubtopicAudioEntry(
            bookId = bookId,
            unitId = unitId,
            subtopicIndex = subtopicIndex,
            driveFileId = AudioRepository.packTrackCacheKey(bookId, unitNum, subtopicIndex),
            driveUrl = pkg.viewUrl.ifBlank { SyncRepository.buildDriveViewUrl(pkg.driveFileId) },
            packDriveFileId = pkg.driveFileId,
            unitNumber = unitNum,
            titleAr = sub?.titleAr.orEmpty(),
            titleId = sub?.titleId ?: "Sub-bab ${subtopicIndex + 1}",
            durationSec = subDuration,
            summaryTextAr = subTranscriptAr,
            updatedAt = st.audioManifest.updatedAt,
            updatedBy = "Paket Resmi"
        )
    }

    fun getUnitAudioStats(bookId: String, unitId: String, subtopicCountHint: Int = 0): Pair<Int, Int> {
        val st = _uiState.value
        val unit = st.booksData[bookId]?.units?.get(unitId)
        val total = unit?.subtopics?.size ?: subtopicCountHint
        val unitNum = unit?.unitNumber ?: AudioRepository.parseUnitNumber(unitId, 0)
        if (total > 0 && unitNum >= 1 && AudioRepository.findPackForUnit(st.audioManifest, bookId, unitNum) != null) {
            return total to total
        }
        val prefix = "$bookId::$unitId::"
        val available = st.accessConfig.subtopicAudios.keys.count { it.startsWith(prefix) }
        return available to total
    }

    fun getTotalConfiguredAudios(): Int {
        val st = _uiState.value
        val manifestTotal = st.audioManifest.books.values.sumOf { it.totalTracks }
        val extraCustom = st.accessConfig.subtopicAudios.values.count { entry ->
            val uNum = AudioRepository.parseUnitNumber(entry.unitId, 0)
            AudioRepository.findPackForUnit(st.audioManifest, entry.bookId, uNum) == null
        }
        return manifestTotal + extraCustom
    }

    fun refreshAudioCacheStats() {
        viewModelScope.launch {
            val (count, bytes) = withContext(Dispatchers.IO) { audioRepo.getCacheStats() }
            val ids = withContext(Dispatchers.IO) { audioRepo.listCachedFileIds() }
            _uiState.update {
                it.copy(
                    cachedAudioIds = ids,
                    audioCacheCount = count,
                    audioCacheBytes = bytes
                )
            }
        }
    }

    fun clearAudioCache() {
        viewModelScope.launch {
            if (_uiState.value.audioPlayerState.isOfflineSource) {
                stopAudio()
            }
            audioRepo.clearCache()
            refreshAudioCacheStats()
            Toast.makeText(getApplication(), "Cache audio offline berhasil dihapus.", Toast.LENGTH_SHORT).show()
        }
    }

    fun playOrToggleSubtopicAudio(bookId: String, unitId: String, subtopicIndex: Int) {
        if (isMaterialLocked(bookId, unitId)) return
        val st = _uiState.value
        val key = subtopicAudioKey(bookId, unitId, subtopicIndex)
        val unit = st.booksData[bookId]?.units?.get(unitId)
        val entry = resolveSubtopicAudio(bookId, unitId, subtopicIndex, unit?.unitNumber ?: 0) ?: return

        val curAudio = st.audioPlayerState
        val isSameTrack = curAudio.track?.audioKey == key && curAudio.track.entry.driveFileId == entry.driveFileId
        if (isSameTrack && curAudio.status != AudioPlaybackStatus.ERROR && curAudio.status != AudioPlaybackStatus.IDLE) {
            toggleActiveAudioPlayPause()
            return
        }

        val bookMeta = st.catalog?.books?.find { it.bookId == bookId }
        val sub = unit?.subtopics?.getOrNull(subtopicIndex)
        val resolvedUnitNum = unit?.unitNumber ?: entry.unitNumber.takeIf { it >= 1 } ?: AudioRepository.parseUnitNumber(unitId, 1)
        val track = ActiveAudioTrack(
            audioKey = key,
            entry = entry,
            bookTitle = bookMeta?.titleId ?: bookId,
            unitNumber = resolvedUnitNum,
            unitTitle = unit?.titleId ?: unitId,
            subtopicTitleAr = sub?.titleAr ?: entry.titleAr,
            subtopicTitleId = sub?.titleId ?: entry.titleId.ifBlank { "Sub-bab ${subtopicIndex + 1}" },
            bookPage = sub?.bookPage ?: unit?.bookPageStart ?: 1
        )

        audioLoadJob?.cancel()
        releaseMediaPlayer()
        val speed = _uiState.value.audioPlayerState.playbackSpeed

        _uiState.update {
            it.copy(
                audioPlayerState = AudioPlayerState(
                    track = track,
                    status = AudioPlaybackStatus.LOADING,
                    currentPositionMs = 0L,
                    durationMs = entry.durationSec * 1000L,
                    playbackSpeed = speed,
                    isOfflineSource = st.cachedAudioIds.contains(entry.driveFileId),
                    errorMessage = ""
                )
            )
        }

        audioLoadJob = viewModelScope.launch {
            try {
                val (file, _) = if (entry.packDriveFileId.isNotBlank()) {
                    audioRepo.getOrDownloadPackAudioFile(
                        cacheKey = entry.driveFileId,
                        bookId = entry.bookId,
                        unitNumber = resolvedUnitNum,
                        subtopicIndex = entry.subtopicIndex,
                        packDriveFileId = entry.packDriveFileId
                    )
                } else {
                    audioRepo.getOrDownloadAudioFile(entry.driveFileId)
                }
                refreshAudioCacheStats()
                val mp = MediaPlayer().apply {
                    setAudioAttributes(
                        AudioAttributes.Builder()
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .build()
                    )
                    setDataSource(file.absolutePath)
                    prepare()
                }
                mediaPlayer = mp
                val durMs = mp.duration.toLong().coerceAtLeast(0L)
                mp.setOnCompletionListener {
                    audioProgressJob?.cancel()
                    abandonPlaybackAudioFocus()
                    runCatching { mp.seekTo(0) }
                    _uiState.update { cur ->
                        cur.copy(
                            audioPlayerState = cur.audioPlayerState.copy(
                                status = AudioPlaybackStatus.PAUSED,
                                currentPositionMs = 0L
                            )
                        )
                    }
                }
                mp.setOnErrorListener { _, _, _ ->
                    audioProgressJob?.cancel()
                    _uiState.update { cur ->
                        cur.copy(
                            audioPlayerState = cur.audioPlayerState.copy(
                                status = AudioPlaybackStatus.ERROR,
                                errorMessage = "Gagal memutar file audio. Periksa format file di Google Drive."
                            )
                        )
                    }
                    true
                }
                requestPlaybackAudioFocus()
                runCatching { mp.playbackParams = mp.playbackParams.setSpeed(speed) }
                mp.start()
                _uiState.update { cur ->
                    cur.copy(
                        audioPlayerState = cur.audioPlayerState.copy(
                            track = track,
                            status = AudioPlaybackStatus.PLAYING,
                            currentPositionMs = 0L,
                            durationMs = durMs,
                            isOfflineSource = true,
                            errorMessage = ""
                        )
                    )
                }
                startAudioProgressTicker()
            } catch (e: Exception) {
                releaseMediaPlayer()
                _uiState.update { cur ->
                    cur.copy(
                        audioPlayerState = cur.audioPlayerState.copy(
                            track = track,
                            status = AudioPlaybackStatus.ERROR,
                            errorMessage = e.message ?: "Gagal memuat audio dari Google Drive."
                        )
                    )
                }
            }
        }
    }

    fun toggleActiveAudioPlayPause() {
        val cur = _uiState.value.audioPlayerState
        val track = cur.track ?: return
        if (cur.status == AudioPlaybackStatus.ERROR || mediaPlayer == null) {
            playOrToggleSubtopicAudio(track.entry.bookId, track.entry.unitId, track.entry.subtopicIndex)
            return
        }
        val mp = mediaPlayer ?: return
        try {
            if (mp.isPlaying) {
                mp.pause()
                audioProgressJob?.cancel()
                abandonPlaybackAudioFocus()
                _uiState.update {
                    it.copy(audioPlayerState = it.audioPlayerState.copy(status = AudioPlaybackStatus.PAUSED))
                }
            } else {
                requestPlaybackAudioFocus()
                runCatching { mp.playbackParams = mp.playbackParams.setSpeed(cur.playbackSpeed) }
                mp.start()
                _uiState.update {
                    it.copy(audioPlayerState = it.audioPlayerState.copy(status = AudioPlaybackStatus.PLAYING))
                }
                startAudioProgressTicker()
            }
        } catch (_: Exception) {
            playOrToggleSubtopicAudio(track.entry.bookId, track.entry.unitId, track.entry.subtopicIndex)
        }
    }

    fun seekAudioToMs(targetMs: Long) {
        val mp = mediaPlayer ?: return
        val dur = _uiState.value.audioPlayerState.durationMs
        val clamped = targetMs.coerceIn(0L, dur.coerceAtLeast(0L))
        runCatching { mp.seekTo(clamped.toInt()) }
        _uiState.update {
            it.copy(audioPlayerState = it.audioPlayerState.copy(currentPositionMs = clamped))
        }
    }

    fun cycleAudioSpeed() {
        val steps = listOf(0.75f, 1.0f, 1.25f, 1.5f)
        val curSpeed = _uiState.value.audioPlayerState.playbackSpeed
        val idx = steps.indexOfFirst { kotlin.math.abs(it - curSpeed) < 0.05f }
        val nextSpeed = steps[(idx + 1) % steps.size]
        _uiState.update {
            it.copy(audioPlayerState = it.audioPlayerState.copy(playbackSpeed = nextSpeed))
        }
        val mp = mediaPlayer
        if (mp != null && runCatching { mp.isPlaying }.getOrDefault(false)) {
            runCatching { mp.playbackParams = mp.playbackParams.setSpeed(nextSpeed) }
        }
    }

    fun stopAudio() {
        audioLoadJob?.cancel()
        releaseMediaPlayer()
        val speed = _uiState.value.audioPlayerState.playbackSpeed
        _uiState.update {
            it.copy(audioPlayerState = AudioPlayerState(playbackSpeed = speed))
        }
    }

    fun jumpToActiveAudioSubtopic() {
        val track = _uiState.value.audioPlayerState.track ?: return
        val bookId = track.entry.bookId
        val unitId = track.entry.unitId
        if (isMaterialLocked(bookId, unitId)) return
        val unit = _uiState.value.booksData[bookId]?.units?.get(unitId) ?: return
        val sub = unit.subtopics.getOrNull(track.entry.subtopicIndex)
        val targetPage = sub?.bookPage ?: track.bookPage
        val pageIdx = unit.pages.indexOfFirst { it.bookPage >= targetPage }.coerceAtLeast(0)
        _uiState.update {
            it.copy(
                currentBookId = bookId,
                currentUnitId = unitId,
                currentPageIdx = pageIdx,
                selectedSubtopicIdx = track.entry.subtopicIndex,
                kajianSelectionKind = null,
                pendingScrollSentence = null,
                screen = AppScreen.READER
            )
        }
        persistState()
    }

    fun saveSubtopicAudio(
        bookId: String,
        unitId: String,
        subtopicIndex: Int,
        driveLinkInput: String,
        summaryTextArInput: String
    ): Pair<Boolean, String> {
        if (_uiState.value.currentUser?.isAdmin != true) {
            return false to "Memerlukan sesi Super Admin."
        }
        val fileId = SyncRepository.extractDriveFileId(driveLinkInput)
            ?: return false to "Link atau File ID Google Drive tidak valid."
        val unit = _uiState.value.booksData[bookId]?.units?.get(unitId)
        val sub = unit?.subtopics?.getOrNull(subtopicIndex)
        val key = subtopicAudioKey(bookId, unitId, subtopicIndex)
        val entry = SubtopicAudioEntry(
            bookId = bookId,
            unitId = unitId,
            subtopicIndex = subtopicIndex,
            driveFileId = fileId,
            driveUrl = SyncRepository.buildDriveViewUrl(fileId),
            titleAr = sub?.titleAr.orEmpty(),
            titleId = sub?.titleId.orEmpty(),
            summaryTextAr = summaryTextArInput.trim(),
            updatedAt = todayIso(),
            updatedBy = _uiState.value.currentUser?.name ?: "Super Admin"
        )
        _uiState.update { cur ->
            val next = cur.accessConfig.subtopicAudios.toMutableMap()
            next[key] = entry
            cur.copy(accessConfig = cur.accessConfig.copy(subtopicAudios = next))
        }
        pushAccessConfig()
        Toast.makeText(getApplication(), "Audio sub-bab disimpan ke server.", Toast.LENGTH_SHORT).show()
        return true to "Tersimpan"
    }

    fun deleteSubtopicAudio(bookId: String, unitId: String, subtopicIndex: Int) {
        if (_uiState.value.currentUser?.isAdmin != true) return
        val key = subtopicAudioKey(bookId, unitId, subtopicIndex)
        if (_uiState.value.audioPlayerState.track?.audioKey == key) {
            stopAudio()
        }
        _uiState.update { cur ->
            cur.copy(
                accessConfig = cur.accessConfig.copy(
                    subtopicAudios = cur.accessConfig.subtopicAudios - key
                )
            )
        }
        pushAccessConfig()
        Toast.makeText(getApplication(), "Audio sub-bab dihapus.", Toast.LENGTH_SHORT).show()
    }

    fun importBulkSubtopicAudios(rawJson: String): Pair<Boolean, String> {
        if (_uiState.value.currentUser?.isAdmin != true) {
            return false to "Memerlukan sesi Super Admin."
        }
        return try {
            val (parsed, skipped) = SyncRepository.parseBulkSubtopicAudios(rawJson)
            if (parsed.isEmpty()) {
                return false to "Tidak ada entri audio sub-bab valid yang ditemukan dalam JSON."
            }
            val booksData = _uiState.value.booksData
            val enriched = parsed.mapValues { (_, entry) ->
                val sub = booksData[entry.bookId]?.units?.get(entry.unitId)?.subtopics?.getOrNull(entry.subtopicIndex)
                entry.copy(
                    titleAr = entry.titleAr.ifBlank { sub?.titleAr.orEmpty() },
                    titleId = entry.titleId.ifBlank { sub?.titleId.orEmpty() },
                    updatedAt = entry.updatedAt.ifBlank { todayIso() },
                    updatedBy = "Super Admin"
                )
            }
            val msg = "Berhasil mengimpor ${enriched.size} audio sub-bab${if (skipped > 0) " ($skipped dilewati)" else ""} dan menyinkronkannya ke server."
            _uiState.update { cur ->
                cur.copy(
                    accessConfig = cur.accessConfig.copy(
                        subtopicAudios = cur.accessConfig.subtopicAudios + enriched
                    ),
                    bulkAudioMessage = msg
                )
            }
            pushAccessConfig()
            Toast.makeText(getApplication(), msg, Toast.LENGTH_SHORT).show()
            true to msg
        } catch (_: Exception) {
            false to "Format JSON tidak valid. Pastikan seluruh JSON hasil Google Apps Script tersalin lengkap."
        }
    }

    fun formatAudioTimeMs(ms: Long): String {
        val totalSec = (ms / 1000L).coerceAtLeast(0L)
        val h = totalSec / 3600L
        val m = (totalSec % 3600L) / 60L
        val s = totalSec % 60L
        return if (h > 0) {
            String.format(Locale.US, "%d:%02d:%02d", h, m, s)
        } else {
            String.format(Locale.US, "%02d:%02d", m, s)
        }
    }

    fun formatAudioBytes(bytes: Long): String {
        if (bytes <= 0L) return "0 KB"
        if (bytes < 1024L * 1024L) {
            return "${(bytes / 1024L).coerceAtLeast(1L)} KB"
        }
        return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
    }

    private fun startAudioProgressTicker() {
        audioProgressJob?.cancel()
        audioProgressJob = viewModelScope.launch {
            while (isActive) {
                val mp = mediaPlayer ?: break
                val playing = runCatching { mp.isPlaying }.getOrDefault(false)
                if (!playing) break
                val pos = runCatching { mp.currentPosition.toLong() }.getOrDefault(0L)
                val dur = runCatching { mp.duration.toLong() }.getOrDefault(0L)
                _uiState.update { cur ->
                    cur.copy(
                        audioPlayerState = cur.audioPlayerState.copy(
                            currentPositionMs = pos.coerceAtLeast(0L),
                            durationMs = if (dur > 0L) dur else cur.audioPlayerState.durationMs
                        )
                    )
                }
                delay(250L)
            }
        }
    }

    private fun releaseMediaPlayer() {
        audioProgressJob?.cancel()
        audioProgressJob = null
        abandonPlaybackAudioFocus()
        mediaPlayer?.let { mp ->
            runCatching {
                if (mp.isPlaying) mp.stop()
            }
            runCatching { mp.reset() }
            runCatching { mp.release() }
        }
        mediaPlayer = null
    }
}
