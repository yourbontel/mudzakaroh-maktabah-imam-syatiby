import './styles/app.css';
import { Capacitor } from '@capacitor/core';
import {
  bmKey,
  checkAppUpdate,
  curBookMeta,
  curUnit,
  ensureBookReadyAndOpen,
  FLAG_REASONS,
  fKey,
  initializeApp,
  isMaterialLocked,
  isQuizLocked,
  notifyRender,
  openBook,
  removeOfflineBook,
  runAppUpdate,
  saveState,
  state,
  subscribe,
  SUPER_ADMIN_PIN,
  uKey
} from './state/store';
import type { ReaderFont, ReaderMode, ReaderTheme, ScreenName } from './types/library';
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
  saveState();
  notifyRender();
}

function openBookmark(bookId: string, unitId: string, pageIdx: number): void {
  if (isMaterialLocked(bookId, unitId)) return;
  void ensureBookReadyAndOpen(bookId, 'reader', unitId, pageIdx || 0);
}

function removeBookmark(k: string): void {
  delete state.bookmarks[k];
  saveState();
  notifyRender();
}

function toggleUnitComplete(unitId: string): void {
  const k = uKey(state.currentBookId, unitId);
  if (state.completedUnits.has(k)) state.completedUnits.delete(k);
  else state.completedUnits.add(k);
  saveState();
  notifyRender();
}

function answerQuiz(unitId: string, exIdx: number, optIdx: number): void {
  const k = uKey(state.currentBookId, unitId);
  if (!state.quizAnswers[k]) state.quizAnswers[k] = {};
  if (typeof state.quizAnswers[k][exIdx] === 'number') return;
  state.quizAnswers[k][exIdx] = optIdx;
  saveState();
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
  saveState();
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
  saveState();
  notifyRender();
}

function removeQuestionFlag(k: string): void {
  delete state.flaggedQuestions[k];
  if (state.openFlagKey === k) state.openFlagKey = null;
  saveState();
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
  if ((state.adminPinInput || '').trim() === SUPER_ADMIN_PIN) {
    state.isSuperAdmin = true;
    if (state.currentUser) {
      state.currentUser.isAdmin = true;
    } else {
      state.currentUser = {
        role: 'student',
        isAdmin: true,
        username: 'ahmad',
        name: 'Ahmad Fauzi',
        classCode: 'Halaqah Ushul-01'
      };
    }
    state.showAdminModal = false;
    state.adminPinInput = '';
    state.adminPinError = '';
    saveState();
    notifyRender();
  } else {
    state.adminPinError = 'PIN salah. Gunakan PIN demo: 1443';
    notifyRender();
  }
}

function logoutSuperAdmin(): void {
  state.isSuperAdmin = false;
  if (state.currentUser) {
    state.currentUser.isAdmin = false;
    if (state.currentUser.role === 'admin') {
      state.currentUser = {
        role: 'student',
        username: 'ahmad',
        name: 'Ahmad Fauzi',
        classCode: 'Halaqah Ushul-01'
      };
    }
  }
  saveState();
  notifyRender();
}

function toggleBookLock(bookId: string): void {
  if (!state.isSuperAdmin) return;
  if (state.lockedBooks.has(bookId)) state.lockedBooks.delete(bookId);
  else state.lockedBooks.add(bookId);
  saveState();
  notifyRender();
}

function toggleMaterialLock(bookId: string, unitId: string): void {
  if (!state.isSuperAdmin) return;
  const k = uKey(bookId, unitId);
  if (state.lockedMaterials.has(k)) state.lockedMaterials.delete(k);
  else state.lockedMaterials.add(k);
  saveState();
  notifyRender();
}

function toggleQuizLock(bookId: string, unitId: string): void {
  if (!state.isSuperAdmin) return;
  const k = uKey(bookId, unitId);
  if (state.lockedQuizzes.has(k)) state.lockedQuizzes.delete(k);
  else state.lockedQuizzes.add(k);
  saveState();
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
  notifyRender();
}

