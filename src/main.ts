import './styles/app.css';
import { Capacitor } from '@capacitor/core';
import {
  bmKey,
  buildKajianWhatsAppText,
  checkAppUpdate,
  clearKajianMarker,
  curBookMeta,
  curUnit,
  ensureBookReadyAndOpen,
  FLAG_REASONS,
  fKey,
  initializeApp,
  isMaterialLocked,
  isQuizLocked,
  loadAdminUsers,
  loadLeaderboard,
  loginAdminWithCloud,
  loginStudentWithCloud,
  logoutWithCloud,
  notifyRender,
  openBook,
  refreshAccessConfig,
  registerStudentWithCloud,
  removeOfflineBook,
  runAppUpdate,
  saveKajianMarkerOnCurrentPage,
  saveState,
  scheduleCloudSync,
  state,
  submitResetStudentPassword,
  subscribe,
  syncAccessConfigToCloud,
  syncProgressNow,
  uKey
} from './state/store';
import type { KajianMarkerKind, ReaderFont, ReaderMode, ReaderTheme, ScreenName } from './types/library';
import { renderApp, renderMainAndIcons } from './ui/layout';

if (Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('is-native-app');
}

function updateClock(): void {
  const el = document.getElementById('androidClock');
  if (!el) return;
  const now = new Date();
  el.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function setFrameMode(mode: 'phone' | 'expanded'): void {
  const frame = document.getElementById('phoneFrame');
  const bar = document.getElementById('desktopToolbar');
  const btnP = document.getElementById('btnModePhone');
  const btnT = document.getElementById('btnModeTablet');
  if (!frame || !bar || !btnP || !btnT) return;
  if (mode === 'expanded') {
    frame.classList.add('expanded');
    bar.classList.add('expanded');
    btnT.className = 'px-2.5 py-1 rounded-full font-medium transition-colors bg-emeraldDeep text-white';
    btnP.className = 'px-2.5 py-1 rounded-full font-medium transition-colors text-inkMuted hover:text-ink';
  } else {
    frame.classList.remove('expanded');
    bar.classList.remove('expanded');
    btnP.className = 'px-2.5 py-1 rounded-full font-medium transition-colors bg-emeraldDeep text-white';
    btnT.className = 'px-2.5 py-1 rounded-full font-medium transition-colors text-inkMuted hover:text-ink';
  }
}

function setReaderTheme(theme: ReaderTheme): void {
  state.readerTheme = theme;
  const frame = document.getElementById('phoneFrame');
  if (frame) frame.setAttribute('data-theme', theme);
  saveState();
  notifyRender();
}

function switchScreen(scr: ScreenName): void {
  if (scr === 'toc' && !state.booksData[state.currentBookId]) {
    state.screen = 'library';
  } else {
    state.screen = scr;
  }
  state.confirmReset = false;
  notifyRender(true);
  if (state.screen === 'library' || state.screen === 'toc' || state.screen === 'progress') {
    void refreshAccessConfig();
  }
  if (state.screen === 'progress' && state.authToken) {
    void loadLeaderboard();
    if (state.isSuperAdmin && state.adminUsers.length === 0) {
      void loadAdminUsers();
    }
  }
}

function handleNavPrimary(): void {
  if (state.screen === 'reader' || state.screen === 'quiz') {
    switchScreen('toc');
  } else if (state.screen === 'progress') {
    switchScreen(state.currentBookId && state.booksData[state.currentBookId] ? 'toc' : 'library');
  } else {
    switchScreen('library');
  }
}

function toggleModule(modId: string): void {
  if (state.expandedModules.has(modId)) state.expandedModules.delete(modId);
  else state.expandedModules.add(modId);
  notifyRender();
}

function openUnitReader(unitId: string, pageIdx = 0): void {
  if (isMaterialLocked(state.currentBookId, unitId)) return;
  state.currentUnitId = unitId;
  const u = curUnit();
  state.currentPageIdx = Math.max(0, Math.min(pageIdx, (u?.pages.length || 1) - 1));
  state.screen = 'reader';
  saveState();
  notifyRender(true);
}

function openUnitQuiz(unitId: string): void {
  if (isQuizLocked(state.currentBookId, unitId)) return;
  state.currentUnitId = unitId;
  state.screen = 'quiz';
  saveState();
  notifyRender(true);
}

function jumpToBookPage(bp: number): void {
  const u = curUnit();
  if (!u) return;
  const idx = u.pages.findIndex((p) => p.book_page >= bp);
  if (idx !== -1) {
    state.currentPageIdx = idx;
    saveState();
    notifyRender(true);
  }
}

function changePage(delta: number): void {
  const u = curUnit();
  if (!u) return;
  const next = state.currentPageIdx + delta;
  if (next >= 0 && next < u.pages.length) {
    state.currentPageIdx = next;
    saveState();
    notifyRender(true);
  }
}

function setReaderMode(m: ReaderMode): void {
  state.readerMode = m;
  saveState();
  notifyRender();
}

function adjustFontSize(d: number): void {
  state.arabicFontSize = Math.max(17, Math.min(30, state.arabicFontSize + d));
  saveState();
  notifyRender();
}

function setReaderFont(f: ReaderFont): void {
  state.readerFont = f;
  saveState();
  notifyRender();
}

function toggleHarakat(): void {
  state.showHarakat = !state.showHarakat;
  saveState();
  notifyRender();
}

function togglePageBookmark(): void {
  const bm = curBookMeta();
  const u = curUnit();
  if (!bm || !u) return;
  const page = u.pages[state.currentPageIdx] || u.pages[0];
  if (!page) return;
  const k = bmKey(state.currentBookId, u.unit_id, page.book_page);
  if (state.bookmarks[k]) {
    delete state.bookmarks[k];
  } else {
    state.bookmarks[k] = {
      bookId: state.currentBookId,
      unitId: u.unit_id,
      pageIdx: state.currentPageIdx,
      bookPage: page.book_page,
      unitNumber: u.unit_number,
      unitTitle: u.title_id,
      bookTitle: bm.title_id,
      category: bm.category,
      savedAt: new Date().toISOString().slice(0, 10)
    };
  }
  scheduleCloudSync();
  notifyRender();
}

function openBookmark(bookId: string, unitId: string, pageIdx: number): void {
  if (isMaterialLocked(bookId, unitId)) return;
  void ensureBookReadyAndOpen(bookId, 'reader', unitId, pageIdx || 0);
}

function removeBookmark(k: string): void {
  delete state.bookmarks[k];
  scheduleCloudSync();
  notifyRender();
}

function toggleUnitComplete(unitId: string): void {
  const k = uKey(state.currentBookId, unitId);
  if (state.completedUnits.has(k)) state.completedUnits.delete(k);
  else state.completedUnits.add(k);
  scheduleCloudSync();
  notifyRender();
}

function answerQuiz(unitId: string, exIdx: number, optIdx: number): void {
  const k = uKey(state.currentBookId, unitId);
  if (!state.quizAnswers[k]) state.quizAnswers[k] = {};
  if (typeof state.quizAnswers[k][exIdx] === 'number') return;
  state.quizAnswers[k][exIdx] = optIdx;
  scheduleCloudSync();
  notifyRender();
}

function toggleQuestionTranslation(unitId: string, exIdx: number): void {
  const k = `${state.currentBookId}::${unitId}_${exIdx}`;
  const on = state.translateAllQuiz
    ? state.translatedQuestions[k] !== false
    : Boolean(state.translatedQuestions[k]);
  state.translatedQuestions[k] = !on;
  notifyRender();
}

function toggleTranslateAll(): void {
  state.translateAllQuiz = !state.translateAllQuiz;
  state.translatedQuestions = {};
  saveState();
  notifyRender();
}

function resetUnitQuiz(unitId: string): void {
  delete state.quizAnswers[uKey(state.currentBookId, unitId)];
  scheduleCloudSync();
  notifyRender(true);
}

function toggleFlagEditor(bookId: string, unitId: string, exId: string): void {
  const k = fKey(bookId, unitId, exId);
  if (state.openFlagKey === k) {
    state.openFlagKey = null;
  } else {
    state.openFlagKey = k;
    const existing = state.flaggedQuestions[k];
    state.draftFlagReason = existing ? existing.reason : FLAG_REASONS[0];
    state.draftFlagNote = existing ? existing.note || '' : '';
  }
  notifyRender();
}

function setDraftFlagReason(reason: string): void {
  state.draftFlagReason = reason;
  notifyRender();
}

function setDraftFlagNote(note: string): void {
  state.draftFlagNote = note;
}

function closeFlagEditor(): void {
  state.openFlagKey = null;
  notifyRender();
}

function saveQuestionFlag(bookId: string, unitId: string, exId: string, exIdx: number): void {
  const k = fKey(bookId, unitId, exId);
  state.flaggedQuestions[k] = {
    bookId,
    unitId,
    exId,
    exIdx,
    reason: state.draftFlagReason || FLAG_REASONS[0],
    note: (state.draftFlagNote || '').trim(),
    createdAt: new Date().toISOString().slice(0, 10)
  };
  state.openFlagKey = null;
  scheduleCloudSync();
  notifyRender();
}

function removeQuestionFlag(k: string): void {
  delete state.flaggedQuestions[k];
  if (state.openFlagKey === k) state.openFlagKey = null;
  scheduleCloudSync();
  notifyRender();
}

function jumpToFlaggedQuestion(bookId: string, unitId: string): void {
  void ensureBookReadyAndOpen(bookId, 'quiz', unitId, 0);
}

function copyFlaggedReport(): void {
  const items = Object.values(state.flaggedQuestions);
  if (!items.length) return;
  const lines = ['Laporan Koreksi Soal — Mudzakaroh Maktabah Imam Syatiby', ''];
  items.forEach((it, idx) => {
    const bm = state.catalog?.books.find((b) => b.book_id === it.bookId);
    const u = state.booksData[it.bookId]?.units[it.unitId];
    const bTitle = bm ? bm.title_id : it.bookId;
    const uLabel = u ? `Unit ${u.unit_number}` : it.unitId;
    lines.push(
      `${idx + 1}. [${bTitle} • ${uLabel} • Soal #${it.exIdx + 1} (${it.exId})] ${it.reason}${
        it.note ? ' — ' + it.note : ''
      }`
    );
  });
  const text = lines.join('\n');
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  state.copiedReport = true;
  notifyRender();
  setTimeout(() => {
    state.copiedReport = false;
    notifyRender();
  }, 2000);
}

function openAdminModal(): void {
  if (state.currentUser && !state.currentUser.canAdmin && !state.isSuperAdmin) return;
  state.showAdminModal = true;
  state.adminPinInput = '';
  state.adminPinError = '';
  notifyRender();
}

function closeAdminModal(): void {
  state.showAdminModal = false;
  state.adminPinError = '';
  notifyRender();
}

function updateAdminPinInput(val: string): void {
  state.adminPinInput = val;
}

function submitAdminLogin(): void {
  void loginAdminWithCloud(true);
}

function logoutSuperAdmin(): void {
  state.isSuperAdmin = false;
  if (state.currentUser) {
    state.currentUser.isAdmin = false;
    if (state.currentUser.role === 'admin') {
      state.currentUser = {
        role: 'student',
        canAdmin: true,
        username: 'azhar',
        name: 'Azhar Hajid',
        classCode: 'Maktabah Imam Syatiby'
      };
    }
  }
  saveState();
  notifyRender();
}

function openKajianEditor(kind: KajianMarkerKind): void {
  if (!state.isSuperAdmin) return;
  const u = curUnit();
  const page = u?.pages[state.currentPageIdx] || u?.pages[0];
  const existing = state.kajianMarkers[state.currentBookId]?.[kind];
  const isSamePage = Boolean(existing && u && page && existing.unitId === u.unit_id && existing.bookPage === page.book_page);
  state.kajianEditorKind = kind;
  state.kajianDraftNote = isSamePage ? existing?.note || '' : '';
  notifyRender();
}

function closeKajianEditor(): void {
  state.kajianEditorKind = null;
  state.kajianDraftNote = '';
  notifyRender();
}

function setKajianDraftNote(val: string): void {
  state.kajianDraftNote = val;
}

function saveKajianMarker(): void {
  if (!state.kajianEditorKind) return;
  saveKajianMarkerOnCurrentPage(state.kajianEditorKind, state.kajianDraftNote);
}

function removeKajianMarker(kind: KajianMarkerKind): void {
  clearKajianMarker(state.currentBookId, kind);
}

function openKajianMarkerPage(bookId: string, kind: KajianMarkerKind): void {
  const m = state.kajianMarkers[bookId]?.[kind];
  if (!m) return;
  const u = state.booksData[bookId]?.units[m.unitId];
  const pIdx = u ? u.pages.findIndex((p) => p.book_page === m.bookPage) : -1;
  void ensureBookReadyAndOpen(bookId, 'reader', m.unitId, pIdx >= 0 ? pIdx : m.pageIdx);
}

function shareKajianWa(bookId: string): void {
  const text = buildKajianWhatsAppText(bookId);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
}

function copyKajianSummary(bookId: string): void {
  const text = buildKajianWhatsAppText(bookId);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  state.copiedKajianBookId = bookId;
  notifyRender();
  setTimeout(() => {
    state.copiedKajianBookId = null;
    notifyRender();
  }, 2000);
}

function toggleBookLock(bookId: string): void {
  if (!state.isSuperAdmin) return;
  if (state.lockedBooks.has(bookId)) state.lockedBooks.delete(bookId);
  else state.lockedBooks.add(bookId);
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

function toggleMaterialLock(bookId: string, unitId: string): void {
  if (!state.isSuperAdmin) return;
  const k = uKey(bookId, unitId);
  if (state.lockedMaterials.has(k)) state.lockedMaterials.delete(k);
  else state.lockedMaterials.add(k);
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

function toggleQuizLock(bookId: string, unitId: string): void {
  if (!state.isSuperAdmin) return;
  const k = uKey(bookId, unitId);
  if (state.lockedQuizzes.has(k)) state.lockedQuizzes.delete(k);
  else state.lockedQuizzes.add(k);
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

function toggleModuleLock(bookId: string, modId: string): void {
  if (!state.isSuperAdmin) return;
  const mod = state.booksData[bookId]?.toc.modules.find((m) => m.module_id === modId);
  if (!mod) return;
  const allLocked = mod.units.every(
    (u) =>
      state.lockedMaterials.has(uKey(bookId, u.unit_id)) && state.lockedQuizzes.has(uKey(bookId, u.unit_id))
  );
  mod.units.forEach((u) => {
    const k = uKey(bookId, u.unit_id);
    if (allLocked) {
      state.lockedMaterials.delete(k);
      state.lockedQuizzes.delete(k);
    } else {
      state.lockedMaterials.add(k);
      state.lockedQuizzes.add(k);
    }
  });
  saveState();
  void syncAccessConfigToCloud();
  notifyRender();
}

function copyAccessConfig(): void {
  const cfg = {
    updated_at: new Date().toISOString().slice(0, 10),
    locked_books: Array.from(state.lockedBooks),
    locked_materials: Array.from(state.lockedMaterials),
    locked_quizzes: Array.from(state.lockedQuizzes),
    kajian_markers: state.kajianMarkers
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(JSON.stringify(cfg, null, 2)).catch(() => {});
  }
  state.copiedAccessConfig = true;
  notifyRender();
  setTimeout(() => {
    state.copiedAccessConfig = false;
    notifyRender();
  }, 2000);
}

function setLoginTab(tab: 'student' | 'admin'): void {
  state.loginTab = tab;
  state.loginError = '';
  notifyRender();
}

function setStudentAuthMode(mode: 'login' | 'register'): void {
  state.studentAuthMode = mode;
  state.loginError = '';
  notifyRender();
}

function updateAuthField(
  field: 'loginUsername' | 'loginPassword' | 'regName' | 'regUsername' | 'regClass' | 'regPassword' | 'adminPinInput',
  value: string
): void {
  state[field] = value;
}

function submitStudentLogin(): void {
  void loginStudentWithCloud();
}

function submitStudentRegister(): void {
  void registerStudentWithCloud();
}

function submitAdminPanelLogin(): void {
  void loginAdminWithCloud(false);
}

function logoutAccount(): void {
  logoutWithCloud();
}

function setLeaderboardFilter(bookId: string): void {
  state.leaderboardBookFilter = bookId;
  notifyRender();
}

function toggleLeaderboardExpand(username: string): void {
  state.expandedLeaderboardUser = state.expandedLeaderboardUser === username ? null : username;
  notifyRender();
}

function refreshLeaderboard(): void {
  void loadLeaderboard();
}

function refreshAdminUsers(): void {
  void loadAdminUsers();
}

function setAdminUserSearch(val: string): void {
  state.adminUserSearch = val;
  renderMainAndIcons();
}

function openResetPasswordModal(userId: number): void {
  const found = state.adminUsers.find((u) => u.id === userId) || null;
  if (!found) return;
  state.resetTargetUser = found;
  state.resetNewPassword = '';
  state.resetPasswordMessage = '';
  notifyRender();
}

function closeResetPasswordModal(): void {
  state.resetTargetUser = null;
  state.resetNewPassword = '';
  notifyRender();
}

function setResetNewPassword(val: string): void {
  state.resetNewPassword = val;
}

function confirmResetStudentPassword(): void {
  void submitResetStudentPassword();
}

function toggleAutoUpdate(): void {
  state.autoUpdateEnabled = !state.autoUpdateEnabled;
  saveState();
  notifyRender();
}

function setLibSearch(val: string): void {
  state.libSearch = val;
  renderMainAndIcons();
}

function setSelectedCategory(cat: string): void {
  state.selectedCategory = cat;
  notifyRender();
}

function setTocSearch(val: string): void {
  state.tocSearch = val;
  renderMainAndIcons();
}

function clearDownloadError(): void {
  state.downloadError = '';
  notifyRender();
}

function setConfirmReset(val: boolean): void {
  state.confirmReset = val;
  notifyRender();
}

function resetAllProgress(): void {
  state.completedUnits = new Set();
  state.quizAnswers = {};
  state.confirmReset = false;
  scheduleCloudSync();
  notifyRender();
}

Object.assign(window, {
  setFrameMode,
  setReaderTheme,
  switchScreen,
  handleNavPrimary,
  openBook: (id: string) => void openBook(id),
  removeOfflineBook: (id: string) => void removeOfflineBook(id),
  toggleModule,
  openUnitReader,
  openUnitQuiz,
  jumpToBookPage,
  changePage,
  setReaderMode,
  adjustFontSize,
  setReaderFont,
  toggleHarakat,
  togglePageBookmark,
  openBookmark,
  removeBookmark,
  toggleUnitComplete,
  answerQuiz,
  toggleQuestionTranslation,
  toggleTranslateAll,
  resetUnitQuiz,
  toggleFlagEditor,
  setDraftFlagReason,
  setDraftFlagNote,
  closeFlagEditor,
  saveQuestionFlag,
  removeQuestionFlag,
  jumpToFlaggedQuestion,
  copyFlaggedReport,
  openAdminModal,
  closeAdminModal,
  updateAdminPinInput,
  submitAdminLogin,
  logoutSuperAdmin,
  openKajianEditor,
  closeKajianEditor,
  setKajianDraftNote,
  saveKajianMarker,
  removeKajianMarker,
  openKajianMarkerPage,
  shareKajianWa,
  copyKajianSummary,
  toggleBookLock,
  toggleMaterialLock,
  toggleQuizLock,
  toggleModuleLock,
  copyAccessConfig,
  setLoginTab,
  setStudentAuthMode,
  updateAuthField,
  submitStudentLogin,
  submitStudentRegister,
  submitAdminPanelLogin,
  logoutAccount,
  setLeaderboardFilter,
  toggleLeaderboardExpand,
  refreshLeaderboard,
  refreshAdminUsers,
  setAdminUserSearch,
  openResetPasswordModal,
  closeResetPasswordModal,
  setResetNewPassword,
  confirmResetStudentPassword,
  toggleAutoUpdate,
  checkAppUpdate: (silent?: boolean) => void checkAppUpdate(Boolean(silent)),
  runAppUpdate: () => void runAppUpdate(),
  syncNow: () => void syncProgressNow(true),
  setLibSearch,
  setSelectedCategory,
  setTocSearch,
  clearDownloadError,
  setConfirmReset,
  resetAllProgress
});

subscribe(renderApp);
updateClock();
setInterval(updateClock, 30000);
void initializeApp();
