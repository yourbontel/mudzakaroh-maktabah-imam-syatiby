import {
  DEFAULT_AUDIO_MANIFEST,
  audioCache,
  buildDriveViewUrl,
  extractDriveFileId,
  findAudioPackForUnit,
  loadAudioManifest,
  packTrackCacheKey,
  parseBulkAudioJson,
  parseUnitNumberFromId
} from '../services/audioCache';
import { audioPlayer } from '../services/audioPlayer';
import { bookStorage, isBookDataOutdated } from '../services/bookStorage';
import { downloadAndExtractBook, fetchLibraryCatalog } from '../services/libraryService';
import {
  ApiHttpError,
  type CloudAccessConfig,
  type CloudProgressPayload,
  syncService
} from '../services/syncService';
import {
  compareSemver,
  fetchRemoteVersionManifest,
  installOtaBundle
} from '../services/updaterService';
import { toArabicDigits, truncateSnippet } from '../utils/formatters';
import type {
  AdminManagedUser,
  AudioManifest,
  BookData,
  BookKajianMarkers,
  BookMeta,
  BookmarkItem,
  CurrentUser,
  FlaggedQuestionItem,
  InstalledBookMeta,
  KajianMarkerKind,
  KajianSentenceLang,
  LeaderboardEntry,
  LibraryCatalog,
  ReaderFont,
  ReaderMode,
  ReaderTheme,
  ScoreBookSummary,
  ScoreSummaryPayload,
  ScoreUnitSummary,
  ScreenName,
  SubtopicAudioEntry,
  UnitData,
  UpdateStatus,
  VersionManifest
} from '../types/library';

export const APP_VERSION = '2.1.15';
export const STORAGE_KEY = 'mudzakaroh_maktabah_v1_state';

export const FLAG_REASONS = [
  'Kunci jawaban keliru',
  'Typo / Bahasa Arab',
  'Terjemahan kurang tepat',
  'Tidak sesuai kitab'
];

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface AudioEditorTarget {
  bookId: string;
  unitId: string;
  subtopicIndex: number;
  titleAr: string;
  titleId: string;
  bookPage: number;
}

interface SavedState {
  currentBookId?: string;
  currentUnitId?: string;
  currentPageIdx?: number;
  readerMode?: ReaderMode;
  arabicFontSize?: number;
  readerFont?: ReaderFont;
  readerTheme?: ReaderTheme;
  translateAllQuiz?: boolean;
  downloadedBooks?: string[];
  completedUnits?: string[];
  quizAnswers?: Record<string, Record<number, number>>;
  flaggedQuestions?: Record<string, FlaggedQuestionItem>;
  lockedBooks?: string[];
  lockedMaterials?: string[];
  lockedQuizzes?: string[];
  kajianMarkers?: Record<string, BookKajianMarkers>;
  subtopicAudios?: Record<string, SubtopicAudioEntry>;
  currentUser?: CurrentUser | null;
  registeredStudents?: unknown;
  bookmarks?: Record<string, BookmarkItem>;
  showHarakat?: boolean;
  autoUpdateEnabled?: boolean;
  appVersion?: string;
  authToken?: string;
  lastSyncedUsername?: string;
  syncPending?: boolean;
  lastSyncAt?: string;
}

function loadSaved(): SavedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as SavedState;
  } catch {
    // Ignore invalid JSON
  }
  return null;
}

const saved = loadSaved();
const hasStoredToken = Boolean(saved?.authToken && typeof saved.authToken === 'string' && saved.authToken.trim());

export interface AppState {
  catalog: LibraryCatalog | null;
  booksData: Record<string, BookData>;
  loadError: string;
  screen: ScreenName;
  selectedCategory: string;
  libSearch: string;
  tocSearch: string;
  currentBookId: string;
  currentUnitId: string;
  currentPageIdx: number;
  expandedModules: Set<string>;
  readerMode: ReaderMode;
  arabicFontSize: number;
  readerFont: ReaderFont;
  showHarakat: boolean;
  bookmarks: Record<string, BookmarkItem>;
  autoUpdateEnabled: boolean;
  appVersion: string;
  remoteManifest: VersionManifest | null;
  updateStatus: UpdateStatus;
  updateProgress: number;
  updateMessage: string;
  readerTheme: ReaderTheme;
  translateAllQuiz: boolean;
  translatedQuestions: Record<string, boolean>;
  downloadedBooks: Set<string>;
  installedBookMeta: Record<string, InstalledBookMeta>;
  downloadingBookId: string | null;
  downloadProgress: number;
  downloadError: string;
  completedUnits: Set<string>;
  quizAnswers: Record<string, Record<number, number>>;
  flaggedQuestions: Record<string, FlaggedQuestionItem>;
  openFlagKey: string | null;
  draftFlagReason: string;
  draftFlagNote: string;
  copiedReport: boolean;
  isSuperAdmin: boolean;
  showAdminModal: boolean;
  adminPinInput: string;
  adminPinError: string;
  lockedBooks: Set<string>;
  lockedMaterials: Set<string>;
  lockedQuizzes: Set<string>;
  kajianMarkers: Record<string, BookKajianMarkers>;
  subtopicAudios: Record<string, SubtopicAudioEntry>;
  selectedSubtopicIdx: number | null;
  expandedAudioTranscriptKey: string | null;
  cachedAudioIds: Set<string>;
  audioManifest: AudioManifest;
  audioCacheCount: number;
  audioCacheBytes: number;
  audioEditorTarget: AudioEditorTarget | null;
  audioDraftLink: string;
  audioDraftTranscript: string;
  audioDraftError: string;
  showBulkAudioModal: boolean;
  bulkAudioInput: string;
  bulkAudioError: string;
  bulkAudioMessage: string;
  kajianSelectionKind: KajianMarkerKind | null;
  kajianEditorKind: KajianMarkerKind | null;
  kajianDraftNote: string;
  kajianDraftSentenceIdx: number | null;
  kajianDraftSentenceLang: KajianSentenceLang;
  kajianDraftSentenceText: string;
  pendingScrollSentence: { lang: KajianSentenceLang; index: number } | null;
  copiedKajianBookId: string | null;
  copiedAccessConfig: boolean;
  currentUser: CurrentUser | null;
  loginTab: 'student' | 'admin';
  studentAuthMode: 'login' | 'register';
  loginUsername: string;
  loginPassword: string;
  regName: string;
  regUsername: string;
  regClass: string;
  regPassword: string;
  loginError: string;
  loginNotice: string;
  confirmReset: boolean;
  authToken: string;
  lastSyncedUsername: string;
  syncStatus: SyncStatus;
  syncPending: boolean;
  lastSyncAt: string;
  syncMessage: string;
  authLoading: boolean;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  leaderboardError: string;
  leaderboardBookFilter: string;
  expandedLeaderboardUser: string | null;
  adminUsers: AdminManagedUser[];
  adminUsersLoading: boolean;
  adminUsersError: string;
  adminUserSearch: string;
  resetTargetUser: AdminManagedUser | null;
  resetNewPassword: string;
  resetPasswordLoading: boolean;
  resetPasswordMessage: string;
  showChangeAdminPinModal: boolean;
  changePinCurrent: string;
  changePinNew: string;
  changePinConfirm: string;
  changePinLoading: boolean;
  changePinError: string;
  changePinSuccessMessage: string;
}

