import { bookStorage } from '../services/bookStorage';
import { downloadAndExtractBook, fetchLibraryCatalog } from '../services/libraryService';
import {
  compareSemver,
  fetchRemoteVersionManifest,
  installOtaBundle,
  notifyNativeUpdaterReady
} from '../services/updaterService';
import type {
  BookData,
  BookMeta,
  BookmarkItem,
  CurrentUser,
  FlaggedQuestionItem,
  LibraryCatalog,
  ReaderFont,
  ReaderMode,
  ReaderTheme,
  ScreenName,
  StudentAccount,
  UnitData,
  UpdateStatus,
  VersionManifest
} from '../types/library';

export const APP_VERSION = '2.1.0';
export const STORAGE_KEY = 'mudzakaroh_maktabah_v1_state';
export const SUPER_ADMIN_PIN = '1443';

export const FLAG_REASONS = [
  'Kunci jawaban keliru',
  'Typo / Bahasa Arab',
  'Terjemahan kurang tepat',
  'Tidak sesuai kitab'
];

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
  currentUser?: CurrentUser | null;
  registeredStudents?: StudentAccount[];
  bookmarks?: Record<string, BookmarkItem>;
  showHarakat?: boolean;
  autoUpdateEnabled?: boolean;
  appVersion?: string;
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
  copiedAccessConfig: boolean;
  currentUser: CurrentUser | null;
  registeredStudents: StudentAccount[];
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
    saved?.currentUser && (saved.currentUser.isAdmin || saved.currentUser.role === 'admin')
  ),
  showAdminModal: false,
  adminPinInput: '',
  adminPinError: '',
  lockedBooks: new Set(saved?.lockedBooks || []),
  lockedMaterials: new Set(saved?.lockedMaterials || []),
  lockedQuizzes: new Set(saved?.lockedQuizzes || []),
  copiedAccessConfig: false,
  currentUser: saved?.currentUser || null,
  registeredStudents: saved?.registeredStudents || [
    { username: 'ahmad', password: '1234', name: 'Ahmad Fauzi', classCode: 'Halaqah Ushul-01' }
  ],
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
  confirmReset: false
};

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyRender(scrollTop = false): void {
  listeners.forEach((fn) => fn());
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
        currentUser: state.currentUser,
        registeredStudents: state.registeredStudents,
        bookmarks: state.bookmarks,
        showHarakat: state.showHarakat,
        autoUpdateEnabled: state.autoUpdateEnabled,
        appVersion: state.appVersion
      })
    );
  } catch {
    // Ignore localStorage quota failure
  }
}

export function uKey(bookId: string, unitId: string): string {
  return `${bookId}::${unitId}`;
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
      if (!state.booksData[bookId]) {
        const data = await bookStorage.loadBook(bookId);
        if (data) {
          state.booksData[bookId] = data;
        } else {
          state.downloadedBooks.delete(bookId);
        }
      }
    })
  );
  saveState();
}

export async function initializeApp(): Promise<void> {
  void notifyNativeUpdaterReady();
  try {
    const [catalog] = await Promise.all([fetchLibraryCatalog(true), hydrateDownloadedBooks()]);
    state.catalog = catalog;
    if (catalog.books.length > 0 && !catalog.books.some((b) => b.book_id === state.currentBookId)) {
      state.currentBookId = catalog.books[0].book_id;
    }
    state.loadError = '';
    notifyRender();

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

  // On-demand download: extract .zip, store offline, and STAY on library screen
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

  // Ensure book data is loaded into memory from offline storage
  if (!state.booksData[bookId]) {
    const cached = await bookStorage.loadBook(bookId);
    if (cached) {
      state.booksData[bookId] = cached;
    } else {
      state.downloadedBooks.delete(bookId);
      saveState();
      await openBook(bookId);
      return;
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
}

export async function removeOfflineBook(bookId: string): Promise<void> {
  await bookStorage.deleteBook(bookId);
  state.downloadedBooks.delete(bookId);
  delete state.booksData[bookId];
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
    state.updateMessage = 'Gagal memasang pembaruan OTA. Silakan coba lagi.';
  }
  notifyRender();
}
