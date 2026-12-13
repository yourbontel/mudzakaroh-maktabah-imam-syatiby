import {
  curBookData,
  getBookStats,
  getUnitAudioStats,
  getUnitQuizStats,
  isMaterialLocked,
  isQuizLocked,
  state,
  uKey
} from '../state/store';
import { escapeHtml, safeInt, truncateSnippet } from '../utils/formatters';

export function renderToc(): string {
  const bd = curBookData();
  if (!bd) {
    return `<div class="p-6 text-center text-xs text-inkMuted">Data kitab belum diunduh. Silakan kembali ke Perpustakaan.</div>`;
  }
  const bs = getBookStats(state.currentBookId);
  const pct = Math.max(0, Math.min(100, Math.round((bs.completed / Math.max(1, bs.totalUnits)) * 100)));
  const q = state.tocSearch.trim().toLowerCase();
  const bookKajian = state.kajianMarkers[state.currentBookId];
  const isCopied = state.copiedKajianBookId === state.currentBookId;
  const curBookEsc = escapeHtml(state.currentBookId);

  let modulesHtml = '';
  bd.toc.modules.forEach((mod) => {
    const filtered = mod.units.filter((u) => {
      if (!q) return true;
      const inT = (u.title_ar + ' ' + u.title_id + ' ' + mod.title_ar + ' ' + mod.title_id)
        .toLowerCase()
        .includes(q);
      const inS = (u.subtopics || []).some((s) => (s.title_ar + ' ' + s.title_id).toLowerCase().includes(q));
      return inT || inS;
    });
    if (!filtered.length) return;
    const isOpen = q ? true : state.expandedModules.has(mod.module_id);
    const modDone = mod.units.filter((u) => state.completedUnits.has(uKey(state.currentBookId, u.unit_id))).length;
    const modIdEsc = escapeHtml(mod.module_id);

    const unitsHtml = isOpen
      ? `
      <div class="border-t border-hairline divide-y divide-hairline md:divide-y-0 md:grid md:grid-cols-2 md:gap-3 md:p-3.5 md:bg-ivory/40">
        ${filtered
          .map((u) => {
            const done = state.completedUnits.has(uKey(state.currentBookId, u.unit_id));
            const qStats = getUnitQuizStats(state.currentBookId, u.unit_id);
            const audioStats = getUnitAudioStats(state.currentBookId, u.unit_id, u.subtopics?.length);
            const matLocked = isMaterialLocked(state.currentBookId, u.unit_id);
            const quizLocked = isQuizLocked(state.currentBookId, u.unit_id);
            const k = uKey(state.currentBookId, u.unit_id);
            const hasPlanned = bookKajian?.planned?.unitId === u.unit_id;
            const hasCompleted = bookKajian?.completed?.unitId === u.unit_id;
            const unitIdEsc = escapeHtml(u.unit_id);
            return `
            <div class="p-3.5 sm:p-4 bg-paper md:rounded-xl md:border md:border-hairline flex flex-col justify-between gap-3">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      done ? 'bg-emeraldDeep text-white' : 'bg-ivory border border-hairline text-inkMuted'
                    }">${done ? '✓' : safeInt(u.unit_number)}</span>
                    <span class="text-[11px] font-medium text-inkLight">hlm. ${safeInt(u.book_page_start)}–${safeInt(u.book_page_end)} • ${safeInt(u.page_count)} hlm</span>
                  </div>
                  <div class="flex items-center gap-1 flex-wrap justify-end">
                    ${
                      audioStats.available > 0 && !matLocked
                        ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emeraldSoft text-emeraldDeep inline-flex items-center gap-1" title="Ringkasan audio sub-bab tersedia"><i data-lucide="headphones" class="w-3 h-3"></i><span>${safeInt(audioStats.available)}/${safeInt(audioStats.total || audioStats.available)}</span></span>`
                        : ''
                    }
                    ${
                      hasPlanned
                        ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emeraldSoft text-emeraldDeep">Kajian hlm. ${safeInt(bookKajian?.planned?.bookPage)}${
                            bookKajian?.planned?.sentenceIndex ? ` • kal. ${safeInt(bookKajian.planned.sentenceIndex)}` : ''
                          }</span>`
                        : ''
                    }
                    ${
                      hasCompleted
                        ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-goldSoft text-goldMuted">Selesai hlm. ${safeInt(bookKajian?.completed?.bookPage)}${
                            bookKajian?.completed?.sentenceIndex ? ` • kal. ${safeInt(bookKajian.completed.sentenceIndex)}` : ''
                          }</span>`
                        : ''
                    }
                    ${
                      qStats.answered > 0
                        ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-goldSoft text-goldMuted">Kuis ${safeInt(qStats.correct)}/${safeInt(qStats.total)}</span>`
                        : ''
                    }
                  </div>
                </div>
                <p class="font-arabic text-base font-semibold text-ink mt-2 leading-relaxed text-right" dir="rtl">${escapeHtml(u.title_ar)}</p>
                <p class="text-xs text-inkMuted mt-0.5 leading-snug">${escapeHtml(u.title_id)}</p>
              </div>

              <div>
                <div class="flex items-center gap-2">
                  <button data-action="open-unit-reader" data-unit-id="${unitIdEsc}" data-page-idx="0" ${matLocked ? 'disabled' : ''} class="flex-1 min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              matLocked
                ? 'bg-ivory border border-hairline text-inkLight opacity-65 cursor-not-allowed'
                : 'bg-emeraldDeep text-white hover:bg-emeraldHover'
            }">
                    <i data-lucide="${matLocked ? 'lock' : 'book-open'}" class="w-3.5 h-3.5"></i>
                    <span>${matLocked ? 'Materi Terkunci' : 'Baca Materi'}</span>
                  </button>
                  <button data-action="open-unit-quiz" data-unit-id="${unitIdEsc}" ${quizLocked ? 'disabled' : ''} class="min-h-[42px] py-2 px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              quizLocked
                ? 'bg-ivory border-hairline text-inkLight opacity-65 cursor-not-allowed'
                : 'bg-ivory border-hairline text-ink hover:border-emeraldDeep'
            }">
                    <i data-lucide="${quizLocked ? 'lock' : 'help-circle'}" class="w-3.5 h-3.5 ${quizLocked ? '' : 'text-goldMuted'}"></i>
                    <span>${quizLocked ? 'Soal Terkunci' : `Latihan (${safeInt(u.exercise_count)})`}</span>
                  </button>
                </div>
                ${
                  state.isSuperAdmin
                    ? `
                  <div class="flex items-center gap-2 mt-2 pt-2 border-t border-hairline/70">
                    <button data-action="toggle-material-lock" data-book-id="${curBookEsc}" data-unit-id="${unitIdEsc}" class="flex-1 min-h-[36px] py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 ${
                      state.lockedMaterials.has(k)
                        ? 'bg-[#FEF2F2] border-[#B91C1C]/40 text-[#B91C1C]'
                        : 'bg-ivory border-hairline text-inkMuted hover:text-ink'
                    }">
                      <i data-lucide="${state.lockedMaterials.has(k) ? 'lock' : 'unlock'}" class="w-3 h-3"></i>
                      <span>${state.lockedMaterials.has(k) ? 'Materi Dikunci' : 'Kunci Materi'}</span>
                    </button>
                    <button data-action="toggle-quiz-lock" data-book-id="${curBookEsc}" data-unit-id="${unitIdEsc}" class="flex-1 min-h-[36px] py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 ${
                      state.lockedQuizzes.has(k)
                        ? 'bg-[#FEF2F2] border-[#B91C1C]/40 text-[#B91C1C]'
                        : 'bg-ivory border-hairline text-inkMuted hover:text-ink'
                    }">
                      <i data-lucide="${state.lockedQuizzes.has(k) ? 'lock' : 'unlock'}" class="w-3 h-3"></i>
                      <span>${state.lockedQuizzes.has(k) ? 'Soal Dikunci' : 'Kunci Soal'}</span>
                    </button>
                  </div>
                `
                    : ''
                }
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `
      : '';

    modulesHtml += `
      <div class="bg-paper border border-hairline rounded-2xl overflow-hidden">
        <button data-action="toggle-module" data-module-id="${modIdEsc}" class="w-full p-4 text-left flex items-start justify-between gap-3 hover:bg-ivory/60 transition-colors">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 mb-1">
              <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-emeraldSoft text-emeraldDeep">Modul ${safeInt(mod.module_number)}</span>
              <span class="text-[11px] text-inkLight">${safeInt(modDone)}/${safeInt(mod.unit_count)} unit • hlm. ${safeInt(mod.book_page_start)}–${safeInt(mod.book_page_end)}</span>
            </div>
            <p class="font-arabic text-[17px] font-bold text-ink leading-snug text-right" dir="rtl">${escapeHtml(mod.title_ar)}</p>
            <p class="text-xs text-inkMuted mt-0.5">${escapeHtml(mod.title_id)}</p>
          </div>
          <i data-lucide="${isOpen ? 'chevron-up' : 'chevron-down'}" class="w-5 h-5 text-inkLight shrink-0 mt-1"></i>
        </button>
        ${
          state.isSuperAdmin
            ? `
          <div class="px-4 py-2.5 bg-ivory/60 border-t border-hairline flex items-center justify-between gap-2 text-[11px] flex-wrap">
            <span class="text-inkMuted font-medium">Kontrol Modul ${safeInt(mod.module_number)}</span>
            <button data-action="toggle-module-lock" data-book-id="${curBookEsc}" data-module-id="${modIdEsc}" class="min-h-[34px] px-3 py-1 rounded-full bg-paper border border-hairline font-semibold text-ink hover:border-goldMuted flex items-center gap-1.5">
              <i data-lucide="lock" class="w-3.5 h-3.5 text-goldMuted"></i>
              <span>Kunci / Buka Semua Unit Modul Ini</span>
            </button>
          </div>
        `
            : ''
        }
        ${unitsHtml}
      </div>
    `;
  });

  const kajianCardHtml =
    bookKajian?.planned || bookKajian?.completed
      ? `
      <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs font-bold uppercase tracking-wider text-emeraldDeep flex items-center gap-1.5">
            <i data-lucide="calendar" class="w-4 h-4"></i>
            <span>Penanda Kajian Kitab</span>
          </span>
          <div class="flex items-center gap-2">
            <button data-action="copy-kajian-summary" data-book-id="${curBookEsc}" class="min-h-[36px] px-3 py-1.5 rounded-xl bg-ivory border border-hairline text-xs font-semibold text-ink flex items-center gap-1.5">
              <i data-lucide="${isCopied ? 'check' : 'copy'}" class="w-3.5 h-3.5 ${isCopied ? 'text-emeraldDeep' : 'text-inkMuted'}"></i>
              <span>${isCopied ? 'Tersalin' : 'Salin'}</span>
            </button>
            <button data-action="share-kajian-wa" data-book-id="${curBookEsc}" class="min-h-[36px] px-3 py-1.5 rounded-xl bg-emeraldDeep text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-emeraldHover">
              <i data-lucide="share-2" class="w-3.5 h-3.5"></i><span>Share WA</span>
            </button>
          </div>
        </div>
        <div class="grid grid-cols-1 ${bookKajian.completed && bookKajian.planned ? 'md:grid-cols-2' : ''} gap-2.5">
          ${
            bookKajian.completed
              ? `
            <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-goldSoft border border-goldMuted/35">
              <div class="min-w-0 flex-1 space-y-0.5">
                <p class="text-xs font-bold text-ink">🏁 Batas Selesai Kajian • hlm. ${safeInt(bookKajian.completed.bookPage)}${
                  bookKajian.completed.sentenceIndex
                    ? ` • Kalimat ke-${safeInt(bookKajian.completed.sentenceIndex)} (${bookKajian.completed.sentenceLang === 'id' ? 'Indo' : 'Arab'})`
                    : ''
                }</p>
                <p class="text-[11px] text-inkMuted truncate">Unit ${safeInt(bookKajian.completed.unitNumber)}: ${escapeHtml(bookKajian.completed.unitTitle)}</p>
                ${
                  bookKajian.completed.sentenceText
                    ? `<p class="text-[11px] text-ink/90 line-clamp-2 ${bookKajian.completed.sentenceLang === 'id' ? '' : 'font-arabic text-right'}" ${
                        bookKajian.completed.sentenceLang === 'id' ? 'dir="ltr"' : 'dir="rtl"'
                      }>“${escapeHtml(truncateSnippet(bookKajian.completed.sentenceText, 120))}”</p>`
                    : ''
                }
                ${bookKajian.completed.note ? `<p class="text-[11px] text-inkLight">${escapeHtml(bookKajian.completed.note)}</p>` : ''}
              </div>
              <button data-action="open-kajian-marker-page" data-book-id="${curBookEsc}" data-kind="completed" class="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-paper border border-hairline text-xs font-semibold text-ink">Buka</button>
            </div>
          `
              : ''
          }
          ${
            bookKajian.planned
              ? `
            <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-emeraldSoft border border-emeraldDeep/25">
              <div class="min-w-0 flex-1 space-y-0.5">
                <p class="text-xs font-bold text-emeraldDeep">📌 Akan Dibahas • hlm. ${safeInt(bookKajian.planned.bookPage)}${
                  bookKajian.planned.sentenceIndex
                    ? ` • Kalimat ke-${safeInt(bookKajian.planned.sentenceIndex)} (${bookKajian.planned.sentenceLang === 'id' ? 'Indo' : 'Arab'})`
                    : ''
                }</p>
                <p class="text-[11px] text-inkMuted truncate">Unit ${safeInt(bookKajian.planned.unitNumber)}: ${escapeHtml(bookKajian.planned.unitTitle)}</p>
                ${
                  bookKajian.planned.sentenceText
                    ? `<p class="text-[11px] text-ink/90 line-clamp-2 ${bookKajian.planned.sentenceLang === 'id' ? '' : 'font-arabic text-right'}" ${
                        bookKajian.planned.sentenceLang === 'id' ? 'dir="ltr"' : 'dir="rtl"'
                      }>“${escapeHtml(truncateSnippet(bookKajian.planned.sentenceText, 120))}”</p>`
                    : ''
                }
                ${bookKajian.planned.note ? `<p class="text-[11px] text-inkLight">${escapeHtml(bookKajian.planned.note)}</p>` : ''}
              </div>
              <button data-action="open-kajian-marker-page" data-book-id="${curBookEsc}" data-kind="planned" class="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Buka</button>
            </div>
          `
              : ''
          }
        </div>
      </div>
    `
      : '';

  return `
    <div class="max-w-5xl mx-auto w-full p-4 md:p-6 space-y-3.5">
      <div class="bg-paper border border-hairline rounded-2xl p-4">
        <div class="flex items-center justify-between text-xs sm:text-sm mb-2">
          <span class="font-semibold text-ink">Progres Kitab Ini</span>
          <span class="font-semibold text-emeraldDeep">${safeInt(bs.completed)}/${safeInt(bs.totalUnits)} Unit (${pct}%)</span>
        </div>
        <div class="w-full h-2 bg-ivory rounded-full overflow-hidden border border-hairline">
          <div class="h-full bg-emeraldDeep rounded-full" style="width: ${pct}%"></div>
        </div>
        <div class="flex items-center justify-between text-[11px] sm:text-xs text-inkLight mt-2">
          <span>${safeInt(bd.toc.stats.total_modules)} Modul • ${safeInt(bd.toc.stats.total_pages ?? bd.toc.stats.total_book_pages)} Halaman</span>
          <span>Latihan: ${safeInt(bs.correct)}/${safeInt(bs.totalEx)} Benar</span>
        </div>
      </div>

      ${kajianCardHtml}

      <div class="relative">
        <i data-lucide="search" class="w-4 h-4 text-inkLight absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
        <input data-search-id="tocSearch" data-input-action="toc-search" type="text" value="${escapeHtml(state.tocSearch)}" placeholder="Cari bab atau sub-bab (Arab / Indonesia)..." class="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 bg-paper border border-hairline rounded-xl text-sm focus:outline-none focus:border-emeraldDeep" />
      </div>

      <div class="space-y-3">
        ${modulesHtml || `<div class="bg-paper border border-hairline rounded-2xl p-6 text-center text-xs text-inkMuted">Topik tidak ditemukan.</div>`}
      </div>
    </div>
  `;
}