export const state: AppState = {
  catalog: null,
  booksData: {},
  loadError: '',
  screen: 'library',
  selectedCategory: 'Semua',
  libSearch: '',
  tocSearch: '',
  currentBookId: saved?.currentBookId || 'ushul_fiqh_sulami',
  currentUnitId: saved?.currentUnitId || 'unit_01',
  currentPageIdx: typeof saved?.currentPageIdx === 'number' ? saved.currentPageIdx : 0,
  expandedModules: new Set(['mod_00']),
  readerMode: saved?.readerMode || 'bilingual',
  arabicFontSize: saved?.arabicFontSize || 22,
  readerFont: saved?.readerFont || 'naskh',
  showHarakat: typeof saved?.showHarakat === 'boolean' ? saved.showHarakat : true,
  bookmarks: saved?.bookmarks || {},
  autoUpdateEnabled: typeof saved?.autoUpdateEnabled === 'boolean' ? saved.autoUpdateEnabled : true,
  appVersion: APP_VERSION,
  remoteManifest: null,
  updateStatus: 'idle',
  updateProgress: 0,
  updateMessage: '',
  readerTheme:
    saved?.readerTheme && ['light', 'cream', 'dark'].includes(saved.readerTheme)
      ? saved.readerTheme
      : 'cream',
  translateAllQuiz: typeof saved?.translateAllQuiz === 'boolean' ? saved.translateAllQuiz : false,
  translatedQuestions: {},
  downloadedBooks: new Set(),
  installedBookMeta: {},
  downloadingBookId: null,
  downloadProgress: 0,
  downloadError: '',
  completedUnits: new Set(saved?.completedUnits || []),
  quizAnswers: saved?.quizAnswers || {},
  flaggedQuestions: saved?.flaggedQuestions || {},
  openFlagKey: null,
  draftFlagReason: FLAG_REASONS[0],
  draftFlagNote: '',
  copiedReport: false,
  isSuperAdmin: Boolean(
    hasStoredToken && saved?.currentUser && (saved.currentUser.isAdmin || saved.currentUser.role === 'admin')
  ),
  showAdminModal: false,
  adminPinInput: '',
  adminPinError: '',
  lockedBooks: new Set(saved?.lockedBooks || []),
  lockedMaterials: new Set(saved?.lockedMaterials || []),
  lockedQuizzes: new Set(saved?.lockedQuizzes || []),
  kajianMarkers: saved?.kajianMarkers || {},
  subtopicAudios: saved?.subtopicAudios || {},
  selectedSubtopicIdx: null,
  expandedAudioTranscriptKey: null,
  cachedAudioIds: new Set(),
  audioManifest: DEFAULT_AUDIO_MANIFEST,
  audioCacheCount: 0,
  audioCacheBytes: 0,
  audioEditorTarget: null,
  audioDraftLink: '',
  audioDraftTranscript: '',
  audioDraftError: '',
  showBulkAudioModal: false,
  bulkAudioInput: '',
  bulkAudioError: '',
  bulkAudioMessage: '',
  kajianSelectionKind: null,
  kajianEditorKind: null,
  kajianDraftNote: '',
  kajianDraftSentenceIdx: null,
  kajianDraftSentenceLang: 'ar',
  kajianDraftSentenceText: '',
  pendingScrollSentence: null,
  copiedKajianBookId: null,
  copiedAccessConfig: false,
  currentUser: hasStoredToken ? (saved?.currentUser || null) : null,
  loginTab: 'student',
  studentAuthMode: 'login',
  loginUsername: '',
  loginPassword: '',
  regName: '',
  regUsername: '',
  regClass: '',
  regPassword: '',
  loginError: '',
  loginNotice: '',
  confirmReset: false,
  authToken: hasStoredToken ? (saved?.authToken || '') : '',
  lastSyncedUsername: saved?.lastSyncedUsername || '',
  syncStatus: hasStoredToken ? 'idle' : 'offline',
  syncPending: Boolean(saved?.syncPending),
  lastSyncAt: saved?.lastSyncAt || '',
  syncMessage: '',
  authLoading: false,
  leaderboard: [],
  leaderboardLoading: false,
  leaderboardError: '',
  leaderboardBookFilter: 'all',
  expandedLeaderboardUser: null,
  adminUsers: [],
  adminUsersLoading: false,
  adminUsersError: '',
  adminUserSearch: '',
  resetTargetUser: null,
  resetNewPassword: '',
  resetPasswordLoading: false,
  resetPasswordMessage: '',
  showChangeAdminPinModal: false,
  changePinCurrent: '',
  changePinNew: '',
  changePinConfirm: '',
  changePinLoading: false,
  changePinError: '',
  changePinSuccessMessage: ''
};

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyRender(scrollTop = false): void {
  listeners.forEach((fn) => fn());
  const pending = state.pendingScrollSentence;
  if (pending && state.screen === 'reader') {
    const el = document.getElementById(`kajian-sentence-${pending.lang}-${pending.index}`);
    if (el) {
      state.pendingScrollSentence = null;
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return;
    }
    state.pendingScrollSentence = null;
  }
  if (scrollTop) {
    const main = document.getElementById('appMain');
    if (main) main.scrollTop = 0;
  }
}

export function saveState(): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        currentBookId: state.currentBookId,
        currentUnitId: state.currentUnitId,
        currentPageIdx: state.currentPageIdx,
        readerMode: state.readerMode,
        arabicFontSize: state.arabicFontSize,
        readerFont: state.readerFont,
        readerTheme: state.readerTheme,
        translateAllQuiz: state.translateAllQuiz,
        downloadedBooks: Array.from(state.downloadedBooks),
        completedUnits: Array.from(state.completedUnits),
        quizAnswers: state.quizAnswers,
        flaggedQuestions: state.flaggedQuestions,
        lockedBooks: Array.from(state.lockedBooks),
        lockedMaterials: Array.from(state.lockedMaterials),
        lockedQuizzes: Array.from(state.lockedQuizzes),
        kajianMarkers: state.kajianMarkers,
        subtopicAudios: state.subtopicAudios,
        currentUser: state.currentUser,
        bookmarks: state.bookmarks,
        showHarakat: state.showHarakat,
        autoUpdateEnabled: state.autoUpdateEnabled,
        appVersion: state.appVersion,
        authToken: state.authToken,
        lastSyncedUsername: state.lastSyncedUsername,
        syncPending: state.syncPending,
        lastSyncAt: state.lastSyncAt
      })
    );
  } catch {
    // Ignore localStorage quota failure
  }
}

