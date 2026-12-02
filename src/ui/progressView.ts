import { getAllBooksStats, getBookStats, state } from '../state/store';
import { escapeHtml } from '../utils/formatters';

export function renderProgress(): string {
  const catalog = state.catalog;
  const g = getAllBooksStats();
  const readPct = Math.round((g.completed / Math.max(1, g.totalUnits)) * 100);
  const acc = g.answered > 0 ? Math.round((g.correct / g.answered) * 100) : 0;

  const bookRows = (catalog?.books || [])
    .map((b) => {
      const s = getBookStats(b.book_id);
      const pct = Math.round((s.completed / Math.max(1, s.totalUnits)) * 100);
      const isDl = state.downloadedBooks.has(b.book_id);
      return `
        <div class="py-3 first:pt-0 last:pb-0">
          <div class="flex items-center justify-between text-xs mb-1">
            <span class="font-semibold text-ink truncate pr-2">${escapeHtml(b.title_id)}</span>
            <span class="text-emeraldDeep font-semibold shrink-0">${s.completed}/${s.totalUnits}</span>
          </div>
          <div class="w-full h-1.5 bg-ivory rounded-full overflow-hidden border border-hairline">
            <div class="h-full bg-emeraldDeep rounded-full" style="width: ${pct}%"></div>
          </div>
          <div class="flex items-center justify-between text-[10px] text-inkLight mt-1">
            <span>${escapeHtml(b.category)} • Latihan: ${s.correct}/${s.totalEx} benar</span>
            <div class="flex items-center gap-2.5">
              ${
                isDl
                  ? `<button onclick="removeOfflineBook('${b.book_id}')" class="text-inkLight hover:text-[#B91C1C]">Hapus Cache</button>`
                  : ''
              }
              <button onclick="openBook('${b.book_id}')" class="text-emeraldDeep font-semibold hover:underline">${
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

  return `
    <div class="p-4 space-y-3">
      <div class="bg-paper border border-hairline rounded-2xl p-3.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <i data-lucide="${state.isSuperAdmin ? 'shield-check' : state.currentUser?.canAdmin ? 'shield' : 'graduation-cap'}" class="w-4 h-4 ${state.isSuperAdmin || state.currentUser?.canAdmin ? 'text-goldMuted' : 'text-emeraldDeep'}"></i>
            <div>
              <p class="text-xs font-bold text-ink">${escapeHtml(state.currentUser ? state.currentUser.name : 'Pelajar')} ${
    state.isSuperAdmin
      ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-goldSoft text-goldMuted text-[9px] font-bold">SUPER ADMIN</span>'
      : ''
  }</p>
              <p class="text-[10px] text-inkLight">${escapeHtml(state.currentUser ? state.currentUser.classCode : 'Pelajar')}${
    state.isSuperAdmin
      ? ` • ${state.lockedBooks.size} kitab, ${state.lockedMaterials.size} materi, ${state.lockedQuizzes.size} soal dikunci`
      : ''
  }</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            ${
              state.isSuperAdmin
                ? `<button onclick="logoutSuperAdmin()" class="px-2.5 py-1 rounded-full bg-ivory border border-hairline text-[10px] font-semibold text-ink">Mode Santri</button>`
                : state.currentUser?.canAdmin
                  ? `<button onclick="openAdminModal()" class="px-2.5 py-1 rounded-full bg-emeraldDeep text-white text-[10px] font-semibold">Super Admin</button>`
                  : ''
            }
            <button onclick="logoutAccount()" class="px-2.5 py-1 rounded-full bg-ivory border border-hairline text-[10px] font-semibold text-[#B91C1C]">Keluar</button>
          </div>
        </div>
        <div class="pt-2 border-t border-hairline/70 flex items-center justify-between gap-2">
          <span class="text-[10px] flex items-center gap-1 ${
            state.syncStatus === 'synced'
              ? 'text-emeraldDeep font-medium'
              : state.syncStatus === 'error'
                ? 'text-[#B91C1C]'
                : 'text-inkLight'
          }">
            <i data-lucide="${state.syncStatus === 'synced' ? 'check-circle-2' : 'refresh-cw'}" class="w-3 h-3 ${
    state.syncStatus === 'syncing' ? 'animate-spin' : ''
  }"></i>
            <span>${escapeHtml(syncLabel)}</span>
          </span>
          <button onclick="syncNow()" ${state.syncStatus === 'syncing' ? 'disabled' : ''} class="shrink-0 px-2.5 py-0.5 rounded-full bg-ivory border border-hairline text-[10px] font-semibold text-ink hover:border-emeraldDeep">
            ${state.syncStatus === 'syncing' ? 'Menyimpan...' : 'Sinkronkan'}
          </button>
        </div>
        ${
          state.isSuperAdmin
            ? `
          <button onclick="copyAccessConfig()" class="w-full py-1.5 px-3 rounded-xl bg-goldSoft border border-goldMuted/30 text-[11px] font-semibold text-ink">
            ${state.copiedAccessConfig ? 'Konfigurasi Kunci Tersalin (JSON)!' : 'Salin Konfigurasi Kunci (access_config.json)'}
          </button>
        `
            : ''
        }
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div class="bg-paper border border-hairline rounded-2xl p-3.5">
          <p class="text-[10px] uppercase tracking-wider font-semibold text-inkLight">Total Unit Selesai</p>
          <p class="text-xl font-bold text-emeraldDeep mt-1">${g.completed}<span class="text-xs font-normal text-inkLight"> / ${g.totalUnits}</span></p>
          <p class="text-[11px] text-inkMuted mt-0.5">${readPct}% selesai</p>
        </div>
        <div class="bg-paper border border-hairline rounded-2xl p-3.5">
          <p class="text-[10px] uppercase tracking-wider font-semibold text-inkLight">Total Latihan Arab</p>
          <p class="text-xl font-bold text-goldMuted mt-1">${g.correct}<span class="text-xs font-normal text-inkLight"> / ${g.totalEx}</span></p>
          <p class="text-[11px] text-inkMuted mt-0.5">Akurasi ${acc}%</p>
        </div>
      </div>

      <div class="bg-paper border border-hairline rounded-2xl p-4">
        <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight mb-3">Progres Per Kitab</h3>
        <div class="divide-y divide-hairline">${bookRows}</div>
      </div>

      <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
        <h3 class="text-xs font-bold uppercase tracking-wider text-inkLight flex items-center gap-1.5">
          <i data-lucide="bookmark" class="w-3.5 h-3.5 text-goldMuted"></i>
          <span>Tanda Baca Tersimpan (${Object.keys(state.bookmarks).length})</span>
        </h3>
        ${
          Object.keys(state.bookmarks).length === 0
            ? `<p class="text-xs text-inkMuted">Belum ada halaman yang ditandai. Ketuk tombol <strong>Tanda Baca</strong> saat membaca kitab untuk menyimpan posisi bacaan Anda.</p>`
            : `
          <div class="divide-y divide-hairline">
            ${Object.entries(state.bookmarks)
              .map(
                ([bk, it]) => `
              <div class="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs font-semibold text-ink truncate">${escapeHtml(it.category)} • Unit ${it.unitNumber} (hlm. ${it.bookPage})</p>
                  <p class="text-[11px] text-inkMuted truncate">${escapeHtml(it.unitTitle)}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button onclick="openBookmark('${it.bookId}', '${it.unitId}', ${it.pageIdx})" class="text-[11px] font-semibold text-emeraldDeep hover:underline">Lanjut →</button>
                  <button onclick="removeBookmark('${bk}')" class="text-[10px] text-inkLight hover:text-[#B91C1C]">Hapus</button>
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
            <i data-lucide="flag" class="w-3.5 h-3.5 text-[#B91C1C]"></i>
            <span>Soal Ditandai (${Object.keys(state.flaggedQuestions).length})</span>
          </h3>
          ${
            Object.keys(state.flaggedQuestions).length > 0
              ? `
            <button onclick="copyFlaggedReport()" class="px-2.5 py-1 rounded-full bg-emeraldSoft text-emeraldDeep text-[10px] font-semibold">
              ${state.copiedReport ? 'Tersalin!' : 'Salin Laporan'}
            </button>
          `
              : ''
          }
        </div>
        ${
          Object.keys(state.flaggedQuestions).length === 0
            ? `<p class="text-xs text-inkMuted">Belum ada soal yang ditandai. Ketuk tombol <strong>Tandai</strong> di pojok kanan atas soal jika menemukan kekeliruan.</p>`
            : `
          <div class="divide-y divide-hairline">
            ${Object.entries(state.flaggedQuestions)
              .map(([fk, it]) => {
                const bm = catalog?.books.find((b) => b.book_id === it.bookId);
                const u = state.booksData[it.bookId]?.units[it.unitId];
                return `
                  <div class="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div class="flex items-center justify-between gap-2 text-[11px]">
                      <span class="font-semibold text-ink truncate">${escapeHtml(bm ? bm.category : '')} • ${
                  u ? 'Unit ' + u.unit_number : it.unitId
                } • Soal #${it.exIdx + 1}</span>
                      <button onclick="removeQuestionFlag('${fk}')" class="text-[10px] text-inkLight hover:text-[#B91C1C]">Hapus</button>
                    </div>
                    <p class="text-xs text-[#B91C1C] font-medium">${escapeHtml(it.reason)}${
                  it.note ? ' — ' + escapeHtml(it.note) : ''
                }</p>
                    <button onclick="jumpToFlaggedQuestion('${it.bookId}', '${it.unitId}')" class="text-[11px] font-semibold text-emeraldDeep hover:underline">Buka Soal →</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
        }
      </div>

      <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <i data-lucide="refresh-cw" class="w-4 h-4 text-emeraldDeep ${
              state.updateStatus === 'checking' || state.updateStatus === 'updating' ? 'animate-spin' : ''
            }"></i>
            <div>
              <p class="text-xs font-bold text-ink">Auto-Update Aplikasi</p>
              <p class="text-[10px] text-inkLight">Versi terpasang: <strong>v${escapeHtml(state.appVersion)}</strong> • Katalog library.json</p>
            </div>
          </div>
          <button onclick="toggleAutoUpdate()" class="w-10 h-5 rounded-full transition-colors p-0.5 ${
            state.autoUpdateEnabled ? 'bg-emeraldDeep' : 'bg-hairline'
          }" title="Aktifkan/nonaktifkan Auto-Update">
            <span class="block w-4 h-4 rounded-full bg-white transition-transform ${
              state.autoUpdateEnabled ? 'translate-x-5' : 'translate-x-0'
            }"></span>
          </button>
        </div>

        ${
          state.updateStatus === 'updating'
            ? `
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] text-inkMuted">
              <span>Mengunduh &amp; memasang pembaruan v${escapeHtml(remoteVer)}...</span>
              <span class="font-semibold text-emeraldDeep">${state.updateProgress}%</span>
            </div>
            <div class="w-full h-1.5 bg-ivory rounded-full overflow-hidden border border-hairline">
              <div class="h-full bg-emeraldDeep rounded-full transition-all" style="width: ${state.updateProgress}%"></div>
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
            <button onclick="runAppUpdate()" class="w-full py-2 rounded-xl bg-emeraldDeep text-white text-xs font-semibold">Perbarui Sekarang ke v${escapeHtml(remoteVer)}</button>
          </div>
        `
              : `
          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="text-[11px] text-inkMuted">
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
            <button onclick="checkAppUpdate(false)" ${state.updateStatus === 'checking' ? 'disabled' : ''} class="shrink-0 px-3 py-1.5 rounded-xl bg-ivory border border-hairline text-[11px] font-semibold text-ink hover:border-emeraldDeep">
              ${state.updateStatus === 'checking' ? 'Mengecek...' : 'Cek Update'}
            </button>
          </div>
        `
        }
      </div>

      <div class="bg-paper border border-hairline rounded-2xl p-4">
        ${
          !state.confirmReset
            ? `<button onclick="setConfirmReset(true)" class="w-full py-2 rounded-xl border border-hairline text-xs font-medium text-inkMuted hover:text-[#B91C1C]">Reset Semua Progres Belajar</button>`
            : `
          <p class="text-xs text-ink font-medium mb-2.5 text-center">Hapus semua progres bacaan dan skor latihan seluruh kitab?</p>
          <div class="flex gap-2">
            <button onclick="setConfirmReset(false)" class="flex-1 py-2 rounded-xl border border-hairline text-xs font-medium text-ink">Batal</button>
            <button onclick="resetAllProgress()" class="flex-1 py-2 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold">Ya, Reset</button>
          </div>
        `
        }
      </div>

      <p class="text-[10px] text-center text-inkLight pt-1">Mudzakaroh Maktabah Imam Syatiby • Versi <strong>v${escapeHtml(state.appVersion)}</strong></p>
    </div>
  `;
}
