export interface BookPackageMeta {
  filename: string;
  size_kb: number;
  data_version?: string;
  url?: string;
  drive_file_id?: string;
  download_url?: string;
  view_url?: string;
  sha256?: string;
}

export interface InstalledBookMeta {
  filename: string;
  data_version: string;
  size_kb: number;
}

export interface BookCatalogStats {
  total_modules: number;
  total_units: number;
  total_subtopics?: number;
  total_pages?: number;
  total_book_pages?: number;
  total_exercises: number;
  exercise_distribution?: string;
}

export interface BookMeta {
  book_id: string;
  category: string;
  title_ar: string;
  title_id: string;
  author_ar: string;
  author_id: string;
  publisher: string;
  stats: BookCatalogStats;
  package: BookPackageMeta;
}

export interface LibraryCatalog {
  schema_version: string;
  app_name: string;
  updated_at: string;
  categories: string[];
  books: BookMeta[];
}

export interface Subtopic {
  title_ar: string;
  title_id: string;
  book_page: number;
  audio_id?: string;
  audio_url?: string;
  duration_sec?: number;
  estimated_duration_sec?: number;
  audio_script_ar?: string;
  audio_summary_id?: string;
  audio_voice?: string;
}

export interface BookPage {
  book_page: number;
  text_ar: string;
  text_id: string;
}

export interface Exercise {
  id: string;
  question_ar: string;
  question_id: string;
  options_ar: string[];
  options_id: string[];
  correct_index: number;
  explanation_ar: string;
  explanation_id: string;
}

export interface UnitSummary {
  unit_id: string;
  unit_number: number;
  title_ar: string;
  title_id: string;
  book_page_start: number;
  book_page_end: number;
  page_count: number;
  exercise_count: number;
  subtopics?: Subtopic[];
}

export interface TocModule {
  module_id: string;
  module_number: number;
  title_ar: string;
  title_id: string;
  book_page_start: number;
  book_page_end: number;
  unit_count: number;
  units: UnitSummary[];
}

export interface BookToc {
  schema_version?: string;
  book?: Record<string, unknown>;
  stats: BookCatalogStats;
  modules: TocModule[];
}

export interface UnitData {
  unit_id: string;
  unit_number: number;
  module_id: string;
  module_title_ar?: string;
  module_title_id?: string;
  title_ar: string;
  title_id: string;
  book_page_start: number;
  book_page_end: number;
  subtopics?: Subtopic[];
  pages: BookPage[];
  exercises: Exercise[];
}

export interface BookData {
  toc: BookToc;
  units: Record<string, UnitData>;
}

export interface BookmarkItem {
  bookId: string;
  unitId: string;
  pageIdx: number;
  bookPage: number;
  unitNumber: number;
  unitTitle: string;
  bookTitle: string;
  category: string;
  savedAt: string;
}

export interface FlaggedQuestionItem {
  bookId: string;
  unitId: string;
  exId: string;
  exIdx: number;
  reason: string;
  note: string;
  createdAt: string;
}

export type KajianMarkerKind = 'planned' | 'completed';
export type KajianSentenceLang = 'ar' | 'id';

export interface KajianMarkerEntry {
  unitId: string;
  unitNumber: number;
  unitTitle: string;
  unitTitleAr?: string;
  subtopicTitle?: string;
  bookPage: number;
  pageIdx: number;
  sentenceIndex?: number | null;
  sentenceLang?: KajianSentenceLang;
  sentenceText?: string;
  note: string;
  updatedAt: string;
  updatedBy: string;
}

export interface BookKajianMarkers {
  planned?: KajianMarkerEntry;
  completed?: KajianMarkerEntry;
}

export interface SubtopicAudioEntry {
  bookId: string;
  unitId: string;
  subtopicIndex: number;
  driveFileId: string;
  driveUrl?: string;
  packDriveFileId?: string;
  unitNumber?: number;
  titleAr?: string;
  titleId?: string;
  durationSec?: number;
  summaryTextAr?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AudioPackItem {
  part: number;
  units: [number, number];
  track_count: number;
  filename: string;
  size_bytes: number;
  drive_file_id: string;
  download_url?: string;
  view_url?: string;
}

export interface BookAudioPackConfig {
  total_tracks: number;
  total_duration_sec?: number;
  packages: AudioPackItem[];
}

export interface AudioManifest {
  schema_version: string;
  cache_version?: string;
  updated_at: string;
  language: string;
  voice?: string;
  format: string;
  total_tracks: number;
  total_duration_sec?: number;
  drive_folder_url: string;
  books: Record<string, BookAudioPackConfig>;
}

export type AudioPlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export interface CurrentUser {
  role: 'student' | 'admin';
  isAdmin?: boolean;
  canAdmin?: boolean;
  username: string;
  name: string;
  classCode: string;
}

export type ReaderTheme = 'light' | 'cream' | 'dark';
export type ReaderMode = 'ar' | 'bilingual' | 'id';
export type ReaderFont = 'naskh' | 'plex' | 'tajawal';
export type ScreenName = 'library' | 'toc' | 'reader' | 'quiz' | 'progress';
export type UpdateStatus = 'idle' | 'checking' | 'available' | 'updating' | 'uptodate' | 'error';

export interface VersionManifest {
  version: string;
  versionCode?: number;
  released_at?: string;
  min_native_version?: string;
  bundle_url?: string;
  catalog_url?: string;
  notes?: string;
  sha256?: string;
}

export interface ScoreUnitSummary {
  unitNumber: number;
  unitTitle: string;
  correct: number;
  answered: number;
  total: number;
  score: number;
}

export interface ScoreBookSummary {
  bookTitle: string;
  category: string;
  correct: number;
  answered: number;
  totalQuestions: number;
  score: number;
  completedUnits: number;
  units: Record<string, ScoreUnitSummary>;
}

export interface ScoreSummaryPayload {
  totalCorrect: number;
  totalAnswered: number;
  totalQuestions: number;
  score: number;
  completedUnits: number;
  books: Record<string, ScoreBookSummary>;
}

export interface LeaderboardEntry {
  participantKey?: string;
  isMe?: boolean;
  username?: string;
  name: string;
  classCode: string;
  totalCorrect: number;
  totalAnswered: number;
  totalQuestions: number;
  score: number;
  completedUnits: number;
  books: Record<string, ScoreBookSummary>;
  updatedAt: string;
}

export interface AdminManagedUser {
  id: number;
  username: string;
  name: string;
  classCode: string;
  isAdmin: boolean;
  createdAt: string;
}