// Segera bersihkan sisa kredensial plaintext lama jika ada di localStorage
if (saved && 'registeredStudents' in saved) {
  saveState();
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function buildScoreSummary(): ScoreSummaryPayload {
  const books: Record<string, ScoreBookSummary> = {};
  let totalCorrect = 0;
  let totalAnswered = 0;
  let totalQuestions = 0;
  let completedUnits = 0;

  const catalogBooks = state.catalog?.books || [];
  catalogBooks.forEach((meta) => {
    const bd = state.booksData[meta.book_id];
    let bCorrect = 0;
    let bAnswered = 0;
    let bCompleted = 0;
    const bTotalQ = bd
      ? Object.values(bd.units).reduce((acc, u) => acc + u.exercises.length, 0)
      : meta.stats.total_exercises || 0;
    const units: Record<string, ScoreUnitSummary> = {};

    if (bd) {
      Object.values(bd.units).forEach((u) => {
        if (state.completedUnits.has(uKey(meta.book_id, u.unit_id))) {
          bCompleted++;
        }
        const st = getUnitQuizStats(meta.book_id, u.unit_id);
        bCorrect += st.correct;
        bAnswered += st.answered;
        if (st.answered > 0) {
          units[u.unit_id] = {
            unitNumber: u.unit_number,
            unitTitle: u.title_id,
            correct: st.correct,
            answered: st.answered,
            total: st.total,
            score: Math.round((st.correct / st.answered) * 100)
          };
        }
      });
    } else {
      state.completedUnits.forEach((k) => {
        if (k.startsWith(`${meta.book_id}::`)) bCompleted++;
      });
    }

    totalCorrect += bCorrect;
    totalAnswered += bAnswered;
    totalQuestions += bTotalQ;
    completedUnits += bCompleted;

    if (bAnswered > 0 || bCompleted > 0) {
      books[meta.book_id] = {
        bookTitle: meta.title_id,
        category: meta.category,
        correct: bCorrect,
        answered: bAnswered,
        totalQuestions: bTotalQ,
        score: bAnswered > 0 ? Math.round((bCorrect / bAnswered) * 100) : 0,
        completedUnits: bCompleted,
        units
      };
    }
  });

  return {
    totalCorrect,
    totalAnswered,
    totalQuestions,
    score: totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0,
    completedUnits,
    books
  };
}

function buildProgressPayload(): CloudProgressPayload {
  return {
    completedUnits: Array.from(state.completedUnits),
    quizAnswers: state.quizAnswers,
    bookmarks: state.bookmarks,
    flaggedQuestions: state.flaggedQuestions,
    scoreSummary: buildScoreSummary(),
    preferences: {
      readerMode: state.readerMode,
      arabicFontSize: state.arabicFontSize,
      readerFont: state.readerFont,
      readerTheme: state.readerTheme,
      showHarakat: state.showHarakat
    },
    clientUpdatedAt: Date.now()
  };
}

function applyAccessConfig(cfg?: CloudAccessConfig): void {
  if (!cfg) return;
  state.lockedBooks = new Set(cfg.locked_books || []);
  state.lockedMaterials = new Set(cfg.locked_materials || []);
  state.lockedQuizzes = new Set(cfg.locked_quizzes || []);
  if (cfg.kajian_markers && typeof cfg.kajian_markers === 'object' && !Array.isArray(cfg.kajian_markers)) {
    state.kajianMarkers = cfg.kajian_markers;
  }
  if (cfg.subtopic_audios && typeof cfg.subtopic_audios === 'object' && !Array.isArray(cfg.subtopic_audios)) {
    state.subtopicAudios = cfg.subtopic_audios;
  }
  const activeTrack = audioPlayer.getSnapshot().track;
  if (activeTrack && isMaterialLocked(activeTrack.entry.bookId, activeTrack.entry.unitId)) {
    audioPlayer.stop();
  }
}

function applyCloudProgress(username: string, cloud?: CloudProgressPayload): boolean {
  const isSameUser = state.lastSyncedUsername === username;
  state.lastSyncedUsername = username;
  if (!cloud) {
    if (!isSameUser) {
      state.completedUnits = new Set();
      state.quizAnswers = {};
      state.bookmarks = {};
      state.flaggedQuestions = {};
    }
    return false;
  }

  let hasLocalExtra = false;

  if (!isSameUser) {
    state.completedUnits = new Set(cloud.completedUnits || []);
    state.quizAnswers = cloud.quizAnswers || {};
    state.bookmarks = cloud.bookmarks || {};
    state.flaggedQuestions = cloud.flaggedQuestions || {};
  } else {
    const mergedCompleted = new Set(cloud.completedUnits || []);
    state.completedUnits.forEach((item) => {
      if (!mergedCompleted.has(item)) hasLocalExtra = true;
      mergedCompleted.add(item);
    });
    state.completedUnits = mergedCompleted;

    const mergedQuiz: Record<string, Record<number, number>> = { ...(cloud.quizAnswers || {}) };
    for (const [uk, answers] of Object.entries(state.quizAnswers)) {
      if (!mergedQuiz[uk]) {
        mergedQuiz[uk] = answers;
        hasLocalExtra = true;
      } else {
        const unitAns = { ...mergedQuiz[uk] };
        for (const [qIdx, optIdx] of Object.entries(answers)) {
          if (unitAns[Number(qIdx)] === undefined) {
            unitAns[Number(qIdx)] = optIdx;
            hasLocalExtra = true;
          }
        }
        mergedQuiz[uk] = unitAns;
      }
    }
    state.quizAnswers = mergedQuiz;

    const mergedBm: Record<string, BookmarkItem> = { ...(cloud.bookmarks || {}) };
    for (const [bk, bm] of Object.entries(state.bookmarks)) {
      if (!mergedBm[bk]) {
        mergedBm[bk] = bm;
        hasLocalExtra = true;
      }
    }
    state.bookmarks = mergedBm;

    const mergedFlags: Record<string, FlaggedQuestionItem> = { ...(cloud.flaggedQuestions || {}) };
    for (const [fk, fl] of Object.entries(state.flaggedQuestions)) {
      if (!mergedFlags[fk]) {
        mergedFlags[fk] = fl;
        hasLocalExtra = true;
      }
    }
    state.flaggedQuestions = mergedFlags;
  }

  return hasLocalExtra || state.syncPending;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleCloudSync(): void {
  state.syncPending = true;
  saveState();
  if (!state.authToken || !state.currentUser) {
    state.syncStatus = 'offline';
    return;
  }
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void syncProgressNow();
  }, 650);
}

export async function syncProgressNow(forcePull = false): Promise<void> {
  if (!state.currentUser || !state.authToken) {
    state.syncStatus = 'offline';
    state.syncMessage = 'Belum terhubung ke sesi cloud.';
    notifyRender();
    return;
  }

  state.syncStatus = 'syncing';
  state.syncMessage = '';
  notifyRender();

  try {
    if (forcePull && !state.syncPending) {
      const remote = await syncService.getState(state.authToken);
      if (remote.user && state.currentUser) {
        const isAdmin = Boolean(remote.user.isAdmin);
        const canAdmin = Boolean(remote.user.canAdmin || remote.user.isAdmin);
        state.currentUser.isAdmin = isAdmin;
        state.currentUser.canAdmin = canAdmin;
        state.isSuperAdmin = isAdmin;
      }
      applyAccessConfig(remote.accessConfig);
      applyCloudProgress(state.currentUser.username, remote.progress);
    } else {
      await syncService.saveProgress(state.authToken, buildProgressPayload());
      const cfg = await syncService.getAccessConfig().catch(() => undefined);
      applyAccessConfig(cfg);
    }
    state.syncPending = false;
    state.syncStatus = 'synced';
    state.lastSyncAt = nowTimeStr();
    state.syncMessage = '';
    saveState();
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 401) {
      handleSessionExpiredOn401();
      return;
    }
    state.syncStatus = 'offline';
    state.syncMessage = 'Menunggu koneksi ke server elmumtaz.web-id.id.';
    saveState();
  }
  notifyRender();
}

let accessPushInFlight = false;
let lastAccessRefreshAt = 0;

export async function refreshAccessConfig(force = false): Promise<void> {
  if (accessPushInFlight) return;
  const now = Date.now();
  if (!force && now - lastAccessRefreshAt < 4000) return;
  lastAccessRefreshAt = now;
  try {
    const prevKey = JSON.stringify({
      b: Array.from(state.lockedBooks).sort(),
      m: Array.from(state.lockedMaterials).sort(),
      q: Array.from(state.lockedQuizzes).sort(),
      k: state.kajianMarkers,
      a: state.subtopicAudios
    });
    const cfg = await syncService.getAccessConfig();
    applyAccessConfig(cfg);
    const nextKey = JSON.stringify({
      b: Array.from(state.lockedBooks).sort(),
      m: Array.from(state.lockedMaterials).sort(),
      q: Array.from(state.lockedQuizzes).sort(),
      k: state.kajianMarkers,
      a: state.subtopicAudios
    });
    if (prevKey !== nextKey) {
      saveState();
      notifyRender();
    }
  } catch {
    // Ignore transient offline refresh failure
  }
}

export async function syncAccessConfigToCloud(): Promise<void> {
  if (!state.isSuperAdmin) return;
  if (!state.authToken) {
    state.syncStatus = 'error';
    state.syncMessage = 'Perlu masuk akun cloud Super Admin agar konfigurasi tersimpan ke server.';
    notifyRender();
    return;
  }
  const cfg: CloudAccessConfig = {
    updated_at: new Date().toISOString().slice(0, 10),
    locked_books: Array.from(state.lockedBooks),
    locked_materials: Array.from(state.lockedMaterials),
    locked_quizzes: Array.from(state.lockedQuizzes),
    kajian_markers: state.kajianMarkers,
    subtopic_audios: state.subtopicAudios
  };
  accessPushInFlight = true;
  try {
    const savedCfg = await syncService.saveAccessConfig(state.authToken, cfg);
    applyAccessConfig(savedCfg);
    lastAccessRefreshAt = Date.now();
    state.syncStatus = 'synced';
    state.lastSyncAt = nowTimeStr();
    state.syncMessage = '';
    saveState();
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 401) {
      handleSessionExpiredOn401();
      return;
    }
    state.syncStatus = 'error';
    state.syncMessage =
      err instanceof Error ? `Gagal menyimpan konfigurasi ke server: ${err.message}` : 'Gagal menyimpan konfigurasi ke server.';
  } finally {
    accessPushInFlight = false;
  }
  notifyRender();
}

