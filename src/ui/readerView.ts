import { bmKey, curUnit, isQuizLocked, state } from '../state/store';
import type { KajianMarkerEntry, KajianMarkerKind } from '../types/library';
import {
  escapeHtml,
  formatArabicKitab,
  formatIndonesianKitab,
  safeInt,
  toArabicDigits,
  truncateSnippet
} from '../utils/formatters';
import { themeSwitcherHtml } from './shared';

function isSentenceVisibleInMode(marker: KajianMarkerEntry | undefined): boolean {
  if (!marker?.sentenceIndex || marker.sentenceIndex < 1) return false;
  const lang = marker.sentenceLang === 'id' ? 'id' : 'ar';
  if (state.readerMode === 'bilingual') return true;
  return state.readerMode === lang;
}

function renderKajianBannerCard(
  marker: KajianMarkerEntry,
  kind: KajianMarkerKind,
  curBookEsc: string
): string {
  const isPlanned = kind === 'planned';
  const hasSentence = Boolean(marker.sentenceIndex && marker.sentenceIndex >= 1);
  const lang = marker.sentenceLang === 'id' ? 'id' : 'ar';
  const langLabel = lang === 'id' ? 'Indo' : 'Arab';
  const visibleHere = isSentenceVisibleInMode(marker);

  const actionBtn = hasSentence
    ? visibleHere
      ? `<button data-action="scroll-to-kajian-sentence" data-sentence-lang="${lang}" data-sentence-idx="${safeInt(marker.sentenceIndex)}" class="shrink-0 px-2 py-1 rounded-lg bg-paper border border-hairline text-ink text-[10px] font-semibold">Ke Kalimat</button>`
      : `<button data-action="view-kajian-in-bilingual" data-sentence-lang="${lang}" data-sentence-idx="${safeInt(marker.sentenceIndex)}" class="shrink-0 px-2 py-1 rounded-lg bg-paper border border-hairline text-emeraldDeep text-[10px] font-semibold">Lihat di Dwibahasa</button>`
    : '';

  return `
    <div class="flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl ${
      isPlanned ? 'bg-emeraldSoft border border-emeraldDeep/25' : 'bg-goldSoft border border-goldMuted/40'
    } text-[11px]">
      <div class="min-w-0 flex-1 space-y-0.5">
        <p class="font-bold ${isPlanned ? 'text-emeraldDeep' : 'text-ink'} flex items-center gap-1 flex-wrap">
          <i data-lucide="${isPlanned ? 'calendar' : 'flag'}" class="w-3 h-3 ${isPlanned ? '' : 'text-goldMuted'}"></i>
          <span>${isPlanned ? 'Akan Dibahas di Kajian' : 'Batas Selesai Kajian'}</span>
          ${
            hasSentence
              ? `<span class="px-1.5 py-0.5 rounded bg-paper/80 border border-hairline text-[9px] font-semibold text-ink">Kalimat ke-${safeInt(marker.sentenceIndex)} (${langLabel})</span>`
              : ''
          }
        </p>
        ${
          marker.sentenceText
            ? `<p class="text-[11px] text-ink/90 leading-snug ${lang === 'ar' ? 'font-arabic text-right' : ''}" ${
                lang === 'ar' ? 'dir="rtl"' : 'dir="ltr"'
              }>“${escapeHtml(truncateSnippet(marker.sentenceText, 160))}”</p>`
            : ''
        }
        ${marker.note ? `<p class="text-[10px] text-inkMuted">${escapeHtml(marker.note)}</p>` : ''}
      </div>
      <div class="shrink-0 flex items-center gap-1">
        ${actionBtn}
        <button data-action="share-kajian-wa" data-book-id="${curBookEsc}" class="shrink-0 px-2 py-1 rounded-lg bg-emeraldDeep text-white text-[10px] font-semibold flex items-center gap-1">
          <i data-lucide="share-2" class="w-3 h-3"></i><span>WA</span>
        </button>
      </div>
    </div>
  `;
}

