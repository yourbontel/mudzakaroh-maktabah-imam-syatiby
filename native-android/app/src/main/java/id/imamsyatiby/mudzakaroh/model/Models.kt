package id.imamsyatiby.mudzakaroh.model

enum class AppTheme(val label: String) {
    LIGHT("Terang"),
    CREAM("Krem"),
    DARK("Gelap")
}

enum class ReaderMode(val label: String) {
    ARABIC("Arab"),
    BILINGUAL("Dwibahasa"),
    INDONESIAN("Indo")
}

enum class ArabicFontChoice(val label: String) {
    NASKH("Naskh"),
    PLEX("Plex"),
    TAJAWAL("Tajawal")
}

enum class AppScreen {
    LIBRARY,
    TOC,
    READER,
    QUIZ,
    PROGRESS
}

enum class SyncStatus {
    IDLE,
    SYNCING,
    SYNCED,
    OFFLINE,
    ERROR
}

enum class UpdateStatus {
    IDLE,
    CHECKING,
    AVAILABLE,
    UPDATING,
    UP_TO_DATE,
    ERROR
}

data class BookPackageMeta(
    val filename: String,
    val sizeKb: Int,
    val dataVersion: String = "",
    val url: String = "",
    val downloadUrl: String = "",
    val sha256: String = ""
)

data class InstalledBookMeta(
    val filename: String = "",
    val sizeKb: Int = 0,
    val dataVersion: String = ""
) {
    fun signature(): String = "$filename|$dataVersion|$sizeKb"
}

data class BookCatalogStats(
    val totalModules: Int,
    val totalUnits: Int,
    val totalPages: Int,
    val totalExercises: Int
)

data class BookMeta(
    val bookId: String,
    val category: String,
    val titleAr: String,
    val titleId: String,
    val authorAr: String,
    val authorId: String,
    val publisher: String,
    val stats: BookCatalogStats,
    val pkg: BookPackageMeta
)

data class LibraryCatalog(
    val schemaVersion: String,
    val appName: String,
    val updatedAt: String,
    val categories: List<String>,
    val books: List<BookMeta>
)

data class Subtopic(
    val titleAr: String,
    val titleId: String,
    val bookPage: Int,
    val audioId: String = "",
    val audioUrl: String = "",
    val durationSec: Int = 0,
    val audioScriptAr: String = "",
    val audioSummaryId: String = "",
    val audioVoice: String = ""
)

data class BookPage(
    val bookPage: Int,
    val textAr: String,
    val textId: String
)

data class Exercise(
    val id: String,
    val questionAr: String,
    val questionId: String,
    val optionsAr: List<String>,
    val optionsId: List<String>,
    val correctIndex: Int,
    val explanationAr: String,
    val explanationId: String
)

data class UnitSummary(
    val unitId: String,
    val unitNumber: Int,
    val titleAr: String,
    val titleId: String,
    val bookPageStart: Int,
    val bookPageEnd: Int,
    val pageCount: Int,
    val exerciseCount: Int,
    val subtopics: List<Subtopic> = emptyList()
)

data class TocModule(
    val moduleId: String,
    val moduleNumber: Int,
    val titleAr: String,
    val titleId: String,
    val bookPageStart: Int,
    val bookPageEnd: Int,
    val unitCount: Int,
    val units: List<UnitSummary>
)

data class BookToc(
    val stats: BookCatalogStats,
    val modules: List<TocModule>
)

data class UnitData(
    val unitId: String,
    val unitNumber: Int,
    val moduleId: String,
    val titleAr: String,
    val titleId: String,
    val bookPageStart: Int,
    val bookPageEnd: Int,
    val subtopics: List<Subtopic>,
    val pages: List<BookPage>,
    val exercises: List<Exercise>
)

data class BookData(
    val toc: BookToc,
    val units: Map<String, UnitData>
)

data class BookmarkItem(
    val bookId: String,
    val unitId: String,
    val pageIdx: Int,
    val bookPage: Int,
    val unitNumber: Int,
    val unitTitle: String,
    val bookTitle: String,
    val category: String,
    val savedAt: String
)

data class FlaggedQuestionItem(
    val bookId: String,
    val unitId: String,
    val exId: String,
    val exIdx: Int,
    val reason: String,
    val note: String,
    val createdAt: String
)

data class UserAccount(
    val username: String,
    val name: String,
    val classCode: String,
    val isAdmin: Boolean = false,
    val canAdmin: Boolean = false
)

enum class KajianMarkerKind {
    PLANNED,
    COMPLETED
}

data class PendingScrollSentence(
    val lang: String,
    val index: Int
)