export async function loginStudentWithCloud(): Promise<void> {
  if (state.authLoading) return;
  const uname = (state.loginUsername || '').trim().toLowerCase();
  const pass = (state.loginPassword || '').trim();

  if (!uname || !pass) {
    state.loginError = 'Masukkan username/email dan kata sandi.';
    notifyRender();
    return;
  }

  state.authLoading = true;
  state.loginError = '';
  notifyRender();

  try {
    const res = await syncService.login(uname, pass);
    if (res.ok && res.user && res.token) {
      const canAdmin = Boolean(res.user.canAdmin || res.user.isAdmin);
      state.authToken = res.token;
      state.currentUser = { ...res.user, canAdmin };
      state.isSuperAdmin = Boolean(res.user.isAdmin);
      state.loginPassword = '';
      applyAccessConfig(res.accessConfig);
      const shouldPushLocal = applyCloudProgress(res.user.username, res.progress);
      state.syncStatus = 'synced';
      state.lastSyncAt = nowTimeStr();
      state.syncPending = shouldPushLocal;
      state.screen = 'library';
      state.authLoading = false;
      saveState();
      notifyRender(true);
      if (shouldPushLocal) {
        void syncProgressNow();
      }
      void loadLeaderboard();
      return;
    }
    state.loginError = 'Respons server tidak valid.';
  } catch (err) {
    if (err instanceof ApiHttpError) {
      state.loginError = err.message;
    } else {
      state.loginError = 'Login wajib online. Periksa koneksi internet Anda ke server.';
    }
  }
  state.authLoading = false;
  notifyRender();
}

export async function registerStudentWithCloud(): Promise<void> {
  if (state.authLoading) return;
  const name = (state.regName || '').trim();
  const uname = (state.regUsername || '').trim().toLowerCase();
  const cls = (state.regClass || '').trim() || 'Pelajar Umum';
  const pass = (state.regPassword || '').trim();

  if (!name || !uname || !pass) {
    state.loginError = 'Nama lengkap, username/email, dan kata sandi wajib diisi.';
    notifyRender();
    return;
  }
  if (pass.length < 8 || pass.length > 128) {
    state.loginError = 'Kata sandi harus terdiri dari 8–128 karakter.';
    notifyRender();
    return;
  }

  state.authLoading = true;
  state.loginError = '';
  notifyRender();

  try {
    const res = await syncService.register({
      name,
      username: uname,
      classCode: cls,
      password: pass
    });
    if (res.ok && res.user && res.token) {
      state.authToken = res.token;
      state.currentUser = res.user;
      state.isSuperAdmin = false;
      applyAccessConfig(res.accessConfig);
      applyCloudProgress(res.user.username, res.progress);
      state.regName = '';
      state.regUsername = '';
      state.regClass = '';
      state.regPassword = '';
      state.studentAuthMode = 'login';
      state.syncStatus = 'synced';
      state.lastSyncAt = nowTimeStr();
      state.screen = 'library';
      state.authLoading = false;
      saveState();
      notifyRender(true);
      return;
    }
    state.loginError = 'Respons pendaftaran tidak valid.';
  } catch (err) {
    if (err instanceof ApiHttpError) {
      state.loginError = err.message;
    } else {
      state.loginError = 'Pendaftaran akun baru wajib online. Periksa koneksi internet Anda.';
    }
  }
  state.authLoading = false;
  notifyRender();
}

export async function loginAdminWithCloud(fromModal: boolean): Promise<void> {
  if (state.authLoading) return;
  const pin = (state.adminPinInput || '').trim();
  if (!pin) {
    if (fromModal) state.adminPinError = 'Masukkan PIN / kata sandi Super Admin.';
    else state.loginError = 'Masukkan PIN / kata sandi Super Admin.';
    notifyRender();
    return;
  }

  state.authLoading = true;
  state.adminPinError = '';
  state.loginError = '';
  notifyRender();

  try {
    const res = await syncService.adminLogin(pin, state.authToken || undefined);
    if (res.ok && res.user && res.token) {
      state.authToken = res.token;
      state.currentUser = { ...res.user, isAdmin: true, canAdmin: true };
      state.isSuperAdmin = true;
      applyAccessConfig(res.accessConfig);
      applyCloudProgress(res.user.username, res.progress);
      state.showAdminModal = false;
      state.adminPinInput = '';
      state.syncStatus = 'synced';
      state.lastSyncAt = nowTimeStr();
      if (!fromModal) state.screen = 'library';
      state.authLoading = false;
      saveState();
      notifyRender(!fromModal);
      return;
    }
    const msg = 'Respons server tidak valid.';
    if (fromModal) state.adminPinError = msg;
    else state.loginError = msg;
  } catch (err) {
    const msg =
      err instanceof ApiHttpError
        ? err.message
        : 'Verifikasi Super Admin wajib online. Periksa koneksi internet Anda.';
    if (fromModal) state.adminPinError = msg;
    else state.loginError = msg;
  }
  state.authLoading = false;
  notifyRender();
}

export async function demoteSuperAdminWithCloud(): Promise<void> {
  const prevToken = state.authToken;
  state.isSuperAdmin = false;
  state.adminUsers = [];
  state.adminUsersError = '';
  state.resetTargetUser = null;
  state.resetNewPassword = '';
  state.showChangeAdminPinModal = false;
  state.changePinCurrent = '';
  state.changePinNew = '';
  state.changePinConfirm = '';
  state.changePinError = '';
  state.changePinSuccessMessage = '';
  state.audioEditorTarget = null;
  state.audioDraftLink = '';
  state.audioDraftTranscript = '';
  state.audioDraftError = '';
  state.showBulkAudioModal = false;
  state.bulkAudioInput = '';
  state.bulkAudioError = '';
  state.bulkAudioMessage = '';
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  state.pendingScrollSentence = null;
  if (state.currentUser) {
    state.currentUser.isAdmin = false;
    if (state.currentUser.role === 'admin') {
      state.currentUser.role = 'student';
    }
  }
  saveState();
  notifyRender();

  if (prevToken) {
    try {
      const res = await syncService.adminDemote(prevToken);
      if (res.ok && res.token) {
        state.authToken = res.token;
        if (res.user) {
          state.currentUser = {
            ...res.user,
            isAdmin: false,
            canAdmin: Boolean(res.user.canAdmin)
          };
        }
        saveState();
        notifyRender();
      }
    } catch {
      // Ignore network/legacy-endpoint failure cleanly while keeping local admin exited
    }
  }
}

export function handleSessionExpiredOn401(
  reason = 'Sesi Anda telah berakhir atau direset. Silakan masuk kembali.'
): void {
  audioPlayer.stop();
  state.authToken = '';
  state.currentUser = null;
  state.isSuperAdmin = false;
  state.showAdminModal = false;
  state.loginTab = 'student';
  state.studentAuthMode = 'login';
  state.loginError = reason;
  state.loginPassword = '';
  state.adminPinInput = '';
  state.adminPinError = '';
  state.syncStatus = 'offline';
  state.syncMessage = '';
  state.leaderboard = [];
  state.leaderboardError = '';
  state.expandedLeaderboardUser = null;
  state.adminUsers = [];
  state.adminUsersError = '';
  state.audioEditorTarget = null;
  state.audioDraftLink = '';
  state.audioDraftTranscript = '';
  state.audioDraftError = '';
  state.showBulkAudioModal = false;
  state.bulkAudioInput = '';
  state.bulkAudioError = '';
  state.bulkAudioMessage = '';
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  state.pendingScrollSentence = null;
  state.resetTargetUser = null;
  state.resetNewPassword = '';
  state.resetPasswordMessage = '';
  state.showChangeAdminPinModal = false;
  state.changePinCurrent = '';
  state.changePinNew = '';
  state.changePinConfirm = '';
  state.changePinLoading = false;
  state.changePinError = '';
  state.changePinSuccessMessage = '';
  saveState();
  notifyRender(true);
}

export function logoutWithCloud(): void {
  audioPlayer.stop();
  const token = state.authToken;
  if (token) {
    void syncService.logout(token);
  }
  state.authToken = '';
  state.currentUser = null;
  state.isSuperAdmin = false;
  state.loginTab = 'student';
  state.studentAuthMode = 'login';
  state.loginError = '';
  state.loginPassword = '';
  state.adminPinInput = '';
  state.syncStatus = 'offline';
  state.leaderboard = [];
  state.leaderboardError = '';
  state.expandedLeaderboardUser = null;
  state.adminUsers = [];
  state.adminUsersError = '';
  state.audioEditorTarget = null;
  state.audioDraftLink = '';
  state.audioDraftTranscript = '';
  state.audioDraftError = '';
  state.showBulkAudioModal = false;
  state.bulkAudioInput = '';
  state.bulkAudioError = '';
  state.bulkAudioMessage = '';
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  state.pendingScrollSentence = null;
  state.resetTargetUser = null;
  state.resetNewPassword = '';
  state.resetPasswordMessage = '';
  state.showChangeAdminPinModal = false;
  state.changePinCurrent = '';
  state.changePinNew = '';
  state.changePinConfirm = '';
  state.changePinLoading = false;
  state.changePinError = '';
  state.changePinSuccessMessage = '';
  saveState();
  notifyRender(true);
}

