import { getAllBooksStats, getBookStats, isBookLocked, state } from '../state/store';
import { escapeHtml, safeInt } from '../utils/formatters';

export function renderLibrary(): string {
  const catalog = state.catalog;
  if (!catalog) {
    return `<div class="p-6 text-center text-xs text-inkMuted">Katalog library.json belum tersedia.</div>`;
  }

  const g = getAllBooksStats();
  const pct = Math.max(0, Math.min(100, Math.round((g.completed / Math.max(1, g.totalUnits)) * 100)));
  const cats = ['Semua', ...catalog.categories];
  const q = state.libSearch.trim().toLowerCase();

  const books = catalog.books.filter((b) => {
    if (state.selectedCategory !== 'Semua' && b.category !== state.selectedCategory) return false;
    if (!q) return true;
    return (
      b.title_ar +
      ' ' +
      b.title_id +
      ' ' +
      b.author_ar +
      ' ' +
      b.author_id +
      ' ' +
      b.category
    )
      .toLowerCase()
      .includes(q);
  });

  const cardsHtml = books
    .map((b) => {
      const bs = getBookStats(b.book_id);
      const bpct = Math.max(0, Math.min(100, Math.round((bs.completed / Math.max(1, bs.totalUnits)) * 100)));
      const isDl = state.downloadedBooks.has(b.book_id);
      const isDownloading = state.downloadingBookId === b.book_id;
      const locked = isBookLocked(b.book_id);
      const bmKajian = state.kajianMarkers[b.book_id];
      const bookIdEsc = escapeHtml(b.book_id);
      const sizeKb = safeInt(b.package.size_kb);

      return `
        <div class="bg-paper border border-hairline rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-emeraldSoft text-emeraldDeep">${escapeHtml(b.category)}</span>
              ${
                isDl
                  ? `
                <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-emeraldDeep">
                  <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
                  <span>Tersimpan Offline (${sizeKb} KB)</span>
                </span>
              `
                  : `
                <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-goldMuted">
                  <i data-lucide="cloud-download" class="w-3.5 h-3.5"></i>
                  <span>On-Demand • ${sizeKb} KB</span>
                </span>
              `
              }
            </div>

            <div>
              <h3 class="font-arabic text-[18px] font-bold text-ink leading-relaxed text-right" dir="rtl">${escapeHtml(b.title_ar)}</h3>
              <p class="text-xs sm:text-[13px] font-medium text-inkMuted mt-0.5 leading-snug">${escapeHtml(b.title_id)}</p>
              <p class="text-[11px] text-inkLight mt-1">${escapeHtml(b.author_id)}</p>
            </div>

            ${
              bmKajian?.planned || bmKajian?.completed
                ? `
              <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-ivory border border-hairline text-[11px]">
                <div class="flex items-center gap-2 flex-wrap min-w-0">
                  ${
                    bmKajian.completed
                      ? `<span class="font-semibold text-goldMuted">🏁 Batas hlm. ${safeInt(bmKajian.completed.bookPage)}${
                          bmKajian.completed.sentenceIndex ? ` • kal. ${safeInt(bmKajian.completed.sentenceIndex)}` : ''
                        }</span>`
                      : ''
                  }
                  ${
                    bmKajian.planned
                      ? `<span class="font-semibold text-emeraldDeep">📌 Kajian hlm. ${safeInt(bmKajian.planned.bookPage)}${
                          bmKajian.planned.sentenceIndex ? ` • kal. ${safeInt(bmKajian.planned.sentenceIndex)}` : ''
                        }</span>`
                      : ''
                  }
                </div>
                <button data-action="share-kajian-wa" data-book-id="${bookIdEsc}" class="shrink-0 min-h-[32px] px-2.5 py-1 rounded-lg bg-emeraldSoft text-emeraldDeep font-semibold flex items-center gap-1">
                  <i data-lucide="share-2" class="w-3.5 h-3.5"></i><span>WA</span>
                </button>
              </div>
            `
                : ''
            }
          </div>

          <div class="space-y-2.5 pt-1">
            <div class="flex items-center justify-between text-[11px] text-inkLight">
              <span>${safeInt(b.stats.total_modules)} Modul • ${safeInt(b.stats.total_units)} Unit • ${safeInt(b.stats.total_pages ?? b.stats.total_book_pages)} hlm</span>
              <span class="font-semibold text-goldMuted">${safeInt(b.stats.total_exercises)} Soal</span>
            </div>

            <div class="w-full h-1.5 bg-ivory rounded-full overflow-hidden border border-hairline">
              <div class="h-full bg-emeraldDeep rounded-full" style="width: ${bpct}%"></div>
            </div>

            <div class="flex items-center gap-2">
              <button data-action="open-book" data-book-id="${bookIdEsc}" ${isDownloading || locked ? 'disabled' : ''} class="flex-1 min-h-[44px] py-2.5 px-3.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-colors ${
        locked
          ? 'bg-ivory border border-hairline text-inkLight opacity-70 cursor-not-allowed'
          : isDl
            ? 'bg-emeraldDeep text-white hover:bg-emeraldHover'
            : 'bg-goldSoft border border-goldMuted text-ink hover:border-ink/40'
      }">
                ${
                  locked
                    ? `
                  <i data-lucide="lock" class="w-4 h-4"></i>
                  <span>Kitab Dikunci oleh Admin</span>
                `
                    : isDownloading
                      ? `
                  <span class="w-4 h-4 border-2 border-emeraldDeep border-t-transparent rounded-full animate-spin"></span>
                  <span>Mengunduh &amp; Ekstrak (${safeInt(state.downloadProgress)}%)...</span>
                `
                      : isDl
                        ? `
                  <i data-lucide="book-open" class="w-4 h-4"></i>
                  <span>Buka Kitab (${safeInt(bs.completed)}/${safeInt(bs.totalUnits)} Unit)</span>
                `
                        : `
                  <i data-lucide="download" class="w-4 h-4"></i>
                  <span>Unduh Offline (${sizeKb} KB)</span>
                `
                }
              </button>
              ${
                state.isSuperAdmin
                  ? `
                <button data-action="toggle-book-lock" data-book-id="${bookIdEsc}" title="${
                      state.lockedBooks.has(b.book_id) ? 'Buka kunci kitab' : 'Kunci kitab'
                    }" class="min-h-[44px] py-2.5 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      state.lockedBooks.has(b.book_id)
                        ? 'bg-[#FEF2F2] border-[#B91C1C]/40 text-[#B91C1C]'
                        : 'bg-ivory border-hairline text-inkMuted hover:text-ink'
                    }">
                  <i data-lucide="${state.lockedBooks.has(b.book_id) ? 'lock' : 'unlock'}" class="w-4 h-4"></i>
                  <span>${state.lockedBooks.has(b.book_id) ? 'Terkunci' : 'Kunci'}</span>
                </button>
              `
                  : ''
              }
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="max-w-5xl mx-auto w-full p-4 md:p-6 space-y-4">
      ${
        state.updateStatus === 'available' && state.remoteManifest
          ? `
        <div class="bg-goldSoft border border-goldMuted/40 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-xs sm:text-sm font-bold text-ink">Pembaruan Aplikasi v${escapeHtml(state.remoteManifest.version)} Tersedia</p>
            <p class="text-[11px] text-inkMuted truncate">Sinkronisasi katalog library.json &amp; optimasi offline</p>
          </div>
          <button data-action="run-app-update" class="shrink-0 min-h-[38px] px-3.5 py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold">Perbarui</button>
        </div>
      `
          : ''
      }
      ${
        state.downloadError
          ? `
        <div class="bg-[#FEF2F2] border border-[#B91C1C]/30 rounded-2xl p-3.5 text-xs text-[#B91C1C] flex items-center justify-between gap-3">
          <span>${escapeHtml(state.downloadError)}</span>
          <button data-action="clear-download-error" class="shrink-0 min-h-[36px] px-2.5 underline font-semibold text-xs">Tutup</button>
        </div>
      `
          : ''
      }
      <div class="bg-paper border border-hairline rounded-2xl p-4">
        <div class="flex items-center justify-between text-xs sm:text-sm mb-2">
          <span class="font-semibold text-ink">Progres Perpustakaan</span>
          <span class="font-semibold text-emeraldDeep">${safeInt(g.completed)}/${safeInt(g.totalUnits)} Unit (${pct}%)</span>
        </div>
        <div class="w-full h-2 bg-ivory rounded-full overflow-hidden border border-hairline">
          <div class="h-full bg-emeraldDeep rounded-full transition-all" style="width: ${pct}%"></div>
        </div>
        <div class="flex items-center justify-between text-[11px] sm:text-xs text-inkLight mt-2">
          <span>${safeInt(catalog.books.length)} Kitab Tersedia (library.json)</span>
          <span>Latihan: ${safeInt(g.correct)}/${safeInt(g.totalEx)} Benar</span>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div class="relative flex-1">
          <i data-lucide="search" class="w-4 h-4 text-inkLight absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
          <input data-search-id="libSearch" data-input-action="lib-search" type="text" value="${escapeHtml(state.libSearch)}" placeholder="Cari judul kitab atau penulis..." class="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 bg-paper border border-hairline rounded-xl text-sm focus:outline-none focus:border-emeraldDeep" />
        </div>
        <div class="flex items-center gap-2 overflow-x-auto android-scroll pb-0.5">
          ${cats
            .map(
              (c) =>
                `<button data-action="set-selected-category" data-category="${escapeHtml(c)}" class="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  state.selectedCategory === c
                    ? 'bg-emeraldDeep text-white border-emeraldDeep'
                    : 'bg-paper text-inkMuted border-hairline hover:text-ink'
                }">${escapeHtml(c)}</button>`
            )
            .join('')}
        </div>
      </div>

      ${
        cardsHtml
          ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 md:gap-4">${cardsHtml}</div>`
          : `<div class="bg-paper border border-hairline rounded-2xl p-6 text-center text-xs text-inkMuted">Kitab tidak ditemukan.</div>`
      }
    </div>
  `;
}