data class KajianMarkerEntry(
    val unitId: String,
    val unitNumber: Int,
    val unitTitle: String,
    val unitTitleAr: String = "",
    val subtopicTitle: String = "",
    val bookPage: Int,
    val pageIdx: Int,
    val sentenceIndex: Int? = null,
    val sentenceLang: String = "ar",
    val sentenceText: String = "",
    val note: String = "",
    val updatedAt: String = "",
    val updatedBy: String = ""
)

data class BookKajianMarkers(
    val planned: KajianMarkerEntry? = null,
    val completed: KajianMarkerEntry? = null
)

data class SubtopicAudioEntry(
    val bookId: String,
    val unitId: String,
    val subtopicIndex: Int,
    val driveFileId: String,
    val driveUrl: String = "",
    val packDriveFileId: String = "",
    val unitNumber: Int = 0,
    val titleAr: String = "",
    val titleId: String = "",
    val durationSec: Int = 0,
    val summaryTextAr: String = "",
    val updatedAt: String = "",
    val updatedBy: String = ""
)

data class AudioPackItem(
    val part: Int,
    val unitStart: Int,
    val unitEnd: Int,
    val trackCount: Int,
    val filename: String,
    val sizeBytes: Long,
    val driveFileId: String,
    val viewUrl: String = ""
)

data class BookAudioPackConfig(
    val totalTracks: Int,
    val totalDurationSec: Double = 0.0,
    val packages: List<AudioPackItem>
)

data class AudioManifest(
    val schemaVersion: String = "2.0",
    val updatedAt: String = "",
    val voice: String = "",
    val format: String = "",
    val totalTracks: Int = 0,
    val totalDurationSec: Double = 0.0,
    val driveFolderUrl: String = "",
    val books: Map<String, BookAudioPackConfig> = emptyMap()
)

enum class AudioPlaybackStatus {
    IDLE,
    LOADING,
    PLAYING,
    PAUSED,
    ERROR
}

data class ActiveAudioTrack(
    val audioKey: String,
    val entry: SubtopicAudioEntry,
    val bookTitle: String,
    val unitNumber: Int,
    val unitTitle: String,
    val subtopicTitleAr: String,
    val subtopicTitleId: String,
    val bookPage: Int
)

data class AudioPlayerState(
    val track: ActiveAudioTrack? = null,
    val status: AudioPlaybackStatus = AudioPlaybackStatus.IDLE,
    val currentPositionMs: Long = 0L,
    val durationMs: Long = 0L,
    val playbackSpeed: Float = 1.0f,
    val isOfflineSource: Boolean = false,
    val errorMessage: String = ""
)

data class AccessConfig(
    val updatedAt: String = "",
    val lockedBooks: Set<String> = emptySet(),
    val lockedMaterials: Set<String> = emptySet(),
    val lockedQuizzes: Set<String> = emptySet(),
    val kajianMarkers: Map<String, BookKajianMarkers> = emptyMap(),
    val subtopicAudios: Map<String, SubtopicAudioEntry> = emptyMap()
)

data class VersionManifest(
    val version: String,
    val versionCode: Int = 1,
    val releasedAt: String = "",
    val apkUrl: String = "",
    val releaseUrl: String = "",
    val notes: String = "",
    val sha256: String = ""
)

data class ScoreUnitSummary(
    val unitNumber: Int,
    val unitTitle: String,
    val correct: Int,
    val answered: Int,
    val total: Int,
    val score: Int
)

data class ScoreBookSummary(
    val bookTitle: String,
    val category: String,
    val correct: Int,
    val answered: Int,
    val totalQuestions: Int,
    val score: Int,
    val completedUnits: Int,
    val units: Map<String, ScoreUnitSummary> = emptyMap()
)

data class ScoreSummaryPayload(
    val totalCorrect: Int = 0,
    val totalAnswered: Int = 0,
    val totalQuestions: Int = 0,
    val score: Int = 0,
    val completedUnits: Int = 0,
    val books: Map<String, ScoreBookSummary> = emptyMap()
)

data class LeaderboardEntry(
    val participantKey: String = "",
    val isMe: Boolean = false,
    val username: String = "",
    val name: String,
    val classCode: String,
    val totalCorrect: Int,
    val totalAnswered: Int,
    val totalQuestions: Int,
    val score: Int,
    val completedUnits: Int,
    val books: Map<String, ScoreBookSummary> = emptyMap(),
    val updatedAt: String = ""
)

data class AdminManagedUser(
    val id: Int,
    val username: String,
    val name: String,
    val classCode: String,
    val isAdmin: Boolean = false,
    val createdAt: String = ""
)

data class CloudProgress(
    val completedUnits: Set<String> = emptySet(),
    val quizAnswers: Map<String, Map<Int, Int>> = emptyMap(),
    val bookmarks: Map<String, BookmarkItem> = emptyMap(),
    val flaggedQuestions: Map<String, FlaggedQuestionItem> = emptyMap(),
    val scoreSummary: ScoreSummaryPayload? = null
)
