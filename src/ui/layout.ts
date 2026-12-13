import {
  ArrowLeft,
  BarChart3,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardCheck,
  CloudDownload,
  Copy,
  createIcons,
  Download,
  FileText,
  Flag,
  GraduationCap,
  Headphones,
  HelpCircle,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  LogIn,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X
} from 'lucide';
import { formatAudioTime } from '../services/audioCache';
import { audioPlayer } from '../services/audioPlayer';
import {
  curBookMeta,
  curUnit,
  getUnitQuizStats,
  isQuizLocked,
  resolveActiveSubtopicInfo,
  state,
  subtopicAudioKey
} from '../state/store';
import { escapeHtml, safeInt, truncateSnippet } from '../utils/formatters';
import { renderLibrary } from './libraryView';
import { renderLoginScreen } from './loginView';
import { renderProgress } from './progressView';
import { renderQuiz } from './quizView';
import { renderReader } from './readerView';
import { adminBadgeHtml, themeSwitcherHtml } from './shared';
import { renderToc } from './tocView';

const APP_ICONS = {
  ArrowLeft,
  BarChart3,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardCheck,
  CloudDownload,
  Copy,
  Download,
  FileText,
  Flag,
  GraduationCap,
  Headphones,
  HelpCircle,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  LogIn,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X
};

function hydrateIcons(): void {
  createIcons({ icons: APP_ICONS });
}