export function renderReader(): string {
  const u = curUnit();
  if (!u) {
    return `<div class="p-6 text-center text-xs text-inkMuted">Unit tidak ditemukan.</div>`;
  }
  const page = u.pages[state.currentPageIdx] || u.pages[0];
  if (!page) {
    return `<div class="p-6 text-center text-xs text-inkMuted">Halaman unit kosong.</div>`;
  }
  const totalPages = safeInt(u.pages.length);
  const bookmarked = Boolean(state.bookmarks[bmKey(state.currentBookId, u.unit_id, page.book_page)]);
  const quizLocked = isQuizLocked(state.currentBookId, u.unit_id);
  const bookKajian = state.kajianMarkers[state.currentBookId];
  const isPlannedHere = Boolean(bookKajian?.planned && bookKajian.planned.unitId === u.unit_id && bookKajian.planned.bookPage === page.book_page);
  const isCompletedHere = Boolean(bookKajian?.completed && bookKajian.completed.unitId === u.unit_id && bookKajian.completed.bookPage === page.book_page);
  const hasAnyKajian = Boolean(bookKajian?.planned || bookKajian?.completed);
  const plannedArIdx =
    isPlannedHere && bookKajian?.planned?.sentenceIndex && (bookKajian.planned.sentenceLang || 'ar') === 'ar'
      ? bookKajian.planned.sentenceIndex
      : null;
  const plannedIdIdx =
    isPlannedHere && bookKajian?.planned?.sentenceIndex && bookKajian.planned.sentenceLang === 'id'
      ? bookKajian.planned.sentenceIndex
      : null;
  const completedArIdx =
    isCompletedHere && bookKajian?.completed?.sentenceIndex && (bookKajian.completed.sentenceLang || 'ar') === 'ar'
      ? bookKajian.completed.sentenceIndex
      : null;
  const completedIdIdx =
    isCompletedHere && bookKajian?.completed?.sentenceIndex && bookKajian.completed.sentenceLang === 'id'
      ? bookKajian.completed.sentenceIndex
      : null;
  const isSelectingKajian = Boolean(state.isSuperAdmin && state.kajianSelectionKind);
  const curBookEsc = escapeHtml(state.currentBookId);
  const unitIdEsc = escapeHtml(u.unit_id);
  const fontSize = Math.max(14, Math.min(36, safeInt(state.arabicFontSize, 22)));
  const bookPageNum = safeInt(page.book_page, 1);

  const subChips = (u.subtopics || [])
    .map((sub) => {
      const subPage = safeInt(sub.book_page, 1);
      const isActive = bookPageNum === subPage;
      return `
        <button data-action="jump-to-book-page" data-book-page="${subPage}" class="shrink-0 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
          isActive ? 'bg-emeraldSoft border-emeraldDeep text-emeraldDeep' : 'bg-paper border-hairline text-inkMuted'
        }">
          <span class="block text-[10px] font-semibold text-goldMuted">hlm. ${subPage}</span>
          <span class="block text-[11px] font-medium max-w-[170px] truncate">${escapeHtml(sub.title_id)}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div class="p-4 space-y-3">
      <div class="bg-paper border border-hairline rounded-2xl p-3.5">
        <p class="font-arabic text-base font-bold text-ink leading-relaxed" dir="rtl">${escapeHtml(u.title_ar)}</p>
        <p class="text-xs text-inkMuted mt-0.5">${escapeHtml(u.title_id)}</p>

        <div class="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-hairline">
          <div class="inline-flex bg-ivory border border-hairline rounded-lg p-0.5 text-[11px]">
            <button data-action="set-reader-mode" data-mode="ar" class="px-2.5 py-1 rounded-md font-medium ${
              state.readerMode === 'ar' ? 'bg-emeraldDeep text-white' : 'text-inkMuted'
            }">Arab</button>
            <button data-action="set-reader-mode" data-mode="bilingual" class="px-2.5 py-1 rounded-md font-medium ${
              state.readerMode === 'bilingual' ? 'bg-emeraldDeep text-white' : 'text-inkMuted'
            }">Dwibahasa</button>
            <button data-action="set-reader-mode" data-mode="id" class="px-2.5 py-1 rounded-md font-medium ${
              state.readerMode === 'id' ? 'bg-emeraldDeep text-white' : 'text-inkMuted'
            }">Indo</button>
          </div>
          <div class="inline-flex items-center gap-1 bg-ivory border border-hairline rounded-lg px-1.5 py-0.5 text-xs">
            <button data-action="adjust-font-size" data-delta="-2" class="px-1.5 py-0.5 font-semibold text-inkMuted hover:text-ink">A-</button>
            <span class="text-[10px] text-inkLight">${fontSize}</span>
            <button data-action="adjust-font-size" data-delta="2" class="px-1.5 py-0.5 font-semibold text-inkMuted hover:text-ink">A+</button>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-hairline/70 flex-wrap">
          <div class="inline-flex items-center gap-1 text-[10px]">
            <span class="text-inkLight mr-0.5">Font:</span>
            <button data-action="set-reader-font" data-font="naskh" class="px-2 py-0.5 rounded border ${
              state.readerFont === 'naskh'
                ? 'bg-emeraldSoft border-emeraldDeep text-emeraldDeep font-semibold'
                : 'bg-ivory border-hairline text-inkMuted'
            }">Naskh</button>
            <button data-action="set-reader-font" data-font="plex" class="px-2 py-0.5 rounded border ${
              state.readerFont === 'plex'
                ? 'bg-emeraldSoft border-emeraldDeep text-emeraldDeep font-semibold'
                : 'bg-ivory border-hairline text-inkMuted'
            }">Plex</button>
            <button data-action="set-reader-font" data-font="tajawal" class="px-2 py-0.5 rounded border ${
              state.readerFont === 'tajawal'
                ? 'bg-emeraldSoft border-emeraldDeep text-emeraldDeep font-semibold'
                : 'bg-ivory border-hairline text-inkMuted'
            }">Tajawal</button>
            <button data-action="toggle-harakat" title="Tampilkan atau sembunyikan harakat (tanda baca Arab)" class="px-2 py-0.5 rounded border ${
              state.showHarakat
                ? 'bg-goldSoft border-goldMuted text-ink font-semibold'
                : 'bg-ivory border-hairline text-inkMuted'
            }">${state.showHarakat ? 'Harakat' : 'Gundul'}</button>
          </div>
          ${themeSwitcherHtml()}
        </div>
      </div>

      ${
        subChips
          ? `
        <div>
          <p class="text-[10px] uppercase tracking-wider font-semibold text-inkLight mb-1.5 px-0.5">Lompat ke Sub-bab</p>
          <div class="flex gap-2 overflow-x-auto android-scroll pb-1">${subChips}</div>
        </div>
      `
          : ''
      }

      <article class="bg-paper border border-hairline rounded-2xl overflow-hidden">
        <div class="bg-ivory/70 px-4 py-2.5 border-b border-hairline flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-semibold text-emeraldDeep">Halaman Kitab ${bookPageNum}</span>
            <span class="font-arabic text-xs font-semibold text-goldMuted" dir="rtl">• ص ${escapeHtml(toArabicDigits(bookPageNum))}</span>
          </div>
          <button data-action="toggle-page-bookmark" class="px-2.5 py-1 rounded-full border text-[10px] font-semibold flex items-center gap-1 transition-colors ${
            bookmarked
              ? 'bg-goldSoft border-goldMuted text-ink'
              : 'bg-paper border-hairline text-inkMuted hover:text-ink'
          }">
            <i data-lucide="bookmark" class="w-3 h-3 ${bookmarked ? 'text-goldMuted fill-current' : ''}"></i>
            <span>${bookmarked ? 'Ditandai' : 'Tanda Baca'}</span>
          </button>
        </div>
        ${
          isPlannedHere || isCompletedHere || state.isSuperAdmin
            ? `
          <div class="px-4 py-2 bg-ivory/40 border-b border-hairline space-y-2">
            ${
              isPlannedHere && bookKajian?.planned
                ? renderKajianBannerCard(bookKajian.planned, 'planned', curBookEsc)
                : ''
            }
            ${
              isCompletedHere && bookKajian?.completed
                ? renderKajianBannerCard(bookKajian.completed, 'completed', curBookEsc)
                : ''
            }
            ${
              state.isSuperAdmin
                ? isSelectingKajian
                  ? `
              <div class="p-2.5 rounded-xl bg-emeraldSoft/80 border border-emeraldDeep/40 space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <p class="text-[11px] font-bold text-emeraldDeep">
                      Mode Pilih Kalimat • ${state.kajianSelectionKind === 'planned' ? 'Akan Dibahas' : 'Batas Selesai'}
                    </p>
                    <p class="text-[10px] text-inkMuted leading-snug">
                      Ketuk kalimat mana saja pada teks di bawah ini, atau tandai seluruh halaman.
                    </p>
                  </div>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button data-action="open-kajian-whole-page-modal" class="px-2.5 py-1 rounded-lg bg-emeraldDeep text-white text-[10px] font-semibold">
                    Tandai Seluruh Halaman
                  </button>
                  ${
                    (state.kajianSelectionKind === 'planned' ? isPlannedHere : isCompletedHere)
                      ? `<button data-action="remove-kajian-marker" data-kind="${escapeHtml(state.kajianSelectionKind)}" class="px-2.5 py-1 rounded-lg bg-paper border border-[#B91C1C]/40 text-[#B91C1C] text-[10px] font-semibold">Hapus Penanda</button>`
                      : ''
                  }
                  <button data-action="cancel-kajian-selection" class="ml-auto px-2.5 py-1 rounded-lg bg-paper border border-hairline text-inkMuted text-[10px] font-semibold">
                    Batal
                  </button>
                </div>
              </div>
            `
                  : `
              <div class="flex items-center gap-1.5 flex-wrap">
                <button data-action="open-kajian-editor" data-kind="planned" class="px-2.5 py-1 rounded-lg border text-[10px] font-semibold flex items-center gap-1 ${
                  isPlannedHere
                    ? 'bg-emeraldDeep text-white border-emeraldDeep'
                    : 'bg-paper border-hairline text-inkMuted hover:text-ink'
                }">
                  <i data-lucide="calendar" class="w-3 h-3"></i>
                  <span>${isPlannedHere ? 'Edit Akan Dibahas' : 'Tandai Akan Dibahas'}</span>
                </button>
                <button data-action="open-kajian-editor" data-kind="completed" class="px-2.5 py-1 rounded-lg border text-[10px] font-semibold flex items-center gap-1 ${
                  isCompletedHere
                    ? 'bg-goldMuted text-white border-goldMuted'
                    : 'bg-paper border-hairline text-inkMuted hover:text-ink'
                }">
                  <i data-lucide="flag" class="w-3 h-3"></i>
                  <span>${isCompletedHere ? 'Edit Batas Selesai' : 'Tandai Batas Selesai'}</span>
                </button>
                ${
                  hasAnyKajian
                    ? `
                  <button data-action="share-kajian-wa" data-book-id="${curBookEsc}" class="ml-auto px-2.5 py-1 rounded-lg bg-emeraldSoft border border-emeraldDeep/25 text-emeraldDeep text-[10px] font-semibold flex items-center gap-1">
                    <i data-lucide="share-2" class="w-3 h-3"></i>
                    <span>Share WA</span>
                  </button>
                `
                    : ''
                }
              </div>
            `
                : ''
            }
          </div>
        `
            : ''
        }
        <div class="px-5 py-5 space-y-5">
          ${
            state.readerMode !== 'id'
              ? `<div dir="rtl" class="font-ar-${escapeHtml(state.readerFont)} arabic-body" style="font-size: ${fontSize}px;">${formatArabicKitab(page.text_ar, state.showHarakat, {
                  plannedSentenceIdx: plannedArIdx,
                  completedSentenceIdx: completedArIdx,
                  selectionKind: isSelectingKajian ? state.kajianSelectionKind : null,
                  activeDraftSentenceIdx:
                    state.kajianEditorKind && state.kajianDraftSentenceLang === 'ar'
                      ? state.kajianDraftSentenceIdx
                      : null
                })}</div>`
              : ''
          }
          ${
            state.readerMode === 'bilingual'
              ? `
            <div class="border-t border-goldMuted/30 pt-4">
              <p class="text-[10px] uppercase tracking-wider font-semibold text-goldMuted mb-2.5">Terjemahan Indonesia</p>
              <div class="reader-id id-body" style="font-size: ${Math.max(14, Math.round(fontSize * 0.7))}px;">${formatIndonesianKitab(page.text_id, {
                plannedSentenceIdx: plannedIdIdx,
                completedSentenceIdx: completedIdIdx,
                selectionKind: isSelectingKajian ? state.kajianSelectionKind : null,
                activeDraftSentenceIdx:
                  state.kajianEditorKind && state.kajianDraftSentenceLang === 'id'
                    ? state.kajianDraftSentenceIdx
                    : null
              })}</div>
            </div>
          `
              : ''
          }
          ${
            state.readerMode === 'id'
              ? `<div class="reader-id id-body" style="font-size: ${Math.max(15, Math.round(fontSize * 0.72))}px;">${formatIndonesianKitab(page.text_id, {
                  plannedSentenceIdx: plannedIdIdx,
                  completedSentenceIdx: completedIdIdx,
                  selectionKind: isSelectingKajian ? state.kajianSelectionKind : null,
                  activeDraftSentenceIdx:
                    state.kajianEditorKind && state.kajianDraftSentenceLang === 'id'
                      ? state.kajianDraftSentenceIdx
                      : null
                })}</div>`
              : ''
          }
        </div>
      </article>

      <div class="flex items-center justify-between gap-2 pt-1">
        <button data-action="change-page" data-delta="-1" ${state.currentPageIdx === 0 ? 'disabled' : ''} class="px-3 py-2 rounded-xl border border-hairline bg-paper text-xs font-medium flex items-center gap-1 ${
    state.currentPageIdx === 0 ? 'opacity-40 cursor-not-allowed' : 'text-ink'
  }">
          <i data-lucide="chevron-left" class="w-4 h-4"></i><span>Sebelumnya</span>
        </button>
        <span class="text-xs font-medium text-inkMuted">${safeInt(state.currentPageIdx) + 1} / ${totalPages}</span>
        <button data-action="change-page" data-delta="1" ${state.currentPageIdx >= totalPages - 1 ? 'disabled' : ''} class="px-3 py-2 rounded-xl border border-hairline bg-paper text-xs font-medium flex items-center gap-1 ${
    state.currentPageIdx >= totalPages - 1 ? 'opacity-40 cursor-not-allowed' : 'text-ink'
  }">
          <span>Berikutnya</span><i data-lucide="chevron-right" class="w-4 h-4"></i>
        </button>
      </div>

      <button data-action="open-unit-quiz" data-unit-id="${unitIdEsc}" ${quizLocked ? 'disabled' : ''} class="w-full py-3 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 ${
    quizLocked
      ? 'bg-ivory border border-hairline text-inkLight opacity-70 cursor-not-allowed'
      : 'bg-emeraldDeep text-white hover:bg-emeraldHover'
  }">
        <i data-lucide="${quizLocked ? 'lock' : 'clipboard-check'}" class="w-4 h-4"></i>
        <span>${
          quizLocked
            ? `Latihan Unit ${safeInt(u.unit_number)} Sedang Dikunci Admin`
            : `Kerjakan Latihan Bahasa Arab Unit ${safeInt(u.unit_number)} (${safeInt(u.exercises.length)} Soal)`
        }</span>
      </button>
    </div>
  `;
}