export function uKey(bookId: string, unitId: string): string {
  return `${bookId}::${unitId}`;
}

export function subtopicAudioKey(bookId: string, unitId: string, subtopicIndex: number): string {
  return `${bookId}::${unitId}::${subtopicIndex}`;
}

export function bmKey(bookId: string, unitId: string, bookPage: number): string {
  return `${bookId}::${unitId}::${bookPage}`;
}

export function fKey(bookId: string, unitId: string, exId: string): string {
  return `${bookId}::${unitId}::${exId}`;
}

export function curBookMeta(): BookMeta | undefined {
  if (!state.catalog) return undefined;
  return state.catalog.books.find((b) => b.book_id === state.currentBookId) || state.catalog.books[0];
}

export function curBookData(): BookData | undefined {
  return state.booksData[state.currentBookId];
}

export function curUnit(): UnitData | undefined {
  const bd = curBookData();
  if (!bd) return undefined;
  return bd.units[state.currentUnitId] || bd.units['unit_01'] || Object.values(bd.units)[0];
}

export function getUnitQuizStats(bookId: string, unitId: string) {
  const bd = state.booksData[bookId];
  const u = bd?.units[unitId];
  const ans = state.quizAnswers[uKey(bookId, unitId)] || {};
  if (!u) {
    return { total: 0, answered: 0, correct: 0 };
  }
  const total = u.exercises.length;
  let answered = 0;
  let correct = 0;
  u.exercises.forEach((ex, i) => {
    if (typeof ans[i] === 'number') {
      answered++;
      if (ans[i] === ex.correct_index) correct++;
    }
  });
  return { total, answered, correct };
}

export function getBookStats(bookId: string) {
  const meta = state.catalog?.books.find((b) => b.book_id === bookId);
  const bd = state.booksData[bookId];
  if (!bd) {
    let completed = 0;
    state.completedUnits.forEach((key) => {
      if (key.startsWith(`${bookId}::`)) completed++;
    });
    return {
      completed,
      totalUnits: meta?.stats.total_units || 0,
      totalEx: meta?.stats.total_exercises || 0,
      answered: 0,
      correct: 0
    };
  }

  const ids = Object.keys(bd.units);
  let completed = 0;
  let totalEx = 0;
  let answered = 0;
  let correct = 0;
  ids.forEach((uid) => {
    if (state.completedUnits.has(uKey(bookId, uid))) completed++;
    const s = getUnitQuizStats(bookId, uid);
    totalEx += s.total;
    answered += s.answered;
    correct += s.correct;
  });
  return { completed, totalUnits: ids.length, totalEx, answered, correct };
}

export function getAllBooksStats() {
  let completed = 0;
  let totalUnits = 0;
  let totalEx = 0;
  let answered = 0;
  let correct = 0;
  (state.catalog?.books || []).forEach((b) => {
    const s = getBookStats(b.book_id);
    completed += s.completed;
    totalUnits += s.totalUnits;
    totalEx += s.totalEx;
    answered += s.answered;
    correct += s.correct;
  });
  return { completed, totalUnits, totalEx, answered, correct };
}

export function isBookLocked(bookId: string): boolean {
  return !state.isSuperAdmin && state.lockedBooks.has(bookId);
}

export function isMaterialLocked(bookId: string, unitId: string): boolean {
  return !state.isSuperAdmin && (state.lockedBooks.has(bookId) || state.lockedMaterials.has(uKey(bookId, unitId)));
}

export function isQuizLocked(bookId: string, unitId: string): boolean {
  return !state.isSuperAdmin && (state.lockedBooks.has(bookId) || state.lockedQuizzes.has(uKey(bookId, unitId)));
}

export function getNextUnitId(unitId: string): string | null {
  const bd = curBookData();
  if (!bd) return null;
  const ids = Object.keys(bd.units).sort();
  const idx = ids.indexOf(unitId);
  return idx >= 0 && idx < ids.length - 1 ? ids[idx + 1] : null;
}

export async function hydrateDownloadedBooks(): Promise<void> {
  const storedIds = await bookStorage.listDownloadedBookIds();
  state.downloadedBooks = new Set(storedIds);
  await Promise.all(
    storedIds.map(async (bookId) => {
      const loaded = await bookStorage.loadBookWithMeta(bookId);
      if (loaded) {
        if (!state.booksData[bookId]) {
          state.booksData[bookId] = loaded.data;
        }
        if (loaded.pkgMeta) {
          state.installedBookMeta[bookId] = loaded.pkgMeta;
        }
      } else {
        state.downloadedBooks.delete(bookId);
        delete state.installedBookMeta[bookId];
      }
    })
  );
  saveState();
}

async function autoRefreshOutdatedDownloadedBooks(catalog: LibraryCatalog): Promise<void> {
  for (const meta of catalog.books) {
    if (!state.downloadedBooks.has(meta.book_id)) continue;
    if (!isBookDataOutdated(state.installedBookMeta[meta.book_id], meta)) continue;
    try {
      const refreshed = await downloadAndExtractBook(meta);
      state.booksData[meta.book_id] = refreshed;
      state.installedBookMeta[meta.book_id] = {
        filename: meta.package.filename || '',
        data_version: meta.package.data_version || '',
        size_kb: meta.package.size_kb || 0
      };
      notifyRender();
    } catch {
      // Tetap gunakan salinan offline yang ada jika gagal menyegarkan
    }
  }
}

export async function initializeApp(): Promise<void> {
  audioPlayer.configureCallbacks(
    () => notifyRender(),
    () => {
      void refreshAudioCacheStats();
    }
  );

  window.addEventListener('online', () => {
    if (state.authToken && state.currentUser && state.syncPending) {
      void syncProgressNow();
    } else {
      void refreshAccessConfig(true);
    }
  });
  window.addEventListener('focus', () => {
    void refreshAccessConfig();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void refreshAccessConfig(true);
    }
  });

  try {
    await audioCache.cleanupLegacy();
    const [catalog, audioManifest] = await Promise.all([
      fetchLibraryCatalog(true),
      loadAudioManifest(),
      hydrateDownloadedBooks(),
      refreshAudioCacheStats(false)
    ]);
    state.catalog = catalog;
    state.audioManifest = audioManifest;
    if (catalog.books.length > 0 && !catalog.books.some((b) => b.book_id === state.currentBookId)) {
      state.currentBookId = catalog.books[0].book_id;
    }
    state.loadError = '';
    notifyRender();

    // Otomatis perbarui kitab offline lama (mis. v2.2/v2.1 -> v2.4/v2.3) di latar belakang
    void autoRefreshOutdatedDownloadedBooks(catalog);

    // Background cloud sync on startup
    if (state.authToken && state.currentUser) {
      void syncProgressNow(true);
    } else {
      void refreshAccessConfig(true);
    }

    if (state.autoUpdateEnabled) {
      void checkAppUpdate(true);
    }
  } catch (err) {
    state.loadError = err instanceof Error ? err.message : String(err);
    notifyRender();
  }
}