export function renderHeader(): void {
  const header = document.getElementById('appHeader');
  if (!header) return;

  if (state.screen === 'library') {
    header.innerHTML = `
      <div class="max-w-5xl mx-auto w-full">
        ${adminBadgeHtml()}
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <p class="text-[11px] uppercase tracking-wider font-bold text-goldMuted">Perpustakaan Digital</p>
            <div class="flex items-center gap-1.5">
              ${
                state.currentUser?.canAdmin && !state.isSuperAdmin
                  ? `<button data-action="open-admin-modal" title="Masuk Super Admin" class="min-w-[34px] min-h-[34px] p-1.5 rounded-full bg-paper border border-hairline text-inkMuted hover:text-goldMuted flex items-center justify-center"><i data-lucide="shield" class="w-4 h-4"></i></button>`
                  : ''
              }
              ${themeSwitcherHtml()}
            </div>
          </div>
          <div class="flex items-center gap-2.5">
            <img src="./icons/icon.svg" alt="Logo" class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shrink-0 shadow-sm" />
            <div class="flex items-center gap-1.5 flex-wrap min-w-0">
              <h1 class="text-base sm:text-lg font-bold text-ink leading-tight">Mudzakaroh Maktabah Imam Syatiby</h1>
              <span class="px-1.5 py-0.5 rounded-md bg-ivory border border-hairline text-[10px] font-semibold text-inkMuted">v${escapeHtml(state.appVersion)}</span>
            </div>
          </div>
          <p class="text-xs text-inkMuted">${
            state.currentUser
              ? `Ahlan, <strong>${escapeHtml(state.currentUser.name)}</strong> • ${escapeHtml(state.currentUser.classCode)}`
              : 'Katalog Kitab Offline • Dwibahasa Arab–Indonesia'
          }</p>
        </div>
      </div>
    `;
  } else if (state.screen === 'toc') {
    const bm = curBookMeta();
    header.innerHTML = `
      <div class="max-w-5xl mx-auto w-full">
        ${adminBadgeHtml()}
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <button data-action="switch-screen" data-screen="library" class="min-h-[36px] px-2 -ml-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-emeraldDeep hover:bg-emeraldSoft/60 transition-colors">
              <i data-lucide="arrow-left" class="w-4 h-4"></i>
              <span>Perpustakaan</span>
            </button>
            ${themeSwitcherHtml()}
          </div>
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-goldMuted">${escapeHtml(bm?.category || '')}</span>
            <h1 class="font-arabic text-[17px] sm:text-xl font-bold text-ink leading-snug text-right" dir="rtl">${escapeHtml(bm?.title_ar || '')}</h1>
            <p class="text-xs text-inkMuted truncate">${escapeHtml(bm?.author_id || '')}</p>
          </div>
        </div>
      </div>
    `;
  } else if (state.screen === 'reader' || state.screen === 'quiz') {
    const u = curUnit();
    if (!u) return;
    const done = state.completedUnits.has(`${state.currentBookId}::${u.unit_id}`);
    const qStats = getUnitQuizStats(state.currentBookId, u.unit_id);
    const isReader = state.screen === 'reader';
    const quizLocked = isQuizLocked(state.currentBookId, u.unit_id);
    const unitIdEsc = escapeHtml(u.unit_id);
    const containerCls =
      isReader && state.readerMode === 'bilingual' ? 'max-w-6xl mx-auto w-full' : 'max-w-3xl mx-auto w-full';

    header.innerHTML = `
      <div class="${containerCls} space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <button data-action="switch-screen" data-screen="toc" class="min-w-[38px] min-h-[38px] p-2 -ml-2 rounded-full hover:bg-hairline/50 text-ink flex items-center justify-center" title="Kembali ke Daftar Isi">
            <i data-lucide="arrow-left" class="w-5 h-5"></i>
          </button>
          <div class="flex-1 min-w-0">
            <p class="text-[10px] font-semibold uppercase tracking-wide text-goldMuted">Unit ${safeInt(u.unit_number)} • hlm. ${safeInt(u.book_page_start)}–${safeInt(u.book_page_end)}</p>
            <h2 class="text-xs sm:text-sm font-semibold text-ink truncate">${escapeHtml(u.title_id)}</h2>
          </div>
          <button data-action="toggle-unit-complete" data-unit-id="${unitIdEsc}" class="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
            done ? 'bg-emeraldDeep text-white border-emeraldDeep' : 'bg-paper text-inkMuted border-hairline hover:text-ink'
          }">
            <i data-lucide="${done ? 'check-circle-2' : 'circle'}" class="w-4 h-4"></i>
            <span>${done ? 'Selesai' : 'Tandai'}</span>
          </button>
        </div>
        <div class="grid grid-cols-2 gap-1 bg-paper border border-hairline rounded-xl p-1">
          <button data-action="switch-screen" data-screen="reader" class="min-h-[40px] py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            isReader ? 'bg-emeraldDeep text-white' : 'text-inkMuted hover:text-ink'
          }">
            <i data-lucide="book-open" class="w-4 h-4"></i>
            <span>Materi (${safeInt(u.pages.length)} hlm)</span>
          </button>
          <button data-action="open-unit-quiz" data-unit-id="${unitIdEsc}" ${quizLocked ? 'disabled' : ''} class="min-h-[40px] py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            quizLocked
              ? 'opacity-45 cursor-not-allowed text-inkLight'
              : !isReader
                ? 'bg-emeraldDeep text-white'
                : 'text-inkMuted hover:text-ink'
          }">
            <i data-lucide="${quizLocked ? 'lock' : 'clipboard-check'}" class="w-4 h-4"></i>
            <span>${
              quizLocked
                ? 'Latihan Terkunci'
                : `Latihan (${qStats.answered > 0 ? `${safeInt(qStats.correct)}/${safeInt(qStats.total)}` : `${safeInt(u.exercises.length)} Soal`})`
            }</span>
          </button>
        </div>
      </div>
    `;
  } else {
    header.innerHTML = `
      <div class="max-w-5xl mx-auto w-full flex items-center justify-between gap-2 flex-wrap">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-wide text-goldMuted">Statistik Belajar</p>
          <h2 class="text-base sm:text-lg font-bold text-ink">Progres Seluruh Kitab</h2>
        </div>
        ${themeSwitcherHtml()}
      </div>
    `;
  }
}

