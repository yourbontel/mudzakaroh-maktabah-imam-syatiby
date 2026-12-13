import './styles/app.css';
import { audioPlayer } from './services/audioPlayer';
import {
  bmKey,
  buildKajianWhatsAppText,
  checkAppUpdate,
  clearAllAudioCache,
  clearKajianMarker,
  closeBulkAudioModal,
  closeChangeAdminPinModal,
  closeSubtopicAudioEditor,
  curBookMeta,
  curUnit,
  demoteSuperAdminWithCloud,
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
  openBulkAudioModal,
  openChangeAdminPinModal,
  openSubtopicAudioEditor,
  playOrToggleSubtopicAudio,
  refreshAccessConfig,
  refreshAudioCacheStats,
  registerStudentWithCloud,
  removeOfflineBook,
  removeSubtopicAudioFromEditor,
  runAppUpdate,
  saveKajianMarkerOnCurrentPage,
  saveState,
  saveSubtopicAudioFromEditor,
  scheduleCloudSync,
  state,
  submitBulkAudioImport,
  submitChangeAdminPin,
  submitResetStudentPassword,
  subscribe,
  syncAccessConfigToCloud,
  syncProgressNow,
  uKey
} from './state/store';
import type {
  KajianMarkerKind,
  KajianSentenceLang,
  ReaderFont,
  ReaderMode,
  ReaderTheme,
  ScreenName
} from './types/library';
import { renderApp, renderMainAndIcons } from './ui/layout';
import { parseKitabPage } from './utils/formatters';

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
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  notifyRender(true);
  if (state.screen === 'library' || state.screen === 'toc' || state.screen === 'progress') {
    void refreshAccessConfig();
  }
  if (state.screen === 'progress') {
    void refreshAudioCacheStats();
    if (state.authToken) {
      void loadLeaderboard();
      if (state.isSuperAdmin && state.adminUsers.length === 0) {
        void loadAdminUsers();
      }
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
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.selectedSubtopicIdx = null;
  state.currentUnitId = unitId;
  const u = curUnit();
  state.currentPageIdx = Math.max(0, Math.min(pageIdx, (u?.pages.length || 1) - 1));
  state.screen = 'reader';
  saveState();
  notifyRender(true);
}

function openUnitQuiz(unitId: string): void {
  if (isQuizLocked(state.currentBookId, unitId)) return;
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.currentUnitId = unitId;
  state.screen = 'quiz';
  saveState();
  notifyRender(true);
}

function jumpToBookPage(bp: number, subtopicIdx?: number): void {
  const u = curUnit();
  if (!u) return;
  const idx = u.pages.findIndex((p) => p.book_page >= bp);
  if (idx !== -1) {
    state.kajianSelectionKind = null;
    state.kajianEditorKind = null;
    state.currentPageIdx = idx;
    state.selectedSubtopicIdx = typeof subtopicIdx === 'number' && !Number.isNaN(subtopicIdx) ? subtopicIdx : null;
    saveState();
    notifyRender(true);
  }
}

function changePage(delta: number): void {
  const u = curUnit();
  if (!u) return;
  const next = state.currentPageIdx + delta;
  if (next >= 0 && next < u.pages.length) {
    state.kajianSelectionKind = null;
    state.kajianEditorKind = null;
    state.selectedSubtopicIdx = null;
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

function openKajianEditor(kind: KajianMarkerKind): void {
  if (!state.isSuperAdmin) return;
  state.kajianSelectionKind = kind;
  state.kajianEditorKind = null;
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  notifyRender();
}

function cancelKajianSelection(): void {
  state.kajianSelectionKind = null;
  state.kajianEditorKind = null;
  state.kajianDraftNote = '';
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  notifyRender();
}

function selectKajianSentence(sentenceIdx: number, sentenceLang: KajianSentenceLang): void {
  if (!state.isSuperAdmin || !state.kajianSelectionKind || sentenceIdx < 1) return;
  const u = curUnit();
  const page = u?.pages[state.currentPageIdx] || u?.pages[0];
  if (!u || !page) return;
  const parsed = parseKitabPage(sentenceLang === 'id' ? page.text_id : page.text_ar, sentenceLang, true);
  const sentence = parsed.sentencesByIndex.get(sentenceIdx);
  if (!sentence) return;
  const kind = state.kajianSelectionKind;
  const existing = state.kajianMarkers[state.currentBookId]?.[kind];
  const isSameSentence = Boolean(
    existing &&
      existing.unitId === u.unit_id &&
      existing.bookPage === page.book_page &&
      existing.sentenceIndex === sentenceIdx &&
      (existing.sentenceLang || 'ar') === sentenceLang
  );
  state.kajianEditorKind = kind;
  state.kajianDraftSentenceIdx = sentenceIdx;
  state.kajianDraftSentenceLang = sentenceLang;
  state.kajianDraftSentenceText = sentence.rawText;
  state.kajianDraftNote = isSameSentence ? existing?.note || '' : '';
  notifyRender();
}

function openKajianWholePageModal(): void {
  if (!state.isSuperAdmin || !state.kajianSelectionKind) return;
  const u = curUnit();
  const page = u?.pages[state.currentPageIdx] || u?.pages[0];
  const kind = state.kajianSelectionKind;
  const existing = state.kajianMarkers[state.currentBookId]?.[kind];
  const isSamePage = Boolean(existing && u && page && existing.unitId === u.unit_id && existing.bookPage === page.book_page);
  state.kajianEditorKind = kind;
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceLang = 'ar';
  state.kajianDraftSentenceText = '';
  state.kajianDraftNote = isSamePage ? existing?.note || '' : '';
  notifyRender();
}

function closeKajianEditor(): void {
  state.kajianEditorKind = null;
  state.kajianDraftNote = '';
  state.kajianDraftSentenceIdx = null;
  state.kajianDraftSentenceText = '';
  notifyRender();
}

function openKajianMarkerPage(bookId: string, kind: KajianMarkerKind): void {
  const m = state.kajianMarkers[bookId]?.[kind];
  if (!m) return;
  const u = state.booksData[bookId]?.units[m.unitId];
  const pIdx = u ? u.pages.findIndex((p) => p.book_page === m.bookPage) : -1;
  state.pendingScrollSentence =
    m.sentenceIndex && m.sentenceIndex >= 1
      ? { lang: m.sentenceLang === 'id' ? 'id' : 'ar', index: m.sentenceIndex }
      : null;
  void ensureBookReadyAndOpen(bookId, 'reader', m.unitId, pIdx >= 0 ? pIdx : m.pageIdx);
}

function scrollToKajianSentence(lang: KajianSentenceLang, idx: number): void {
  const el = document.getElementById(`kajian-sentence-${lang}-${idx}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function viewKajianInBilingual(lang: KajianSentenceLang, idx: number): void {
  state.readerMode = 'bilingual';
  state.pendingScrollSentence = { lang, index: idx };
  saveState();
  notifyRender();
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
    kajian_markers: state.kajianMarkers,
    subtopic_audios: state.subtopicAudios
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

function resetAllProgress(): void {
  state.completedUnits = new Set();
  state.quizAnswers = {};
  state.confirmReset = false;
  scheduleCloudSync();
  notifyRender();
}

function jumpToActiveAudioSubtopic(): void {
  const track = audioPlayer.getSnapshot().track;
  if (!track) return;
  const { bookId, unitId, subtopicIndex } = track.entry;
  if (isMaterialLocked(bookId, unitId)) return;
  const unit = state.booksData[bookId]?.units[unitId];
  const sub = unit?.subtopics?.[subtopicIndex];
  const targetPage = sub?.book_page || track.bookPage || 1;
  const pageIdx = unit ? Math.max(0, unit.pages.findIndex((p) => p.book_page >= targetPage)) : 0;
  state.selectedSubtopicIdx = subtopicIndex;
  void ensureBookReadyAndOpen(bookId, 'reader', unitId, pageIdx);
}

function runEnterOrClickAction(action: string, el: HTMLElement): void {
  switch (action) {
    case 'set-reader-theme': {
      const t = el.dataset.theme as ReaderTheme;
      if (t === 'light' || t === 'cream' || t === 'dark') setReaderTheme(t);
      break;
    }
    case 'switch-screen': {
      const s = el.dataset.screen as ScreenName;
      if (s === 'library' || s === 'toc' || s === 'reader' || s === 'quiz' || s === 'progress') {
        switchScreen(s);
      }
      break;
    }
    case 'nav-primary':
      handleNavPrimary();
      break;
    case 'open-book':
      if (el.dataset.bookId) void openBook(el.dataset.bookId);
      break;
    case 'remove-offline-book':
      if (el.dataset.bookId) void removeOfflineBook(el.dataset.bookId);
      break;
    case 'toggle-module':
      if (el.dataset.moduleId) toggleModule(el.dataset.moduleId);
      break;
    case 'open-unit-reader':
      if (el.dataset.unitId) openUnitReader(el.dataset.unitId, Number(el.dataset.pageIdx || 0));
      break;
    case 'open-unit-quiz':
      if (el.dataset.unitId) openUnitQuiz(el.dataset.unitId);
      break;
    case 'jump-to-book-page': {
      const sIdx = el.dataset.subtopicIdx !== undefined ? Number(el.dataset.subtopicIdx) : undefined;
      jumpToBookPage(Number(el.dataset.bookPage || 1), sIdx);
      break;
    }
    case 'select-subtopic-idx': {
      const sIdx = Number(el.dataset.subtopicIdx);
      if (!Number.isNaN(sIdx) && sIdx >= 0) {
        state.selectedSubtopicIdx = sIdx;
        notifyRender();
      }
      break;
    }
    case 'change-page':
      changePage(Number(el.dataset.delta || 0));
      break;
    case 'set-reader-mode': {
      const m = el.dataset.mode as ReaderMode;
      if (m === 'ar' || m === 'bilingual' || m === 'id') setReaderMode(m);
      break;
    }
    case 'adjust-font-size':
      adjustFontSize(Number(el.dataset.delta || 0));
      break;
    case 'set-reader-font': {
      const f = el.dataset.font as ReaderFont;
      if (f === 'naskh' || f === 'plex' || f === 'tajawal') setReaderFont(f);
      break;
    }
    case 'toggle-harakat':
      toggleHarakat();
      break;
    case 'toggle-page-bookmark':
      togglePageBookmark();
      break;
    case 'open-bookmark':
      if (el.dataset.bookId && el.dataset.unitId) {
        openBookmark(el.dataset.bookId, el.dataset.unitId, Number(el.dataset.pageIdx || 0));
      }
      break;
    case 'remove-bookmark':
      if (el.dataset.key) removeBookmark(el.dataset.key);
      break;
    case 'toggle-unit-complete':
      if (el.dataset.unitId) toggleUnitComplete(el.dataset.unitId);
      break;
    case 'answer-quiz':
      if (el.dataset.unitId) {
        answerQuiz(el.dataset.unitId, Number(el.dataset.exIdx || 0), Number(el.dataset.optIdx || 0));
      }
      break;
    case 'toggle-question-translation':
      if (el.dataset.unitId) toggleQuestionTranslation(el.dataset.unitId, Number(el.dataset.exIdx || 0));
      break;
    case 'toggle-translate-all':
      toggleTranslateAll();
      break;
    case 'reset-unit-quiz':
      if (el.dataset.unitId) resetUnitQuiz(el.dataset.unitId);
      break;
    case 'toggle-flag-editor':
      if (el.dataset.bookId && el.dataset.unitId && el.dataset.exId) {
        toggleFlagEditor(el.dataset.bookId, el.dataset.unitId, el.dataset.exId);
      }
      break;
    case 'set-draft-flag-reason':
      if (el.dataset.reason) setDraftFlagReason(el.dataset.reason);
      break;
    case 'close-flag-editor':
      closeFlagEditor();
      break;
    case 'save-question-flag':
      if (el.dataset.bookId && el.dataset.unitId && el.dataset.exId) {
        saveQuestionFlag(el.dataset.bookId, el.dataset.unitId, el.dataset.exId, Number(el.dataset.exIdx || 0));
      }
      break;
    case 'remove-question-flag':
      if (el.dataset.key) removeQuestionFlag(el.dataset.key);
      break;
    case 'jump-to-flagged-question':
      if (el.dataset.bookId && el.dataset.unitId) jumpToFlaggedQuestion(el.dataset.bookId, el.dataset.unitId);
      break;
    case 'copy-flagged-report':
      copyFlaggedReport();
      break;
    case 'open-admin-modal':
      openAdminModal();
      break;
    case 'close-admin-modal':
      closeAdminModal();
      break;
    case 'submit-admin-login':
      void loginAdminWithCloud(true);
      break;
    case 'logout-super-admin':
      void demoteSuperAdminWithCloud();
      break;
    case 'open-kajian-editor': {
      const k = el.dataset.kind as KajianMarkerKind;
      if (k === 'planned' || k === 'completed') openKajianEditor(k);
      break;
    }
    case 'cancel-kajian-selection':
      cancelKajianSelection();
      break;
    case 'open-kajian-whole-page-modal':
      openKajianWholePageModal();
      break;
    case 'select-kajian-sentence': {
      const sIdx = Number(el.dataset.sentenceIdx || 0);
      const sLang = el.dataset.sentenceLang === 'id' ? 'id' : 'ar';
      if (sIdx >= 1) selectKajianSentence(sIdx, sLang);
      break;
    }
    case 'close-kajian-editor':
      closeKajianEditor();
      break;
    case 'save-kajian-marker':
      if (state.kajianEditorKind) {
        saveKajianMarkerOnCurrentPage(
          state.kajianEditorKind,
          state.kajianDraftNote,
          state.kajianDraftSentenceIdx
            ? {
                sentenceIndex: state.kajianDraftSentenceIdx,
                sentenceLang: state.kajianDraftSentenceLang,
                sentenceText: state.kajianDraftSentenceText
              }
            : undefined
        );
      }
      break;
    case 'remove-kajian-marker': {
      const k = el.dataset.kind as KajianMarkerKind;
      if (k === 'planned' || k === 'completed') clearKajianMarker(state.currentBookId, k);
      break;
    }
    case 'open-kajian-marker-page': {
      const k = el.dataset.kind as KajianMarkerKind;
      if (el.dataset.bookId && (k === 'planned' || k === 'completed')) {
        openKajianMarkerPage(el.dataset.bookId, k);
      }
      break;
    }
    case 'scroll-to-kajian-sentence': {
      const sIdx = Number(el.dataset.sentenceIdx || 0);
      const sLang = el.dataset.sentenceLang === 'id' ? 'id' : 'ar';
      if (sIdx >= 1) scrollToKajianSentence(sLang, sIdx);
      break;
    }
    case 'view-kajian-in-bilingual': {
      const sIdx = Number(el.dataset.sentenceIdx || 0);
      const sLang = el.dataset.sentenceLang === 'id' ? 'id' : 'ar';
      if (sIdx >= 1) viewKajianInBilingual(sLang, sIdx);
      break;
    }
    case 'share-kajian-wa':
      if (el.dataset.bookId) shareKajianWa(el.dataset.bookId);
      break;
    case 'copy-kajian-summary':
      if (el.dataset.bookId) copyKajianSummary(el.dataset.bookId);
      break;
    case 'toggle-book-lock':
      if (el.dataset.bookId) toggleBookLock(el.dataset.bookId);
      break;
    case 'toggle-material-lock':
      if (el.dataset.bookId && el.dataset.unitId) toggleMaterialLock(el.dataset.bookId, el.dataset.unitId);
      break;
    case 'toggle-quiz-lock':
      if (el.dataset.bookId && el.dataset.unitId) toggleQuizLock(el.dataset.bookId, el.dataset.unitId);
      break;
    case 'toggle-module-lock':
      if (el.dataset.bookId && el.dataset.moduleId) toggleModuleLock(el.dataset.bookId, el.dataset.moduleId);
      break;
    case 'copy-access-config':
      copyAccessConfig();
      break;
    case 'set-login-tab':
      state.loginTab = el.dataset.tab === 'admin' ? 'admin' : 'student';
      state.loginError = '';
      notifyRender();
      break;
    case 'set-student-auth-mode':
      state.studentAuthMode = el.dataset.mode === 'register' ? 'register' : 'login';
      state.loginError = '';
      notifyRender();
      break;
    case 'submit-student-login':
      void loginStudentWithCloud();
      break;
    case 'submit-student-register':
      void registerStudentWithCloud();
      break;
    case 'submit-admin-panel-login':
      void loginAdminWithCloud(false);
      break;
    case 'logout-account':
      logoutWithCloud();
      break;
    case 'set-leaderboard-filter':
      state.leaderboardBookFilter = el.dataset.bookId || 'all';
      notifyRender();
      break;
    case 'toggle-leaderboard-expand': {
      const pKey = el.dataset.participantKey || '';
      if (pKey) {
        state.expandedLeaderboardUser = state.expandedLeaderboardUser === pKey ? null : pKey;
        notifyRender();
      }
      break;
    }
    case 'refresh-leaderboard':
      void loadLeaderboard();
      break;
    case 'refresh-admin-users':
      void loadAdminUsers();
      break;
    case 'open-reset-password-modal':
      openResetPasswordModal(Number(el.dataset.userId || 0));
      break;
    case 'close-reset-password-modal':
      closeResetPasswordModal();
      break;
    case 'confirm-reset-student-password':
      void submitResetStudentPassword();
      break;
    case 'open-change-admin-pin-modal':
      openChangeAdminPinModal();
      break;
    case 'close-change-admin-pin-modal':
      closeChangeAdminPinModal();
      break;
    case 'submit-change-admin-pin':
      void submitChangeAdminPin();
      break;
    case 'toggle-auto-update':
      state.autoUpdateEnabled = !state.autoUpdateEnabled;
      saveState();
      notifyRender();
      break;
    case 'check-app-update':
      void checkAppUpdate(false);
      break;
    case 'run-app-update':
      void runAppUpdate();
      break;
    case 'sync-now':
      void syncProgressNow(true);
      break;
    case 'set-selected-category':
      state.selectedCategory = el.dataset.category || 'Semua';
      notifyRender();
      break;
    case 'clear-download-error':
      state.downloadError = '';
      notifyRender();
      break;
    case 'set-confirm-reset':
      state.confirmReset = el.dataset.confirm === 'true';
      notifyRender();
      break;
    case 'reset-all-progress':
      resetAllProgress();
      break;
    case 'play-subtopic-audio':
      if (el.dataset.bookId && el.dataset.unitId && el.dataset.subtopicIdx !== undefined) {
        void playOrToggleSubtopicAudio(el.dataset.bookId, el.dataset.unitId, Number(el.dataset.subtopicIdx));
      }
      break;
    case 'toggle-active-audio':
      void audioPlayer.togglePlayPause();
      break;
    case 'cycle-audio-speed':
      audioPlayer.cycleSpeed();
      break;
    case 'stop-active-audio':
      audioPlayer.stop();
      break;
    case 'jump-to-active-audio':
      jumpToActiveAudioSubtopic();
      break;
    case 'toggle-audio-transcript': {
      const aKey = el.dataset.audioKey || '';
      if (aKey) {
        state.expandedAudioTranscriptKey = state.expandedAudioTranscriptKey === aKey ? null : aKey;
        notifyRender();
      }
      break;
    }
    case 'clear-audio-cache':
      void clearAllAudioCache();
      break;
    case 'open-subtopic-audio-editor':
      if (el.dataset.bookId && el.dataset.unitId && el.dataset.subtopicIdx !== undefined) {
        openSubtopicAudioEditor(el.dataset.bookId, el.dataset.unitId, Number(el.dataset.subtopicIdx));
      }
      break;
    case 'close-subtopic-audio-editor':
      closeSubtopicAudioEditor();
      break;
    case 'save-subtopic-audio':
      saveSubtopicAudioFromEditor();
      break;
    case 'remove-subtopic-audio':
      removeSubtopicAudioFromEditor();
      break;
    case 'open-bulk-audio-modal':
      openBulkAudioModal();
      break;
    case 'close-bulk-audio-modal':
      closeBulkAudioModal();
      break;
    case 'submit-bulk-audio-import':
      submitBulkAudioImport();
      break;
  }
}

document.addEventListener('click', (ev) => {
  const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
  if (!target || (target as HTMLButtonElement).disabled) return;
  const action = target.dataset.action;
  if (action) runEnterOrClickAction(action, target);
});

document.addEventListener('input', (ev) => {
  const target = ev.target as HTMLInputElement | HTMLTextAreaElement | null;
  const inputAction = target?.dataset?.inputAction;
  if (!target || !inputAction) return;
  switch (inputAction) {
    case 'lib-search':
      state.libSearch = target.value;
      renderMainAndIcons();
      break;
    case 'toc-search':
      state.tocSearch = target.value;
      renderMainAndIcons();
      break;
    case 'admin-user-search':
      state.adminUserSearch = target.value;
      renderMainAndIcons();
      break;
    case 'auth-field': {
      const f = target.dataset.field as
        | 'loginUsername'
        | 'loginPassword'
        | 'regName'
        | 'regUsername'
        | 'regClass'
        | 'regPassword'
        | 'adminPinInput'
        | undefined;
      if (f && f in state) {
        state[f] = target.value;
      }
      break;
    }
    case 'draft-flag-note':
      state.draftFlagNote = target.value;
      break;
    case 'kajian-draft-note':
      state.kajianDraftNote = target.value;
      break;
    case 'admin-pin-input':
      state.adminPinInput = target.value;
      break;
    case 'reset-new-password':
      state.resetNewPassword = target.value;
      break;
    case 'change-pin-current':
      state.changePinCurrent = target.value;
      break;
    case 'change-pin-new':
      state.changePinNew = target.value;
      break;
    case 'change-pin-confirm':
      state.changePinConfirm = target.value;
      break;
    case 'seek-audio':
      audioPlayer.seekToPercent(Number(target.value || 0));
      break;
    case 'audio-draft-link':
      state.audioDraftLink = target.value;
      break;
    case 'audio-draft-transcript':
      state.audioDraftTranscript = target.value;
      break;
    case 'bulk-audio-input':
      state.bulkAudioInput = target.value;
      break;
  }
});

document.addEventListener('change', (ev) => {
  const target = ev.target as HTMLSelectElement | null;
  if (target?.dataset?.changeAction === 'open-unit-quiz') {
    openUnitQuiz(target.value);
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (state.audioEditorTarget) {
      closeSubtopicAudioEditor();
      return;
    }
    if (state.showBulkAudioModal) {
      closeBulkAudioModal();
      return;
    }
    if (state.kajianEditorKind) {
      closeKajianEditor();
      return;
    }
    if (state.kajianSelectionKind) {
      cancelKajianSelection();
      return;
    }
    if (state.resetTargetUser) {
      closeResetPasswordModal();
      return;
    }
    if (state.showChangeAdminPinModal) {
      closeChangeAdminPinModal();
      return;
    }
    if (state.showAdminModal) {
      closeAdminModal();
      return;
    }
    if (state.openFlagKey) {
      closeFlagEditor();
      return;
    }
  }
  if (ev.key !== 'Enter') return;
  const target = ev.target as HTMLElement | null;
  const enterAction = target?.dataset?.enterAction;
  if (target && enterAction) {
    ev.preventDefault();
    runEnterOrClickAction(enterAction, target);
  } else if (target?.dataset?.action === 'select-kajian-sentence') {
    ev.preventDefault();
    runEnterOrClickAction('select-kajian-sentence', target);
  }
});

window.addEventListener('online', () => {
  if (state.currentUser && state.authToken) {
    void syncProgressNow(false);
  }
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

subscribe(renderApp);
void initializeApp();