export async function openBook(bookId: string): Promise<void> {
  if (isBookLocked(bookId)) return;
  const meta = state.catalog?.books.find((b) => b.book_id === bookId);
  if (!meta) return;

  if (!state.downloadedBooks.has(bookId)) {
    if (state.downloadingBookId) return;
    state.downloadingBookId = bookId;
    state.downloadProgress = 5;
    state.downloadError = '';
    notifyRender();
    try {
      const data = await downloadAndExtractBook(meta, (pct) => {
        state.downloadProgress = pct;
        notifyRender();
      });
      state.booksData[bookId] = data;
      state.downloadedBooks.add(bookId);
      state.installedBookMeta[bookId] = {
        filename: meta.package.filename || '',
        data_version: meta.package.data_version || '',
        size_kb: meta.package.size_kb || 0
      };
      state.downloadingBookId = null;
      state.downloadProgress = 0;
      saveState();
      notifyRender();
    } catch (err) {
      state.downloadingBookId = null;
      state.downloadProgress = 0;
      state.downloadError = `Gagal mengunduh ${meta.title_id}: ${err instanceof Error ? err.message : String(err)}`;
      notifyRender();
    }
    return;
  }

  if (!state.booksData[bookId]) {
    const cached = await bookStorage.loadBookWithMeta(bookId);
    if (cached) {
      state.booksData[bookId] = cached.data;
      if (cached.pkgMeta) {
        state.installedBookMeta[bookId] = cached.pkgMeta;
      }
    } else {
      state.downloadedBooks.delete(bookId);
      delete state.installedBookMeta[bookId];
      saveState();
      await openBook(bookId);
      return;
    }
  }

  if (isBookDataOutdated(state.installedBookMeta[bookId], meta)) {
    try {
      const refreshed = await downloadAndExtractBook(meta);
      state.booksData[bookId] = refreshed;
      state.installedBookMeta[bookId] = {
        filename: meta.package.filename || '',
        data_version: meta.package.data_version || '',
        size_kb: meta.package.size_kb || 0
      };
    } catch {
      // Tetap buka data offline yang tersimpan bila sedang tanpa koneksi
    }
  }

  state.currentBookId = bookId;
  const bd = state.booksData[bookId];
  if (!bd.units[state.currentUnitId]) {
    state.currentUnitId = Object.keys(bd.units).sort()[0] || 'unit_01';
    state.currentPageIdx = 0;
  }
  state.expandedModules = new Set([bd.toc.modules[0]?.module_id || 'mod_00']);
  state.tocSearch = '';
  state.screen = 'toc';
  saveState();
  notifyRender(true);
  void refreshAccessConfig(true);
}

export async function removeOfflineBook(bookId: string): Promise<void> {
  await bookStorage.deleteBook(bookId);
  state.downloadedBooks.delete(bookId);
  delete state.booksData[bookId];
  delete state.installedBookMeta[bookId];
  if (state.currentBookId === bookId && state.screen !== 'library') {
    state.screen = 'library';
  }
  saveState();
  notifyRender();
}

export async function ensureBookReadyAndOpen(
  bookId: string,
  targetScreen: 'reader' | 'quiz',
  unitId: string,
  pageIdx = 0
): Promise<void> {
  if (!state.booksData[bookId]) {
    const cached = await bookStorage.loadBook(bookId);
    if (cached) {
      state.booksData[bookId] = cached;
      state.downloadedBooks.add(bookId);
    } else {
      state.screen = 'library';
      notifyRender(true);
      await openBook(bookId);
      return;
    }
  }
  state.currentBookId = bookId;
  state.currentUnitId = unitId;
  state.currentPageIdx = pageIdx;
  state.screen = targetScreen;
  saveState();
  notifyRender(true);
}

export async function checkAppUpdate(silent = false): Promise<void> {
  if (state.updateStatus === 'checking' || state.updateStatus === 'updating') return;
  if (!silent) {
    state.updateStatus = 'checking';
    state.updateMessage = '';
    notifyRender();
  }

  const [manifest, latestCatalog] = await Promise.all([
    fetchRemoteVersionManifest(),
    fetchLibraryCatalog(true).catch(() => null)
  ]);

  if (latestCatalog) {
    state.catalog = latestCatalog;
  }

  if (manifest && compareSemver(manifest.version, state.appVersion) > 0) {
    state.remoteManifest = manifest;
    state.updateStatus = 'available';
    state.updateMessage = manifest.notes || '';
  } else if (!silent) {
    state.remoteManifest = manifest;
    state.updateStatus = 'uptodate';
  }
  notifyRender();
}

export async function runAppUpdate(): Promise<void> {
  if (state.updateStatus === 'updating' || !state.remoteManifest) return;
  const target = state.remoteManifest;
  state.updateStatus = 'updating';
  state.updateProgress = 15;
  notifyRender();

  const ok = await installOtaBundle(target, (pct) => {
    state.updateProgress = pct;
    notifyRender();
  });

  if (ok) {
    state.appVersion = target.version;
    state.updateStatus = 'uptodate';
    saveState();
  } else {
    state.updateStatus = 'error';
    state.updateMessage = 'Gagal memasang pembaruan. Silakan coba lagi.';
  }
  notifyRender();
}

export interface KajianSentenceSelection {
  sentenceIndex?: number | null;
  sentenceLang?: KajianSentenceLang;
  sentenceText?: string;
}

export function saveKajianMarkerOnCurrentPage(
  kind: KajianMarkerKind,
  note: string,
  sentence?: KajianSentenceSelection
): void {
  if (!state.isSuperAdmin) return;
  const u = curUnit();
  if (!u) return;
  const page = u.pages[state.currentPageIdx] || u.pages[0];
  if (!page) return;
  const sub = [...(u.subtopics || [])]
    .reverse()
    .find((s) => s.book_page <= page.book_page);
  const existing = state.kajianMarkers[state.currentBookId] || {};
  const hasSentence = typeof sentence?.sentenceIndex === 'number' && sentence.sentenceIndex >= 1;
  const entry = {
    unitId: u.unit_id,
    unitNumber: u.unit_number,
    unitTitle: u.title_id,
    unitTitleAr: u.title_ar,
    subtopicTitle: sub?.title_id || '',
    bookPage: page.book_page,
    pageIdx: state.currentPageIdx,
    ...(hasSentence
      ? {
          sentenceIndex: Math.trunc(sentence!.sentenceIndex!),
          sentenceLang: (sentence?.sentenceLang === 'id' ? 'id' : 'ar') as KajianSentenceLang,
          sentenceText: truncateSnippet(sentence?.sentenceText || '', 300)
        }
      : {}),
    note: note.trim(),
    updatedAt: new Date().toISOString().slice(0, 10),
    updatedBy: state.currentUser?.name || 'Super Admin'
  };
  state.kajianMarkers = {
    ...state.kajianMarkers,
    [state.currentBookId]: {
      ...existing,
      [kind]: entry
    }
  };
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.kajianDraftNote = '';
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

export function clearKajianMarker(bookId: string, kind: KajianMarkerKind): void {
  if (!state.isSuperAdmin) return;
  const existing = state.kajianMarkers[bookId];
  if (!existing) return;
  const nextBook = { ...existing };
  delete nextBook[kind];
  const nextAll = { ...state.kajianMarkers };
  if (!nextBook.planned && !nextBook.completed) {
    delete nextAll[bookId];
  } else {
    nextAll[bookId] = nextBook;
  }
  state.kajianMarkers = nextAll;
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.kajianDraftNote = '';
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

export function buildKajianWhatsAppText(bookId: string): string {
  const meta = state.catalog?.books.find((b) => b.book_id === bookId);
  const markers = state.kajianMarkers[bookId];
  const lines: string[] = [
    '*📚 INFO KAJIAN KITAB*',
    '_Mudzakaroh Maktabah Imam Syatiby_',
    ''
  ];
  if (meta) {
    lines.push(`📖 *Kitab:* ${meta.title_id}`);
    if (meta.title_ar) lines.push(meta.title_ar);
    lines.push('');
  }
  if (markers?.completed) {
    const c = markers.completed;
    lines.push('🏁 *Batas Selesai Kajian:*');
    lines.push(`• Halaman *${c.bookPage}* (ص ${toArabicDigits(c.bookPage)})`);
    if (c.sentenceIndex && c.sentenceIndex >= 1) {
      const langLbl = c.sentenceLang === 'id' ? 'Terjemahan Indonesia' : 'Teks Arab';
      lines.push(`• Posisi: Kalimat ke-${c.sentenceIndex} (${langLbl})`);
      if (c.sentenceText) lines.push(`• Kalimat: "${truncateSnippet(c.sentenceText, 180)}"`);
    }
    lines.push(`• Unit ${c.unitNumber}: ${c.unitTitle}`);
    if (c.subtopicTitle) lines.push(`• Sub-bab: ${c.subtopicTitle}`);
    if (c.note) lines.push(`• Catatan: ${c.note}`);
    if (c.updatedAt) lines.push(`• Tanggal: ${c.updatedAt}`);
    lines.push('');
  }
  if (markers?.planned) {
    const p = markers.planned;
    lines.push('📌 *Akan Dibahas di Kajian:*');
    lines.push(`• Halaman *${p.bookPage}* (ص ${toArabicDigits(p.bookPage)})`);
    if (p.sentenceIndex && p.sentenceIndex >= 1) {
      const langLbl = p.sentenceLang === 'id' ? 'Terjemahan Indonesia' : 'Teks Arab';
      lines.push(`• Posisi: Kalimat ke-${p.sentenceIndex} (${langLbl})`);
      if (p.sentenceText) lines.push(`• Kalimat: "${truncateSnippet(p.sentenceText, 180)}"`);
    }
    lines.push(`• Unit ${p.unitNumber}: ${p.unitTitle}`);
    if (p.subtopicTitle) lines.push(`• Sub-bab: ${p.subtopicTitle}`);
    if (p.note) lines.push(`• Catatan: ${p.note}`);
    if (p.updatedAt) lines.push(`• Tanggal: ${p.updatedAt}`);
    lines.push('');
  }
  if (!markers?.completed && !markers?.planned) {
    lines.push('Belum ada halaman kajian yang ditandai untuk kitab ini.');
    lines.push('');
  }
  lines.push('_Silakan buka posisi tersebut di aplikasi Mudzakaroh Maktabah Imam Syatiby._');
  return lines.join('\n');
}

export async function loadLeaderboard(): Promise<void> {
  if (!state.authToken || !state.currentUser) {
    state.leaderboardError = 'Masuk akun cloud untuk melihat papan nilai peserta.';
    notifyRender();
    return;
  }
  if (state.leaderboardLoading) return;
  state.leaderboardLoading = true;
  state.leaderboardError = '';
  notifyRender();
  try {
    state.leaderboard = await syncService.getLeaderboard(state.authToken);
    state.leaderboardError = '';
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 401) {
      handleSessionExpiredOn401();
      return;
    }
    state.leaderboardError = err instanceof Error ? err.message : 'Gagal memuat papan nilai.';
  } finally {
    state.leaderboardLoading = false;
    notifyRender();
  }
}

export async function loadAdminUsers(): Promise<void> {
  if (!state.isSuperAdmin || !state.authToken) {
    state.adminUsersError = 'Memerlukan sesi Super Admin terhubung ke server.';
    notifyRender();
    return;
  }
  if (state.adminUsersLoading) return;
  state.adminUsersLoading = true;
  state.adminUsersError = '';
  notifyRender();
  try {
    state.adminUsers = await syncService.adminListUsers(state.authToken);
    state.adminUsersError = '';
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 401) {
      handleSessionExpiredOn401();
      return;
    }
    state.adminUsersError = err instanceof Error ? err.message : 'Gagal memuat daftar pelajar.';
  } finally {
    state.adminUsersLoading = false;
    notifyRender();
  }
}