export function renderMain(): void {
  const main = document.getElementById('appMain');
  if (!main) return;

  if (state.loadError && !state.catalog) {
    main.innerHTML = `<div class="p-6 text-center text-xs text-[#B91C1C]">Gagal memuat perpustakaan: ${escapeHtml(state.loadError)}</div>`;
    return;
  }
  if (!state.catalog) return;

  // Preserve active search input focus & cursor position across live filtering re-renders
  const active = document.activeElement as HTMLInputElement | null;
  const searchId = active?.getAttribute?.('data-search-id') || null;
  const selStart = active?.selectionStart ?? null;
  const selEnd = active?.selectionEnd ?? null;

  if (state.screen === 'library') main.innerHTML = renderLibrary();
  else if (state.screen === 'toc') main.innerHTML = renderToc();
  else if (state.screen === 'reader') main.innerHTML = renderReader();
  else if (state.screen === 'quiz') main.innerHTML = renderQuiz();
  else main.innerHTML = renderProgress();

  if (searchId) {
    const nextInput = main.querySelector<HTMLInputElement>(`input[data-search-id="${CSS.escape(searchId)}"]`);
    if (nextInput) {
      nextInput.focus();
      if (selStart !== null && selEnd !== null) {
        nextInput.setSelectionRange(selStart, selEnd);
      }
    }
  }
}

export function updateBottomNav(): void {
  const lbl = document.getElementById('navPrimaryLabel');
  if (lbl) lbl.textContent = state.screen === 'library' ? 'Perpustakaan' : 'Daftar Isi';
  const active = state.screen === 'progress' ? 'progress' : 'primary';
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const tab = btn.getAttribute('data-tab');
    const pill = btn.querySelector('.nav-pill');
    if (tab === active) {
      btn.classList.add('text-emeraldDeep');
      btn.classList.remove('text-inkLight');
      pill?.classList.add('bg-emeraldSoft', 'text-emeraldDeep');
    } else {
      btn.classList.remove('text-emeraldDeep');
      btn.classList.add('text-inkLight');
      pill?.classList.remove('bg-emeraldSoft', 'text-emeraldDeep');
    }
  });
}

export function renderMiniAudioPlayer(): void {
  const host = document.getElementById('audioMiniPlayerHost');
  if (!host) return;
  const snap = audioPlayer.getSnapshot();
  if (!state.currentUser || !snap.track || snap.status === 'idle') {
    host.innerHTML = '';
    return;
  }

  // Sembunyikan mini-player saat pengguna sedang melihat kartu audio penuh dari sub-bab yang sama persis
  if (state.screen === 'reader') {
    const u = curUnit();
    const page = u?.pages[state.currentPageIdx] || u?.pages[0];
    if (u && page) {
      const { activeIdx } = resolveActiveSubtopicInfo(u, safeInt(page.book_page, 1), state.selectedSubtopicIdx);
      if (activeIdx >= 0 && subtopicAudioKey(state.currentBookId, u.unit_id, activeIdx) === snap.track.audioKey) {
        host.innerHTML = '';
        return;
      }
    }
  }

  const pct = snap.duration > 0 ? Math.max(0, Math.min(100, (snap.currentTime / snap.duration) * 100)) : 0;
  const isPlaying = snap.status === 'playing';
  const isLoading = snap.status === 'loading';
  const timeText =
    snap.duration > 0
      ? `${formatAudioTime(snap.currentTime)} / ${formatAudioTime(snap.duration)}`
      : formatAudioTime(snap.currentTime);

  host.innerHTML = `
    <div class="bg-paper border-t border-hairline shadow-sm">
      <div class="w-full h-0.5 bg-ivory overflow-hidden">
        <div id="miniAudioProgressFill" class="h-full bg-emeraldDeep transition-all" style="width: ${pct.toFixed(1)}%"></div>
      </div>
      <div class="max-w-5xl mx-auto w-full px-3 sm:px-4 py-2 flex items-center gap-3">
        <button
          data-action="toggle-active-audio"
          class="w-10 h-10 rounded-full bg-emeraldDeep text-white flex items-center justify-center shrink-0 hover:bg-emeraldHover transition-colors"
          title="${isPlaying ? 'Jeda Audio' : 'Lanjutkan Audio'}"
        >
          <i data-lucide="${isLoading ? 'loader-2' : isPlaying ? 'pause' : 'play'}" class="w-4 h-4 ${isLoading ? 'animate-spin' : ''}"></i>
        </button>
        <button
          data-action="jump-to-active-audio"
          class="flex-1 min-w-0 py-1 text-left"
        >
          <p class="text-xs font-bold text-ink truncate">${escapeHtml(snap.track.subtopicTitleId)}</p>
          <p class="text-[11px] text-inkMuted truncate">Unit ${safeInt(snap.track.unitNumber)} • hlm. ${safeInt(snap.track.bookPage)} • <span id="miniAudioTimeLabel">${escapeHtml(timeText)}</span></p>
        </button>
        <button
          data-action="cycle-audio-speed"
          class="shrink-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-ivory border border-hairline text-xs font-bold text-ink hover:border-emeraldDeep"
          title="Ubah kecepatan"
        >${escapeHtml(`${snap.playbackRate}x`)}</button>
        <button
          data-action="stop-active-audio"
          class="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory transition-colors"
          title="Tutup pemutar"
        >
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>
    </div>
  `;
}