function copyAccessConfig(): void {
  const cfg = {
    updated_at: new Date().toISOString().slice(0, 10),
    locked_books: Array.from(state.lockedBooks),
    locked_materials: Array.from(state.lockedMaterials),
    locked_quizzes: Array.from(state.lockedQuizzes)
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

function submitStudentLogin(useDemo = false): void {
  if (useDemo) {
    state.currentUser = {
      role: 'student',
      username: 'ahmad',
      name: 'Ahmad Fauzi',
      classCode: 'Halaqah Ushul-01'
    };
    state.isSuperAdmin = false;
    state.loginError = '';
    state.loginNotice = '';
    state.screen = 'library';
    saveState();
    notifyRender(true);
    return;
  }
  const uname = (state.loginUsername || '').trim().toLowerCase();
  const pass = (state.loginPassword || '').trim();
  if (!uname || !pass) {
    state.loginError = 'Masukkan username/email dan kata sandi.';
    notifyRender();
    return;
  }
  const found = state.registeredStudents.find(
    (s) => s.username.toLowerCase() === uname && s.password === pass
  );
  if (!found) {
    state.loginError =
      'Akun belum terdaftar atau kata sandi salah. Silakan daftar akun baru atau coba Akun Demo (ahmad / 1234).';
    notifyRender();
    return;
  }
  state.currentUser = {
    role: 'student',
    username: found.username,
    name: found.name,
    classCode: found.classCode
  };
  state.isSuperAdmin = false;
  state.loginError = '';
  state.loginNotice = '';
  state.screen = 'library';
  saveState();
  notifyRender(true);
}

function submitStudentRegister(): void {
  const name = (state.regName || '').trim();
  const uname = (state.regUsername || '').trim().toLowerCase();
  const cls = (state.regClass || '').trim() || 'Pelajar Umum';
  const pass = (state.regPassword || '').trim();
  if (!name || !uname || !pass) {
    state.loginError = 'Nama lengkap, username/email, dan kata sandi wajib diisi.';
    notifyRender();
    return;
  }
  if (pass.length < 4) {
    state.loginError = 'Kata sandi minimal 4 karakter.';
    notifyRender();
    return;
  }
  if (state.registeredStudents.some((s) => s.username.toLowerCase() === uname)) {
    state.loginError = 'Username/email ini sudah terdaftar. Silakan masuk atau gunakan username lain.';
    notifyRender();
    return;
  }
  const acc = { username: uname, password: pass, name, classCode: cls };
  state.registeredStudents.push(acc);
  state.currentUser = {
    role: 'student',
    username: acc.username,
    name: acc.name,
    classCode: acc.classCode
  };
  state.isSuperAdmin = false;
  state.regName = '';
  state.regUsername = '';
  state.regClass = '';
  state.regPassword = '';
  state.loginError = '';
  state.loginNotice = '';
  state.studentAuthMode = 'login';
  state.screen = 'library';
  saveState();
  notifyRender(true);
}

function submitAdminPanelLogin(): void {
  if ((state.adminPinInput || '').trim() === SUPER_ADMIN_PIN) {
    const stu = state.registeredStudents[0] || {
      username: 'ahmad',
      name: 'Ahmad Fauzi',
      classCode: 'Halaqah Ushul-01'
    };
    state.currentUser = {
      role: 'student',
      isAdmin: true,
      username: stu.username,
      name: stu.name,
      classCode: stu.classCode
    };
    state.isSuperAdmin = true;
    state.showAdminModal = false;
    state.adminPinInput = '';
    state.adminPinError = '';
    state.loginError = '';
    state.screen = 'library';
    saveState();
    notifyRender(true);
  } else {
    state.loginError = 'PIN Super Admin salah. Gunakan PIN demo: 1443';
    notifyRender();
  }
}

function logoutAccount(): void {
  state.currentUser = null;
  state.isSuperAdmin = false;
  state.loginTab = 'student';
  state.studentAuthMode = 'login';
  state.loginError = '';
  state.loginPassword = '';
  state.adminPinInput = '';
  saveState();
  notifyRender(true);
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
  saveState();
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
  toggleAutoUpdate,
  checkAppUpdate: (silent?: boolean) => void checkAppUpdate(Boolean(silent)),
  runAppUpdate: () => void runAppUpdate(),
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