export async function submitResetStudentPassword(): Promise<void> {
  const target = state.resetTargetUser;
  const newPass = state.resetNewPassword.trim();
  if (!target || !state.authToken || !state.isSuperAdmin) return;
  if (newPass.length < 8 || newPass.length > 128) {
    state.resetPasswordMessage = 'Kata sandi baru harus terdiri dari 8–128 karakter.';
    notifyRender();
    return;
  }
  state.resetPasswordLoading = true;
  state.resetPasswordMessage = '';
  notifyRender();
  try {
    const msg = await syncService.adminResetUserPassword(
      state.authToken,
      { userId: target.id, username: target.username },
      newPass
    );
    state.resetPasswordMessage = msg;
    state.resetTargetUser = null;
    state.resetNewPassword = '';
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 401) {
      handleSessionExpiredOn401();
      return;
    }
    state.resetPasswordMessage = err instanceof Error ? err.message : 'Gagal mereset kata sandi.';
  } finally {
    state.resetPasswordLoading = false;
    notifyRender();
  }
}

export function openChangeAdminPinModal(): void {
  if (!state.isSuperAdmin) return;
  state.showChangeAdminPinModal = true;
  state.changePinCurrent = '';
  state.changePinNew = '';
  state.changePinConfirm = '';
  state.changePinError = '';
  state.changePinSuccessMessage = '';
  notifyRender();
}

export function closeChangeAdminPinModal(): void {
  state.showChangeAdminPinModal = false;
  state.changePinCurrent = '';
  state.changePinNew = '';
  state.changePinConfirm = '';
  state.changePinError = '';
  notifyRender();
}

export async function submitChangeAdminPin(): Promise<void> {
  if (!state.isSuperAdmin || state.changePinLoading) return;
  const curPin = state.changePinCurrent.trim();
  const newPin = state.changePinNew.trim();
  const confPin = state.changePinConfirm.trim();

  if (!curPin || !newPin) {
    state.changePinError = 'Kata sandi Super Admin lama dan baru wajib diisi.';
    notifyRender();
    return;
  }
  if (newPin.length < 8 || newPin.length > 128) {
    state.changePinError = 'Kata sandi Super Admin baru harus terdiri dari 8–128 karakter.';
    notifyRender();
    return;
  }
  if (newPin !== confPin) {
    state.changePinError = 'Konfirmasi kata sandi baru tidak cocok.';
    notifyRender();
    return;
  }
  if (!state.authToken) {
    state.changePinError = 'Sesi cloud diperlukan untuk mengubah sandi Super Admin.';
    notifyRender();
    return;
  }

  state.changePinLoading = true;
  state.changePinError = '';
  notifyRender();
  try {
    const msg = await syncService.changeAdminPin(state.authToken, curPin, newPin);
    state.showChangeAdminPinModal = false;
    state.changePinCurrent = '';
    state.changePinNew = '';
    state.changePinConfirm = '';
    state.changePinError = '';
    state.changePinSuccessMessage = msg;
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 401) {
      handleSessionExpiredOn401();
      return;
    }
    state.changePinError = err instanceof Error ? err.message : 'Gagal memperbarui sandi Super Admin.';
  } finally {
    state.changePinLoading = false;
    notifyRender();
  }
}

export function resolveActiveSubtopicInfo(
  unit: UnitData,
  bookPage: number,
  explicitIdx: number | null
): { activeIdx: number; pageSubtopicIndices: number[] } {
  const subs = unit.subtopics || [];
  if (subs.length === 0) {
    return { activeIdx: -1, pageSubtopicIndices: [] };
  }

  const pageSubtopicIndices: number[] = [];
  subs.forEach((s, idx) => {
    if (s.book_page === bookPage) pageSubtopicIndices.push(idx);
  });

  if (explicitIdx !== null && explicitIdx >= 0 && explicitIdx < subs.length) {
    const sel = subs[explicitIdx];
    const nextStart = subs
      .slice(explicitIdx + 1)
      .find((s) => s.book_page > sel.book_page)?.book_page;
    const coversPage =
      sel.book_page === bookPage ||
      (sel.book_page <= bookPage && (nextStart === undefined || bookPage < nextStart));
    if (coversPage) {
      return { activeIdx: explicitIdx, pageSubtopicIndices };
    }
  }

  if (pageSubtopicIndices.length > 0) {
    const preferred = pageSubtopicIndices.find((idx) =>
      Boolean(resolveSubtopicAudio(state.currentBookId, unit.unit_id, idx, unit.unit_number))
    );
    return { activeIdx: preferred ?? pageSubtopicIndices[0], pageSubtopicIndices };
  }

  let activeIdx = 0;
  for (let i = 0; i < subs.length; i++) {
    if (subs[i].book_page <= bookPage) {
      activeIdx = i;
    } else {
      break;
    }
  }
  return { activeIdx, pageSubtopicIndices };
}