export function renderAdminModal(): void {
  const host = document.getElementById('adminModalHost');
  if (!host) return;

  if (state.audioEditorTarget && state.isSuperAdmin) {
    const t = state.audioEditorTarget;
    const key = subtopicAudioKey(t.bookId, t.unitId, t.subtopicIndex);
    const hasExisting = Boolean(state.subtopicAudios[key]);
    host.innerHTML = `
      <div role="dialog" aria-modal="true" class="fixed inset-0 bg-black/55 z-30 flex items-center justify-center p-4">
        <div class="w-full max-w-[420px] bg-paper border border-hairline rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl max-h-[90dvh] overflow-y-auto">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="headphones" class="w-4 h-4 text-emeraldDeep"></i>
              <h3 class="text-sm sm:text-base font-bold text-ink">${hasExisting ? 'Edit Audio Sub-bab' : 'Pasang Audio Sub-bab'}</h3>
            </div>
            <button data-action="close-subtopic-audio-editor" class="w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <div class="p-3 rounded-xl bg-ivory border border-hairline space-y-0.5">
            <p class="text-[10px] font-bold text-goldMuted">Sub-bab #${safeInt(t.subtopicIndex) + 1} • hlm. ${safeInt(t.bookPage)}</p>
            <p class="font-arabic text-sm font-bold text-ink text-right" dir="rtl">${escapeHtml(t.titleAr)}</p>
            <p class="text-xs text-inkMuted">${escapeHtml(t.titleId)}</p>
            <p class="text-[10px] text-inkLight font-mono pt-0.5">${escapeHtml(key)}</p>
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Link Google Drive / File ID *</label>
            <input
              type="text"
              value="${escapeHtml(state.audioDraftLink)}"
              data-input-action="audio-draft-link"
              data-enter-action="save-subtopic-audio"
              placeholder="https://drive.google.com/file/d/.../view"
              class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep"
            />
            <p class="text-[11px] text-inkLight mt-1 leading-snug">Pastikan folder/file audio di Google Drive diset: <strong>Siapa saja yang memiliki link — Pelihat</strong>.</p>
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Teks Ringkasan Arab (Opsional)</label>
            <textarea
              rows="4"
              dir="rtl"
              data-input-action="audio-draft-transcript"
              placeholder="اكتب ملخص الدرس بالعربية هنا (اختياري)..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-hairline text-sm font-arabic text-right focus:outline-none focus:border-emeraldDeep"
            >${escapeHtml(state.audioDraftTranscript)}</textarea>
          </div>
          ${
            state.audioDraftError
              ? `<p class="text-xs text-[#B91C1C] font-medium">${escapeHtml(state.audioDraftError)}</p>`
              : ''
          }
          <div class="flex gap-2.5 pt-1">
            ${
              hasExisting
                ? `<button data-action="remove-subtopic-audio" class="min-h-[44px] px-4 py-2 rounded-xl border border-[#B91C1C]/35 text-xs font-semibold text-[#B91C1C]">Hapus</button>`
                : `<button data-action="close-subtopic-audio-editor" class="flex-1 min-h-[44px] py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-ink">Batal</button>`
            }
            <button data-action="save-subtopic-audio" class="flex-1 min-h-[44px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Simpan Audio</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (state.showBulkAudioModal && state.isSuperAdmin) {
    host.innerHTML = `
      <div role="dialog" aria-modal="true" class="fixed inset-0 bg-black/55 z-30 flex items-center justify-center p-4">
        <div class="w-full max-w-[440px] bg-paper border border-hairline rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl max-h-[90dvh] overflow-y-auto">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="upload" class="w-4 h-4 text-emeraldDeep"></i>
              <h3 class="text-sm sm:text-base font-bold text-ink">Impor Massal Audio Drive</h3>
            </div>
            <button data-action="close-bulk-audio-modal" class="w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <p class="text-xs text-inkMuted leading-relaxed">
            Tempelkan JSON hasil skrip Google Apps Script (<code class="text-[11px]">audio_import_manifest.json</code>) dari folder Google Drive Anda. Entri baru akan digabungkan dengan daftar audio yang sudah ada.
          </p>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Tempel JSON Pemetaan Audio</label>
            <textarea
              rows="7"
              data-input-action="bulk-audio-input"
              placeholder='{"subtopic_audios":{"ushul_fiqh_sulami::unit_01::0":{"driveFileId":"..."}}}'
              class="w-full px-3.5 py-2.5 rounded-xl border border-hairline text-xs font-mono focus:outline-none focus:border-emeraldDeep"
            >${escapeHtml(state.bulkAudioInput)}</textarea>
            ${
              state.bulkAudioError
                ? `<p class="text-xs text-[#B91C1C] mt-1 font-medium">${escapeHtml(state.bulkAudioError)}</p>`
                : ''
            }
          </div>
          <div class="flex gap-2.5 pt-1">
            <button data-action="close-bulk-audio-modal" class="flex-1 min-h-[44px] py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-ink">Batal</button>
            <button data-action="submit-bulk-audio-import" class="flex-1 min-h-[44px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Impor &amp; Simpan</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (state.kajianEditorKind && state.isSuperAdmin) {
    const kind = state.kajianEditorKind;
    const isPlanned = kind === 'planned';
    const u = curUnit();
    const page = u?.pages[state.currentPageIdx] || u?.pages[0];
    const existing = state.kajianMarkers[state.currentBookId]?.[kind];
    const samePage = Boolean(existing && u && page && existing.unitId === u.unit_id && existing.bookPage === page.book_page);
    const hasSentence = Boolean(state.kajianDraftSentenceIdx && state.kajianDraftSentenceIdx >= 1);
    const langLabel = state.kajianDraftSentenceLang === 'id' ? 'Terjemahan Indonesia' : 'Teks Arab';
    host.innerHTML = `
      <div role="dialog" aria-modal="true" class="fixed inset-0 bg-black/55 z-30 flex items-center justify-center p-4">
        <div class="w-full max-w-[400px] bg-paper border border-hairline rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="${isPlanned ? 'calendar' : 'flag'}" class="w-4 h-4 ${isPlanned ? 'text-emeraldDeep' : 'text-goldMuted'}"></i>
              <h3 class="text-sm sm:text-base font-bold text-ink">${isPlanned ? 'Tandai Akan Dibahas (Kajian)' : 'Tandai Batas Selesai Kajian'}</h3>
            </div>
            <button data-action="close-kajian-editor" class="w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <p class="text-xs text-inkMuted leading-relaxed">
            Halaman Kitab <strong>${page ? safeInt(page.book_page) : '-'}</strong> • Unit ${u ? safeInt(u.unit_number) : '-'}: ${escapeHtml(u?.title_id || '')}
          </p>
          ${
            hasSentence
              ? `
            <div class="p-3 rounded-xl bg-ivory border border-hairline space-y-1">
              <p class="text-[11px] font-bold text-emeraldDeep">
                Kalimat ke-${safeInt(state.kajianDraftSentenceIdx)} (${langLabel})
              </p>
              ${
                state.kajianDraftSentenceText
                  ? `<p class="text-xs text-ink leading-snug ${state.kajianDraftSentenceLang === 'ar' ? 'font-arabic text-right' : ''}" ${
                      state.kajianDraftSentenceLang === 'ar' ? 'dir="rtl"' : 'dir="ltr"'
                    }>“${escapeHtml(truncateSnippet(state.kajianDraftSentenceText, 180))}”</p>`
                  : ''
              }
            </div>
          `
              : `<p class="text-xs font-medium text-inkLight bg-ivory border border-hairline rounded-xl px-3 py-2">Posisi: Seluruh Halaman ${page ? safeInt(page.book_page) : '-'}</p>`
          }
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Catatan Kajian (Opsional)</label>
            <input type="text" value="${escapeHtml(state.kajianDraftNote)}" data-input-action="kajian-draft-note" data-enter-action="save-kajian-marker" placeholder="${
              isPlanned ? 'Contoh: Kajian Ahad pagi, bab qiyas...' : 'Contoh: Selesai sampai pembahasan ke-3...'
            }" class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep" />
          </div>
          <div class="flex gap-2.5 pt-1">
            ${
              samePage
                ? `<button data-action="remove-kajian-marker" data-kind="${escapeHtml(kind)}" class="min-h-[44px] px-4 py-2 rounded-xl border border-[#B91C1C]/35 text-xs font-semibold text-[#B91C1C]">Hapus</button>`
                : `<button data-action="close-kajian-editor" class="flex-1 min-h-[44px] py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-ink">Batal</button>`
            }
            <button data-action="save-kajian-marker" class="flex-1 min-h-[44px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Simpan Penanda</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (state.resetTargetUser && state.isSuperAdmin) {
    const u = state.resetTargetUser;
    host.innerHTML = `
      <div role="dialog" aria-modal="true" class="fixed inset-0 bg-black/55 z-30 flex items-center justify-center p-4">
        <div class="w-full max-w-[400px] bg-paper border border-hairline rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="key-round" class="w-4 h-4 text-emeraldDeep"></i>
              <h3 class="text-sm sm:text-base font-bold text-ink">Reset Kata Sandi Pelajar</h3>
            </div>
            <button data-action="close-reset-password-modal" class="w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <div class="p-3 rounded-xl bg-ivory border border-hairline text-xs">
            <p class="font-bold text-ink">${escapeHtml(u.name)}</p>
            <p class="text-[11px] text-inkMuted">@${escapeHtml(u.username)} • ${escapeHtml(u.classCode)}</p>
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Kata Sandi Baru (Min. 8 karakter)</label>
            <input type="password" autocomplete="new-password" value="${escapeHtml(state.resetNewPassword)}" data-input-action="reset-new-password" data-enter-action="confirm-reset-student-password" placeholder="Masukkan kata sandi baru..." class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep" />
            ${state.resetPasswordMessage ? `<p class="text-xs text-[#B91C1C] mt-1 font-medium">${escapeHtml(state.resetPasswordMessage)}</p>` : ''}
          </div>
          <div class="flex gap-2.5 pt-1">
            <button data-action="close-reset-password-modal" class="flex-1 min-h-[44px] py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-ink">Batal</button>
            <button data-action="confirm-reset-student-password" ${state.resetPasswordLoading ? 'disabled' : ''} class="flex-1 min-h-[44px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">${state.resetPasswordLoading ? 'Menyimpan...' : 'Simpan Sandi'}</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (state.showChangeAdminPinModal && state.isSuperAdmin) {
    host.innerHTML = `
      <div role="dialog" aria-modal="true" class="fixed inset-0 bg-black/55 z-30 flex items-center justify-center p-4">
        <div class="w-full max-w-[400px] bg-paper border border-hairline rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="key-round" class="w-4 h-4 text-goldMuted"></i>
              <h3 class="text-sm sm:text-base font-bold text-ink">Ganti Sandi Super Admin</h3>
            </div>
            <button data-action="close-change-admin-pin-modal" class="w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <p class="text-xs text-inkMuted leading-relaxed">Perbarui PIN / kata sandi Super Admin (minimal 8 karakter). Sesi Super Admin lain yang aktif di perangkat lain akan otomatis dicabut.</p>
          <div class="space-y-3">
            <div>
              <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Sandi Super Admin Saat Ini</label>
              <input type="password" autocomplete="current-password" value="${escapeHtml(state.changePinCurrent)}" data-input-action="change-pin-current" placeholder="Masukkan sandi lama..." class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Sandi Baru (Min. 8 karakter)</label>
              <input type="password" autocomplete="new-password" value="${escapeHtml(state.changePinNew)}" data-input-action="change-pin-new" placeholder="Masukkan sandi baru..." class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">Ulangi Sandi Baru</label>
              <input type="password" autocomplete="new-password" value="${escapeHtml(state.changePinConfirm)}" data-input-action="change-pin-confirm" data-enter-action="submit-change-admin-pin" placeholder="Konfirmasi sandi baru..." class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep" />
            </div>
            ${state.changePinError ? `<p class="text-xs text-[#B91C1C] font-medium">${escapeHtml(state.changePinError)}</p>` : ''}
          </div>
          <div class="flex gap-2.5 pt-1">
            <button data-action="close-change-admin-pin-modal" class="flex-1 min-h-[44px] py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-ink">Batal</button>
            <button data-action="submit-change-admin-pin" ${state.changePinLoading ? 'disabled' : ''} class="flex-1 min-h-[44px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">${state.changePinLoading ? 'Menyimpan...' : 'Simpan Sandi'}</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (!state.showAdminModal) {
    host.innerHTML = '';
    return;
  }

  host.innerHTML = `
    <div role="dialog" aria-modal="true" class="fixed inset-0 bg-black/55 z-30 flex items-center justify-center p-4">
      <div class="w-full max-w-[380px] bg-paper border border-hairline rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <i data-lucide="shield" class="w-4 h-4 text-goldMuted"></i>
            <h3 class="text-sm sm:text-base font-bold text-ink">Masuk Super Admin</h3>
          </div>
          <button data-action="close-admin-modal" class="w-9 h-9 rounded-full flex items-center justify-center text-inkLight hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <p class="text-xs text-inkMuted leading-relaxed">Akun Super Admin dapat mengunci/membuka akses kitab, memasang audio ringkasan Drive, menandai halaman kajian, serta mereset sandi pelajar.</p>
        <div>
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-inkLight mb-1">PIN / Kata Sandi Super Admin</label>
          <input type="password" autocomplete="current-password" value="${escapeHtml(state.adminPinInput)}" data-input-action="admin-pin-input" data-enter-action="submit-admin-login" placeholder="Masukkan sandi Super Admin..." class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-hairline text-sm tracking-widest focus:outline-none focus:border-emeraldDeep" />
          ${state.adminPinError ? `<p class="text-xs text-[#B91C1C] mt-1 font-medium">${escapeHtml(state.adminPinError)}</p>` : ''}
        </div>
        <div class="flex gap-2.5 pt-1">
          <button data-action="close-admin-modal" class="flex-1 min-h-[44px] py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-ink">Batal</button>
          <button data-action="submit-admin-login" class="flex-1 min-h-[44px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Masuk Admin</button>
        </div>
      </div>
    </div>
  `;
}

export function renderApp(): void {
  const frame = document.getElementById('phoneFrame');
  const header = document.getElementById('appHeader');
  const nav = document.getElementById('bottomNav');
  const main = document.getElementById('appMain');
  if (frame) frame.setAttribute('data-theme', state.readerTheme);

  if (state.loadError && !state.catalog) {
    if (header) header.classList.add('hidden');
    if (nav) nav.classList.add('hidden');
    renderMiniAudioPlayer();
    if (main) {
      main.innerHTML = `<div class="p-6 text-center text-xs text-[#B91C1C]">Gagal memuat perpustakaan: ${escapeHtml(state.loadError)}</div>`;
    }
    return;
  }

  if (!state.catalog) return;

  if (!state.currentUser) {
    if (header) header.classList.add('hidden');
    if (nav) nav.classList.add('hidden');
    renderMiniAudioPlayer();
    if (main) main.innerHTML = renderLoginScreen();
    renderAdminModal();
    hydrateIcons();
    return;
  }

  if (header) header.classList.remove('hidden');
  if (nav) nav.classList.remove('hidden');
  renderHeader();
  renderMain();
  renderMiniAudioPlayer();
  updateBottomNav();
  renderAdminModal();
  hydrateIcons();
}

export function renderMainAndIcons(): void {
  renderMain();
  hydrateIcons();
}
