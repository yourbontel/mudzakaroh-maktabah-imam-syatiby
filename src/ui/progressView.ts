import { formatBytes } from '../services/audioCache';
import {
  buildScoreSummary,
  getAllBooksStats,
  getBookStats,
  getTotalConfiguredAudios,
  state
} from '../state/store';
import { escapeHtml, safeInt } from '../utils/formatters';

export function renderProgress(): string {
  const catalog = state.catalog;
  const g = getAllBooksStats();
  const myScore = buildScoreSummary();
  const readPct = Math.max(0, Math.min(100, Math.round((g.completed / Math.max(1, g.totalUnits)) * 100)));
  const acc = g.answered > 0 ? Math.round((g.correct / g.answered) * 100) : 0;

  const bookRows = (catalog?.books || [])
    .map((b) => {
      const s = getBookStats(b.book_id);
      const pct = Math.max(0, Math.min(100, Math.round((s.completed / Math.max(1, s.totalUnits)) * 100)));
      const bookScore = s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : 0;
      const isDl = state.downloadedBooks.has(b.book_id);
      const bookIdEsc = escapeHtml(b.book_id);
      return `
        <div class="py-3.5 first:pt-0 last:pb-0">
          <div class="flex items-center justify-between text-xs sm:text-sm mb-1.5">
            <span class="font-semibold text-ink truncate pr-2">${escapeHtml(b.title_id)}</span>
            <span class="text-emeraldDeep font-semibold shrink-0">${safeInt(s.completed)}/${safeInt(s.totalUnits)}</span>
          </div>
          <div class="w-full h-1.5 bg-ivory rounded-full overflow-hidden border border-hairline">
            <div class="h-full bg-emeraldDeep rounded-full" style="width: ${pct}%"></div>
          </div>
          <div class="flex items-center justify-between gap-2 text-[11px] text-inkLight mt-2 flex-wrap">
            <span>${escapeHtml(b.category)} • ${
              s.answered > 0 ? `Nilai ${safeInt(bookScore)} • ` : ''
            }Latihan: ${safeInt(s.correct)}/${safeInt(s.totalEx)} benar</span>
            <div class="flex items-center gap-2">
              ${
                isDl
                  ? `<button data-action="remove-offline-book" data-book-id="${bookIdEsc}" class="min-h-[34px] px-2.5 py-1 rounded-lg bg-ivory border border-hairline text-[11px] font-medium text-inkMuted hover:text-[#B91C1C]">Hapus Cache</button>`
                  : ''
              }
              <button data-action="open-book" data-book-id="${bookIdEsc}" class="min-h-[34px] px-3 py-1 rounded-lg bg-emeraldSoft text-emeraldDeep text-[11px] font-semibold hover:bg-emeraldDeep hover:text-white transition-colors">${
                isDl ? 'Buka →' : 'Unduh →'
              }</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const remoteVer = state.remoteManifest?.version || state.appVersion;
  const syncLabel =
    state.syncStatus === 'syncing'
      ? 'Menyinkronkan ke elmumtaz.web-id.id...'
      : state.syncStatus === 'synced'
        ? `Tersinkron ke elmumtaz.web-id.id${state.lastSyncAt ? ` (${state.lastSyncAt})` : ''}`
        : state.syncStatus === 'error'
          ? state.syncMessage || 'Gagal sinkronisasi'
          : state.syncMessage || 'Mode Offline (tersimpan lokal)';

  const lbFilter = state.leaderboardBookFilter || 'all';
  const lbRows = state.leaderboard
    .map((entry, idx) => {
      const bookStat = lbFilter !== 'all' ? entry.books?.[lbFilter] : undefined;
      const correct = safeInt(lbFilter === 'all' ? entry.totalCorrect : bookStat?.correct);
      const answered = safeInt(lbFilter === 'all' ? entry.totalAnswered : bookStat?.answered);
      const score = safeInt(lbFilter === 'all' ? entry.score : bookStat?.score);
      const completedUnits = safeInt(lbFilter === 'all' ? entry.completedUnits : bookStat?.completedUnits);
      const participantKey = entry.participantKey || entry.username || `p_${idx}`;
      return {
        entry,
        participantKey,
        correct,
        answered,
        score,
        completedUnits
      };
    })
    .filter((row) => lbFilter === 'all' || row.answered > 0 || row.completedUnits > 0)
    .sort((a, b) => {
      if (b.correct !== a.correct) return b.correct - a.correct;
      if (b.score !== a.score) return b.score - a.score;
      if (b.completedUnits !== a.completedUnits) return b.completedUnits - a.completedUnits;
      return String(a.entry.name || '').localeCompare(String(b.entry.name || ''));
    });

  const adminQuery = state.adminUserSearch.trim().toLowerCase();
  const filteredAdminUsers = state.adminUsers.filter((u) => {
    if (u.isAdmin) return false;
    if (!adminQuery) return true;
    return (
      u.name.toLowerCase().includes(adminQuery) ||
      u.username.toLowerCase().includes(adminQuery) ||
      u.classCode.toLowerCase().includes(adminQuery)
    );
  });

  const updatePct = Math.max(0, Math.min(100, safeInt(state.updateProgress)));
  const totalConfiguredAudios = getTotalConfiguredAudios();

  return `
    <div class="max-w-5xl mx-auto w-full p-4 md:p-6 space-y-4">
      <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2.5 min-w-0">
            <i data-lucide="${state.isSuperAdmin ? 'shield-check' : state.currentUser?.canAdmin ? 'shield' : 'graduation-cap'}" class="w-5 h-5 shrink-0 ${state.isSuperAdmin || state.currentUser?.canAdmin ? 'text-goldMuted' : 'text-emeraldDeep'}"></i>
            <div class="min-w-0">
              <p class="text-xs sm:text-sm font-bold text-ink">${escapeHtml(state.currentUser ? state.currentUser.name : 'Pelajar')} ${
    state.isSuperAdmin
      ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-goldSoft text-goldMuted text-[10px] font-bold">SUPER ADMIN</span>'
      : ''
  }</p>
              <p class="text-[11px] text-inkLight">${escapeHtml(state.currentUser ? state.currentUser.classCode : 'Pelajar')}${
    state.isSuperAdmin
      ? ` • ${safeInt(state.lockedBooks.size)} kitab, ${safeInt(state.lockedMaterials.size)} materi, ${safeInt(state.lockedQuizzes.size)} soal dikunci • ${safeInt(totalConfiguredAudios)} audio sub-bab`
      : ''
  }</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            ${
              state.isSuperAdmin
                ? `<button data-action="logout-super-admin" class="min-h-[36px] px-3 py-1.5 rounded-full bg-ivory border border-hairline text-xs font-semibold text-ink hover:border-goldMuted">Mode Santri</button>`
                : state.currentUser?.canAdmin
                  ? `<button data-action="open-admin-modal" class="min-h-[36px] px-3 py-1.5 rounded-full bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Super Admin</button>`
                  : ''
            }
            <button data-action="logout-account" class="min-h-[36px] px-3 py-1.5 rounded-full bg-ivory border border-hairline text-xs font-semibold text-[#B91C1C] hover:border-[#B91C1C]/40">Keluar</button>
          </div>
        </div>
        <div class="pt-2.5 border-t border-hairline/70 flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs flex items-center gap-1.5 ${
            state.syncStatus === 'synced'
              ? 'text-emeraldDeep font-medium'
              : state.syncStatus === 'error'
                ? 'text-[#B91C1C]'
                : 'text-inkLight'
          }">
            <i data-lucide="${state.syncStatus === 'synced' ? 'check-circle-2' : 'refresh-cw'}" class="w-3.5 h-3.5 shrink-0 ${
    state.syncStatus === 'syncing' ? 'animate-spin' : ''
  }"></i>
            <span>${escapeHtml(syncLabel)}</span>
          </span>
          <button data-action="sync-now" ${state.syncStatus === 'syncing' ? 'disabled' : ''} class="shrink-0 min-h-[36px] px-3 py-1 rounded-full bg-ivory border border-hairline text-xs font-semibold text-ink hover:border-emeraldDeep">
            ${state.syncStatus === 'syncing' ? 'Menyimpan...' : 'Sinkronkan'}
          </button>
        </div>
        ${
          state.isSuperAdmin
            ? `
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <button data-action="open-change-admin-pin-modal" class="min-h-[40px] py-2 px-3 rounded-xl bg-emeraldSoft border border-emeraldDeep/25 text-xs font-semibold text-emeraldDeep flex items-center justify-center gap-1.5">
              <i data-lucide="key-round" class="w-3.5 h-3.5"></i>
              <span>Ganti Sandi Admin</span>
            </button>
            <button data-action="open-bulk-audio-modal" class="min-h-[40px] py-2 px-3 rounded-xl bg-emeraldSoft border border-emeraldDeep/25 text-xs font-semibold text-emeraldDeep flex items-center justify-center gap-1.5">
              <i data-lucide="upload" class="w-3.5 h-3.5"></i>
              <span>Impor Audio Drive</span>
            </button>
            <button data-action="copy-access-config" class="min-h-[40px] py-2 px-3 rounded-xl bg-goldSoft border border-goldMuted/30 text-xs font-semibold text-ink flex items-center justify-center gap-1.5">
              <i data-lucide="copy" class="w-3.5 h-3.5 text-goldMuted"></i>
              <span>${state.copiedAccessConfig ? 'JSON Tersalin!' : 'Salin Config JSON'}</span>
            </button>
          </div>
          ${
            state.changePinSuccessMessage
              ? `<p class="text-xs text-emeraldDeep bg-emeraldSoft/70 border border-emeraldDeep/20 rounded-xl px-3 py-2 font-medium">${escapeHtml(state.changePinSuccessMessage)}</p>`
              : ''
          }
          ${
            state.bulkAudioMessage
              ? `<p class="text-xs text-emeraldDeep bg-emeraldSoft/70 border border-emeraldDeep/20 rounded-xl px-3 py-2 font-medium">${escapeHtml(state.bulkAudioMessage)}</p>`
              : ''
          }
        `
            : ''
        }
      </div>

      ${
        state.isSuperAdmin
          ? `
        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight flex items-center gap-1.5">
              <i data-lucide="users" class="w-4 h-4 text-goldMuted"></i>
              Kelola &amp; Reset Sandi Pelajar
            </h3>
            <button data-action="refresh-admin-users" ${state.adminUsersLoading ? 'disabled' : ''} class="min-h-[36px] px-3 py-1 rounded-full bg-ivory border border-hairline text-xs font-semibold text-ink hover:border-emeraldDeep">
              ${state.adminUsersLoading ? 'Memuat...' : 'Muat Ulang'}
            </button>
          </div>
          ${
            state.resetPasswordMessage
              ? `<div class="rounded-xl px-3 py-2 text-xs font-medium bg-emeraldSoft text-emeraldDeep border border-emeraldDeep/20">${escapeHtml(state.resetPasswordMessage)}</div>`
              : ''
          }
          ${
            state.adminUsersError
              ? `<p class="text-xs text-[#B91C1C]">${escapeHtml(state.adminUsersError)}</p>`
              : !state.authToken
                ? `<p class="text-xs text-inkMuted">Hubungkan sesi cloud terlebih dahulu untuk memuat daftar akun pelajar dan mereset kata sandi.</p>`
                : `
              <input
                data-search-id="adminUserSearch"
                data-input-action="admin-user-search"
                type="text"
                value="${escapeHtml(state.adminUserSearch)}"
                placeholder="Cari nama, username, atau halaqah..."
                class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-ivory border border-hairline text-sm text-ink outline-none focus:border-emeraldDeep"
              />
              ${
                filteredAdminUsers.length === 0
                  ? `<p class="text-xs text-inkMuted">${
                      state.adminUsersLoading
                        ? 'Mengambil daftar pelajar dari server...'
                        : 'Tidak ada akun pelajar yang cocok.'
                    }</p>`
                  : `
                <div class="divide-y divide-hairline max-h-64 overflow-y-auto pr-1">
                  ${filteredAdminUsers
                    .map(
                      (u) => `
                    <div class="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="text-xs sm:text-sm font-semibold text-ink truncate">${escapeHtml(u.name)}</p>
                        <p class="text-[11px] text-inkLight truncate">@${escapeHtml(u.username)} • ${escapeHtml(u.classCode)}</p>
                      </div>
                      <button data-action="open-reset-password-modal" data-user-id="${safeInt(u.id)}" class="shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl bg-goldSoft border border-goldMuted/30 text-xs font-semibold text-ink hover:border-goldMuted flex items-center gap-1.5">
                        <i data-lucide="key-round" class="w-3.5 h-3.5 text-goldMuted"></i>
                        Reset Sandi
                      </button>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
              }
            `
          }
        </div>
      `
          : ''
      }

      <div class="grid grid-cols-2 gap-3 md:gap-4">
        <div class="bg-paper border border-hairline rounded-2xl p-4">
          <p class="text-[11px] uppercase tracking-wider font-semibold text-inkLight">Total Unit Selesai</p>
          <p class="text-xl sm:text-2xl font-bold text-emeraldDeep mt-1">${safeInt(g.completed)}<span class="text-xs sm:text-sm font-normal text-inkLight"> / ${safeInt(g.totalUnits)}</span></p>
          <p class="text-xs text-inkMuted mt-0.5">${readPct}% selesai</p>
        </div>
        <div class="bg-paper border border-hairline rounded-2xl p-4">
          <p class="text-[11px] uppercase tracking-wider font-semibold text-inkLight">Nilai Latihan Arab</p>
          <p class="text-xl sm:text-2xl font-bold text-goldMuted mt-1">Nilai ${safeInt(myScore.score)}<span class="text-xs sm:text-sm font-normal text-inkLight"> / 100</span></p>
          <p class="text-xs text-inkMuted mt-0.5">${safeInt(g.correct)}/${safeInt(g.answered || g.totalEx)} benar • Akurasi ${acc}%</p>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div class="bg-paper border border-hairline rounded-2xl p-4">
          <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight mb-3">Progres Per Kitab</h3>
          <div class="divide-y divide-hairline">${bookRows}</div>
        </div>

        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight flex items-center gap-1.5">
              <i data-lucide="trophy" class="w-4 h-4 text-goldMuted"></i>
              Papan Nilai Peserta
            </h3>
            <button data-action="refresh-leaderboard" ${state.leaderboardLoading ? 'disabled' : ''} class="min-h-[34px] px-3 py-1 rounded-full bg-ivory border border-hairline text-xs font-semibold text-ink hover:border-emeraldDeep">
              ${state.leaderboardLoading ? 'Memuat...' : 'Segarkan'}
            </button>
          </div>
          <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button data-action="set-leaderboard-filter" data-book-id="all" class="shrink-0 min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold border ${
              lbFilter === 'all'
                ? 'bg-emeraldDeep text-white border-emeraldDeep'
                : 'bg-ivory text-inkMuted border-hairline hover:text-ink'
            }">Semua Kitab</button>
            ${(catalog?.books || [])
              .map(
                (b) => `
              <button data-action="set-leaderboard-filter" data-book-id="${escapeHtml(b.book_id)}" class="shrink-0 min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold border ${
                lbFilter === b.book_id
                  ? 'bg-emeraldDeep text-white border-emeraldDeep'
                  : 'bg-ivory text-inkMuted border-hairline hover:text-ink'
              }">${escapeHtml(b.title_id)}</button>
            `
              )
              .join('')}
          </div>
          ${
            state.leaderboardError
              ? `<p class="text-xs text-inkMuted">${escapeHtml(state.leaderboardError)}</p>`
              : lbRows.length === 0
                ? `<p class="text-xs text-inkMuted">${
                    state.leaderboardLoading
                      ? 'Memuat papan nilai peserta...'
                      : 'Belum ada nilai latihan yang tersinkron untuk pilihan ini.'
                  }</p>`
                : `
              <div class="divide-y divide-hairline">
                ${lbRows
                  .map(({ entry, participantKey, correct, answered, score, completedUnits }, idx) => {
                    const isMe = Boolean(entry.isMe || (entry.username && entry.username === state.currentUser?.username));
                    const isExpanded = state.expandedLeaderboardUser === participantKey;
                    const rank = idx + 1;
                    const rankBadgeCls =
                      rank === 1
                        ? 'bg-goldSoft text-goldMuted border-goldMuted/40'
                        : rank === 2
                          ? 'bg-ivory text-ink border-hairline'
                          : rank === 3
                            ? 'bg-ivory text-inkMuted border-hairline'
                            : 'bg-ivory text-inkLight border-hairline';
                    const detailBooks = Object.entries(entry.books || {}).filter(
                      ([bId, bs]) =>
                        (lbFilter === 'all' || bId === lbFilter) && (safeInt(bs.answered) > 0 || safeInt(bs.completedUnits) > 0)
                    );
                    return `
                      <div class="py-2.5 first:pt-0 last:pb-0">
                        <button data-action="toggle-leaderboard-expand" data-participant-key="${escapeHtml(participantKey)}" class="w-full min-h-[42px] text-left flex items-center justify-between gap-2.5">
                          <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 ${rankBadgeCls}">#${rank}</span>
                            <div class="min-w-0">
                              <p class="text-xs font-semibold text-ink truncate">
                                ${escapeHtml(entry.name)}
                                ${
                                  isMe
                                    ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-emeraldSoft text-emeraldDeep text-[10px] font-bold">Anda</span>'
                                    : ''
                                }
                              </p>
                              <p class="text-[11px] text-inkLight truncate">${escapeHtml(entry.classCode)} • ${correct}/${answered} benar • ${completedUnits} unit</p>
                            </div>
                          </div>
                          <div class="text-right shrink-0">
                            <p class="text-xs font-bold text-goldMuted">Nilai ${score}</p>
                            <p class="text-[10px] text-inkLight">${isExpanded ? 'Tutup ▲' : 'Rincian ▼'}</p>
                          </div>
                        </button>
                        ${
                          isExpanded
                            ? `
                          <div class="mt-2 ml-9 rounded-xl bg-ivory border border-hairline p-3 space-y-2">
                            ${
                              detailBooks.length === 0
                                ? `<p class="text-xs text-inkMuted">Belum ada rincian per kitab untuk peserta ini.</p>`
                                : detailBooks
                                    .map(([, bs]) => {
                                      const unitList = Object.values(bs.units || {}).sort(
                                        (a, b) => safeInt(a.unitNumber) - safeInt(b.unitNumber)
                                      );
                                      return `
                                        <div class="space-y-1">
                                          <div class="flex items-center justify-between text-xs">
                                            <span class="font-semibold text-ink truncate pr-2">${escapeHtml(bs.bookTitle)}</span>
                                            <span class="font-bold text-emeraldDeep shrink-0">Nilai ${safeInt(bs.score)} (${safeInt(bs.correct)}/${safeInt(bs.answered)})</span>
                                          </div>
                                          ${
                                            unitList.length > 0
                                              ? `
                                            <div class="flex flex-wrap gap-1">
                                              ${unitList
                                                .map(
                                                  (u) =>
                                                    `<span class="px-2 py-0.5 rounded bg-paper border border-hairline text-[10px] text-inkMuted">Unit ${safeInt(u.unitNumber)}: <strong>${safeInt(u.score)}</strong> (${safeInt(u.correct)}/${safeInt(u.answered)})</span>`
                                                )
                                                .join('')}
                                            </div>
                                          `
                                              : `<p class="text-[11px] text-inkLight">${safeInt(bs.completedUnits)} unit selesai</p>`
                                          }
                                        </div>
                                      `;
                                    })
                                    .join('')
                            }
                          </div>
                        `
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            `
          }
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
          <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight flex items-center gap-1.5">
            <i data-lucide="bookmark" class="w-4 h-4 text-goldMuted"></i>
            <span>Tanda Baca Tersimpan (${safeInt(Object.keys(state.bookmarks).length)})</span>
          </h3>
          ${
            Object.keys(state.bookmarks).length === 0
              ? `<p class="text-xs text-inkMuted leading-relaxed">Belum ada halaman yang ditandai. Ketuk tombol <strong>Tanda Baca</strong> saat membaca kitab untuk menyimpan posisi bacaan Anda.</p>`
              : `
            <div class="divide-y divide-hairline">
              ${Object.entries(state.bookmarks)
                .map(
                  ([bk, it]) => `
                <div class="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-ink truncate">${escapeHtml(it.category)} • Unit ${safeInt(it.unitNumber)} (hlm. ${safeInt(it.bookPage)})</p>
                    <p class="text-[11px] text-inkMuted truncate">${escapeHtml(it.unitTitle)}</p>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button data-action="open-bookmark" data-book-id="${escapeHtml(it.bookId)}" data-unit-id="${escapeHtml(it.unitId)}" data-page-idx="${safeInt(it.pageIdx)}" class="min-h-[34px] px-2.5 py-1 rounded-lg bg-emeraldSoft text-emeraldDeep text-xs font-semibold">Lanjut →</button>
                    <button data-action="remove-bookmark" data-key="${escapeHtml(bk)}" class="min-h-[34px] px-2.5 py-1 rounded-lg bg-ivory border border-hairline text-[11px] text-inkMuted hover:text-[#B91C1C]">Hapus</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          `
          }
        </div>

        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight flex items-center gap-1.5">
              <i data-lucide="flag" class="w-4 h-4 text-[#B91C1C]"></i>
              <span>Soal Ditandai (${safeInt(Object.keys(state.flaggedQuestions).length)})</span>
            </h3>
            ${
              Object.keys(state.flaggedQuestions).length > 0
                ? `
              <button data-action="copy-flagged-report" class="min-h-[34px] px-3 py-1 rounded-full bg-emeraldSoft text-emeraldDeep text-xs font-semibold">
                ${state.copiedReport ? 'Tersalin!' : 'Salin Laporan'}
              </button>
            `
                : ''
            }
          </div>
          ${
            Object.keys(state.flaggedQuestions).length === 0
              ? `<p class="text-xs text-inkMuted leading-relaxed">Belum ada soal yang ditandai. Ketuk tombol <strong>Tandai</strong> di pojok kanan atas soal jika menemukan kekeliruan.</p>`
              : `
            <div class="divide-y divide-hairline">
              ${Object.entries(state.flaggedQuestions)
                .map(([fk, it]) => {
                  const bm = catalog?.books.find((b) => b.book_id === it.bookId);
                  const u = state.booksData[it.bookId]?.units[it.unitId];
                  return `
                    <div class="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-semibold text-ink truncate">${escapeHtml(bm ? bm.category : '')} • ${
                    u ? 'Unit ' + safeInt(u.unit_number) : escapeHtml(it.unitId)
                  } • Soal #${safeInt(it.exIdx) + 1}</span>
                        <button data-action="remove-question-flag" data-key="${escapeHtml(fk)}" class="min-h-[32px] px-2.5 py-0.5 rounded-lg bg-ivory border border-hairline text-[11px] text-inkMuted hover:text-[#B91C1C]">Hapus</button>
                      </div>
                      <p class="text-xs text-[#B91C1C] font-medium">${escapeHtml(it.reason)}${
                    it.note ? ' — ' + escapeHtml(it.note) : ''
                  }</p>
                      <button data-action="jump-to-flagged-question" data-book-id="${escapeHtml(it.bookId)}" data-unit-id="${escapeHtml(it.unitId)}" class="min-h-[34px] px-3 py-1 rounded-lg bg-emeraldSoft text-emeraldDeep text-xs font-semibold">Buka Soal →</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `
          }
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <i data-lucide="headphones" class="w-4 h-4 text-emeraldDeep shrink-0"></i>
              <div class="min-w-0">
                <p class="text-xs sm:text-sm font-bold text-ink">Cache Audio Ringkasan Offline</p>
                <p class="text-[11px] text-inkLight leading-snug">
                  ${
                    state.audioCacheCount > 0
                      ? `${safeInt(state.audioCacheCount)} audio tersimpan (${escapeHtml(formatBytes(state.audioCacheBytes))}) • Siap diputar tanpa internet`
                      : 'Belum ada audio tersimpan offline. Audio otomatis disimpan setelah diputar.'
                  }
                </p>
              </div>
            </div>
            ${
              state.audioCacheCount > 0
                ? `
              <button data-action="clear-audio-cache" class="shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl bg-ivory border border-hairline text-xs font-semibold text-[#B91C1C] hover:border-[#B91C1C]/40 flex items-center gap-1.5">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                <span>Hapus Cache</span>
              </button>
            `
                : ''
            }
          </div>
        </div>

        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <i data-lucide="refresh-cw" class="w-4 h-4 text-emeraldDeep ${
                state.updateStatus === 'checking' || state.updateStatus === 'updating' ? 'animate-spin' : ''
              }"></i>
              <div>
                <p class="text-xs sm:text-sm font-bold text-ink">Auto-Update Aplikasi</p>
                <p class="text-[11px] text-inkLight">Versi terpasang: <strong>v${escapeHtml(state.appVersion)}</strong> • Katalog library.json</p>
              </div>
            </div>
            <button data-action="toggle-auto-update" aria-label="Toggle auto-update" class="w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              state.autoUpdateEnabled ? 'bg-emeraldDeep' : 'bg-hairline'
            }" title="Aktifkan/nonaktifkan Auto-Update">
              <span class="block w-5 h-5 rounded-full bg-white transition-transform ${
                state.autoUpdateEnabled ? 'translate-x-5' : 'translate-x-0'
              }"></span>
            </button>
          </div>

          ${
            state.updateStatus === 'updating'
              ? `
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs text-inkMuted">
                <span>Mengunduh &amp; memasang pembaruan v${escapeHtml(remoteVer)}...</span>
                <span class="font-semibold text-emeraldDeep">${updatePct}%</span>
              </div>
              <div class="w-full h-1.5 bg-ivory rounded-full overflow-hidden border border-hairline">
                <div class="h-full bg-emeraldDeep rounded-full transition-all" style="width: ${updatePct}%"></div>
              </div>
            </div>
          `
              : state.updateStatus === 'available'
                ? `
            <div class="rounded-xl p-3 bg-goldSoft/60 border border-goldMuted/30 space-y-2">
              <p class="text-xs font-bold text-ink">Pembaruan v${escapeHtml(remoteVer)} siap dipasang</p>
              <p class="text-[11px] text-inkMuted leading-snug">${escapeHtml(
                state.updateMessage ||
                  'Pembaruan mencakup sinkronisasi otomatis katalog kitab, perbaikan cache offline, dan peningkatan kinerja pembaca.'
              )}</p>
              <button data-action="run-app-update" class="w-full min-h-[40px] py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold">Perbarui Sekarang ke v${escapeHtml(remoteVer)}</button>
            </div>
          `
                : `
            <div class="flex items-center justify-between gap-2 pt-1">
              <span class="text-xs text-inkMuted">
                ${
                  state.updateStatus === 'checking'
                    ? 'Memeriksa pembaruan di server...'
                    : state.updateStatus === 'uptodate'
                      ? `Aplikasi &amp; katalog sudah versi terbaru (v${escapeHtml(state.appVersion)}).`
                      : state.updateStatus === 'error'
                        ? escapeHtml(state.updateMessage || 'Gagal memeriksa pembaruan.')
                        : state.autoUpdateEnabled
                          ? 'Pembaruan otomatis aktif saat aplikasi dibuka.'
                          : 'Pembaruan otomatis dimatikan.'
                }
              </span>
              <button data-action="check-app-update" ${state.updateStatus === 'checking' ? 'disabled' : ''} class="shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-ivory border border-hairline text-xs font-semibold text-ink hover:border-emeraldDeep">
                ${state.updateStatus === 'checking' ? 'Mengecek...' : 'Cek Update'}
              </button>
            </div>
          `
          }
        </div>
      </div>

      <div class="bg-paper border border-hairline rounded-2xl p-4">
        ${
          !state.confirmReset
            ? `<button data-action="set-confirm-reset" data-confirm="true" class="w-full min-h-[42px] py-2.5 rounded-xl border border-hairline text-xs font-semibold text-inkMuted hover:text-[#B91C1C]">Reset Semua Progres Belajar</button>`
            : `
          <p class="text-xs sm:text-sm text-ink font-medium mb-3 text-center">Hapus semua progres bacaan dan skor latihan seluruh kitab?</p>
          <div class="flex gap-2.5 max-w-md mx-auto">
            <button data-action="set-confirm-reset" data-confirm="false" class="flex-1 min-h-[42px] py-2 rounded-xl border border-hairline text-xs font-semibold text-ink">Batal</button>
            <button data-action="reset-all-progress" class="flex-1 min-h-[42px] py-2 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold">Ya, Reset</button>
          </div>
        `
        }
      </div>

      <p class="text-[11px] text-center text-inkLight pt-1">Mudzakaroh Maktabah Imam Syatiby • Versi <strong>v${escapeHtml(state.appVersion)}</strong></p>
    </div>
  `;
}