export function resolveSubtopicAudio(
  bookId: string,
  unitId: string,
  subtopicIndex: number,
  unitNumberHint?: number
): SubtopicAudioEntry | null {
  if (subtopicIndex < 0) return null;
  const key = subtopicAudioKey(bookId, unitId, subtopicIndex);
  const unit = state.booksData[bookId]?.units[unitId];
  const sub = unit?.subtopics?.[subtopicIndex];
  const subDurationSec = sub?.duration_sec || sub?.estimated_duration_sec || undefined;
  const subTranscriptAr = sub?.audio_script_ar?.trim() || undefined;
  const custom = state.subtopicAudios[key];
  if (custom && custom.driveFileId) {
    return {
      ...custom,
      ...(custom.durationSec ? {} : subDurationSec ? { durationSec: subDurationSec } : {}),
      ...(custom.summaryTextAr ? {} : subTranscriptAr ? { summaryTextAr: subTranscriptAr } : {})
    };
  }

  const unitNum = unitNumberHint ?? unit?.unit_number ?? parseUnitNumberFromId(unitId, 0);
  if (unitNum < 1) return null;
  if (unit && subtopicIndex >= (unit.subtopics?.length || 0)) return null;

  const pkg = findAudioPackForUnit(state.audioManifest, bookId, unitNum);
  if (!pkg) return null;

  return {
    bookId,
    unitId,
    subtopicIndex,
    driveFileId: packTrackCacheKey(bookId, unitNum, subtopicIndex),
    driveUrl: pkg.view_url || buildDriveViewUrl(pkg.drive_file_id),
    packDriveFileId: pkg.drive_file_id,
    unitNumber: unitNum,
    titleAr: sub?.title_ar || '',
    titleId: sub?.title_id || `Sub-bab ${subtopicIndex + 1}`,
    ...(subDurationSec ? { durationSec: subDurationSec } : {}),
    ...(subTranscriptAr ? { summaryTextAr: subTranscriptAr } : {}),
    updatedAt: state.audioManifest.updated_at,
    updatedBy: 'Paket Resmi'
  };
}

export function getUnitAudioStats(bookId: string, unitId: string, subtopicCountHint?: number): {
  available: number;
  total: number;
} {
  const unit = state.booksData[bookId]?.units[unitId];
  const total = unit?.subtopics?.length ?? subtopicCountHint ?? 0;
  const unitNum = unit?.unit_number ?? parseUnitNumberFromId(unitId, 0);
  if (total > 0 && unitNum >= 1 && findAudioPackForUnit(state.audioManifest, bookId, unitNum)) {
    return { available: total, total };
  }
  const prefix = `${bookId}::${unitId}::`;
  let available = 0;
  for (const key of Object.keys(state.subtopicAudios)) {
    if (key.startsWith(prefix)) available++;
  }
  return { available, total };
}

export function getTotalConfiguredAudios(): number {
  let manifestTotal = 0;
  const manifestBooks = state.audioManifest?.books || {};
  for (const cfg of Object.values(manifestBooks)) {
    manifestTotal += Number(cfg?.total_tracks || 0);
  }
  let extraCustom = 0;
  for (const entry of Object.values(state.subtopicAudios)) {
    const uNum = parseUnitNumberFromId(entry.unitId, 0);
    if (!findAudioPackForUnit(state.audioManifest, entry.bookId, uNum)) {
      extraCustom++;
    }
  }
  return manifestTotal + extraCustom;
}

export async function refreshAudioCacheStats(shouldRender = true): Promise<void> {
  const stats = await audioCache.getStats();
  state.cachedAudioIds = new Set(stats.fileIds);
  state.audioCacheCount = stats.count;
  state.audioCacheBytes = stats.totalBytes;
  if (shouldRender) {
    notifyRender();
  }
}

export async function clearAllAudioCache(): Promise<void> {
  const snap = audioPlayer.getSnapshot();
  if (snap.track && snap.isOfflineSource) {
    audioPlayer.stop();
  }
  await audioCache.clearAll();
  await refreshAudioCacheStats(true);
}

export async function playOrToggleSubtopicAudio(
  bookId: string,
  unitId: string,
  subtopicIndex: number
): Promise<void> {
  if (isMaterialLocked(bookId, unitId)) return;
  const key = subtopicAudioKey(bookId, unitId, subtopicIndex);
  const unit = state.booksData[bookId]?.units[unitId];
  const entry = resolveSubtopicAudio(bookId, unitId, subtopicIndex, unit?.unit_number);
  if (!entry) return;

  const bookMeta = state.catalog?.books.find((b) => b.book_id === bookId);
  const sub = unit?.subtopics?.[subtopicIndex];

  await audioPlayer.playOrToggleTrack({
    audioKey: key,
    entry,
    bookTitle: bookMeta?.title_id || bookId,
    unitNumber: unit?.unit_number || entry.unitNumber || 1,
    unitTitle: unit?.title_id || unitId,
    subtopicTitleAr: sub?.title_ar || entry.titleAr || '',
    subtopicTitleId: sub?.title_id || entry.titleId || `Sub-bab ${subtopicIndex + 1}`,
    bookPage: sub?.book_page || unit?.book_page_start || 1
  });
}

export function openSubtopicAudioEditor(bookId: string, unitId: string, subtopicIndex: number): void {
  if (!state.isSuperAdmin) return;
  const unit = state.booksData[bookId]?.units[unitId];
  const sub = unit?.subtopics?.[subtopicIndex];
  if (!unit || !sub) return;
  const key = subtopicAudioKey(bookId, unitId, subtopicIndex);
  const existing = state.subtopicAudios[key];
  state.audioEditorTarget = {
    bookId,
    unitId,
    subtopicIndex,
    titleAr: sub.title_ar,
    titleId: sub.title_id,
    bookPage: sub.book_page
  };
  state.audioDraftLink = existing ? existing.driveUrl || existing.driveFileId : '';
  state.audioDraftTranscript = existing?.summaryTextAr || '';
  state.audioDraftError = '';
  notifyRender();
}

export function closeSubtopicAudioEditor(): void {
  state.audioEditorTarget = null;
  state.audioDraftLink = '';
  state.audioDraftTranscript = '';
  state.audioDraftError = '';
  notifyRender();
}

export function saveSubtopicAudioFromEditor(): void {
  if (!state.isSuperAdmin || !state.audioEditorTarget) return;
  const target = state.audioEditorTarget;
  const fileId = extractDriveFileId(state.audioDraftLink);
  if (!fileId) {
    state.audioDraftError = 'Link atau File ID Google Drive tidak valid. Tempel link berbagi Drive (contoh: https://drive.google.com/file/d/.../view).';
    notifyRender();
    return;
  }

  const key = subtopicAudioKey(target.bookId, target.unitId, target.subtopicIndex);
  const summaryText = state.audioDraftTranscript.trim();
  const nextEntry: SubtopicAudioEntry = {
    bookId: target.bookId,
    unitId: target.unitId,
    subtopicIndex: target.subtopicIndex,
    driveFileId: fileId,
    driveUrl: buildDriveViewUrl(fileId),
    titleAr: target.titleAr,
    titleId: target.titleId,
    ...(summaryText ? { summaryTextAr: summaryText } : {}),
    updatedAt: new Date().toISOString().slice(0, 10),
    updatedBy: state.currentUser?.name || 'Super Admin'
  };

  state.subtopicAudios = {
    ...state.subtopicAudios,
    [key]: nextEntry
  };
  state.audioEditorTarget = null;
  state.audioDraftLink = '';
  state.audioDraftTranscript = '';
  state.audioDraftError = '';
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

export function removeSubtopicAudioFromEditor(): void {
  if (!state.isSuperAdmin || !state.audioEditorTarget) return;
  const target = state.audioEditorTarget;
  const key = subtopicAudioKey(target.bookId, target.unitId, target.subtopicIndex);
  if (audioPlayer.getSnapshot().track?.audioKey === key) {
    audioPlayer.stop();
  }
  const next = { ...state.subtopicAudios };
  delete next[key];
  state.subtopicAudios = next;
  state.audioEditorTarget = null;
  state.audioDraftLink = '';
  state.audioDraftTranscript = '';
  state.audioDraftError = '';
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

export function openBulkAudioModal(): void {
  if (!state.isSuperAdmin) return;
  state.showBulkAudioModal = true;
  state.bulkAudioError = '';
  state.bulkAudioMessage = '';
  notifyRender();
}

export function closeBulkAudioModal(): void {
  state.showBulkAudioModal = false;
  state.bulkAudioError = '';
  notifyRender();
}

export function submitBulkAudioImport(): void {
  if (!state.isSuperAdmin) return;
  const res = parseBulkAudioJson(state.bulkAudioInput, state.booksData);
  if (res.error) {
    state.bulkAudioError = res.error;
    state.bulkAudioMessage = '';
    notifyRender();
    return;
  }

  state.subtopicAudios = {
    ...state.subtopicAudios,
    ...res.entries
  };
  state.bulkAudioInput = '';
  state.bulkAudioError = '';
  state.showBulkAudioModal = false;
  state.bulkAudioMessage = `Berhasil mengimpor ${res.importedCount} audio sub-bab${
    res.skippedCount > 0 ? ` (${res.skippedCount} entri dilewati)` : ''
  } dan menyinkronkannya ke server.`;
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

