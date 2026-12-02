import { state } from '../state/store';
import { escapeHtml } from '../utils/formatters';
import { themeSwitcherHtml } from './shared';

export function renderLoginScreen(): string {
  const isStudent = state.loginTab === 'student';
  const isRegister = state.studentAuthMode === 'register';
  const totalBooks = state.catalog?.books.length || 0;
  const totalUnits = (state.catalog?.books || []).reduce((acc, b) => acc + (b.stats.total_units || 0), 0);
  const totalEx = (state.catalog?.books || []).reduce((acc, b) => acc + (b.stats.total_exercises || 0), 0);

  return `
    <div class="min-h-full flex flex-col justify-between p-5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold uppercase tracking-wider text-goldMuted">${
          isStudent && isRegister ? 'Pendaftaran Pelajar' : 'Portal Masuk'
        }</span>
        ${themeSwitcherHtml()}
      </div>

      <div class="my-auto py-4 space-y-4">
        <div class="text-center space-y-1.5">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-emeraldSoft border border-emeraldDeep/20 flex items-center justify-center text-emeraldDeep">
            <i data-lucide="book-open-check" class="w-6 h-6"></i>
          </div>
          <h1 class="text-lg font-bold text-ink leading-tight">Mudzakaroh Maktabah Imam Syatiby</h1>
          <p class="font-arabic text-sm text-goldMuted font-semibold" dir="rtl">مذاكرة مكتبة الإمام الشاطبي</p>
          <p class="text-xs text-inkMuted">${
            isStudent && isRegister
              ? 'Buat akun pelajar baru untuk menyimpan progres belajar Anda.'
              : 'Masuk untuk menyimpan progres bacaan &amp; nilai latihan Anda.'
          }</p>
        </div>

        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3.5">
          <div class="grid grid-cols-2 gap-1 bg-ivory border border-hairline rounded-xl p-1">
            <button onclick="setLoginTab('student')" class="py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              isStudent ? 'bg-emeraldDeep text-white' : 'text-inkMuted'
            }">
              <i data-lucide="graduation-cap" class="w-3.5 h-3.5"></i>
              <span>Pelajar</span>
            </button>
            <button onclick="setLoginTab('admin')" class="py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              !isStudent ? 'bg-emeraldDeep text-white' : 'text-inkMuted'
            }">
              <i data-lucide="shield" class="w-3.5 h-3.5"></i>
              <span>Super Admin</span>
            </button>
          </div>

          ${
            isStudent
              ? !isRegister
                ? `
            <div class="space-y-3">
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Username / Email</label>
                <input type="text" value="${escapeHtml(state.loginUsername)}" oninput="updateAuthField('loginUsername', this.value)" onkeydown="if(event.key==='Enter')submitStudentLogin(false)" placeholder="Contoh: ahmad" class="w-full px-3 py-2.5 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Kata Sandi</label>
                <input type="password" value="${escapeHtml(state.loginPassword)}" oninput="updateAuthField('loginPassword', this.value)" onkeydown="if(event.key==='Enter')submitStudentLogin(false)" placeholder="Masukkan kata sandi..." class="w-full px-3 py-2.5 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              ${state.loginError ? `<p class="text-[11px] text-[#B91C1C] font-medium leading-snug">${escapeHtml(state.loginError)}</p>` : ''}
              <button onclick="submitStudentLogin(false)" ${state.authLoading ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover flex items-center justify-center gap-1.5 ${state.authLoading ? 'opacity-70' : ''}">
                <i data-lucide="log-in" class="w-4 h-4"></i>
                <span>${state.authLoading ? 'Menghubungkan...' : 'Masuk sebagai Pelajar'}</span>
              </button>
              <button onclick="setStudentAuthMode('register')" class="w-full py-2.5 px-4 rounded-xl bg-goldSoft border border-goldMuted/40 text-ink text-xs font-semibold flex items-center justify-center gap-1.5">
                <i data-lucide="user-plus" class="w-4 h-4 text-goldMuted"></i>
                <span>Daftar Akun Pelajar Baru</span>
              </button>
              <button onclick="submitStudentLogin(true)" class="w-full py-1.5 px-3 rounded-xl text-[11px] font-medium text-inkMuted hover:text-ink underline">
                Coba Cepat dengan Akun Demo (ahmad / 1234)
              </button>
            </div>
          `
                : `
            <div class="space-y-2.5">
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Nama Lengkap</label>
                <input type="text" value="${escapeHtml(state.regName)}" oninput="updateAuthField('regName', this.value)" placeholder="Contoh: Fatimah Azzahra" class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Username / Email</label>
                <input type="text" value="${escapeHtml(state.regUsername)}" oninput="updateAuthField('regUsername', this.value)" placeholder="Contoh: fatimah" class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Kelas / Halaqah (Opsional)</label>
                <input type="text" value="${escapeHtml(state.regClass)}" oninput="updateAuthField('regClass', this.value)" placeholder="Contoh: Halaqah Aqidah-02" class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Buat Kata Sandi (Min. 4 karakter)</label>
                <input type="password" value="${escapeHtml(state.regPassword)}" oninput="updateAuthField('regPassword', this.value)" onkeydown="if(event.key==='Enter')submitStudentRegister()" placeholder="Minimal 4 karakter..." class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              ${state.loginError ? `<p class="text-[11px] text-[#B91C1C] font-medium leading-snug">${escapeHtml(state.loginError)}</p>` : ''}
              <button onclick="submitStudentRegister()" ${state.authLoading ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover flex items-center justify-center gap-1.5 ${state.authLoading ? 'opacity-70' : ''}">
                <i data-lucide="user-plus" class="w-4 h-4"></i>
                <span>${state.authLoading ? 'Mendaftarkan...' : 'Daftar &amp; Masuk'}</span>
              </button>
              <button onclick="setStudentAuthMode('login')" class="w-full py-2 px-3 rounded-xl bg-ivory border border-hairline text-[11px] font-medium text-inkMuted hover:text-ink">
                Sudah punya akun? Kembali ke Masuk
              </button>
            </div>
          `
              : `
            <div class="space-y-3">
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">PIN Super Admin (Demo: 1443)</label>
                <input type="password" inputmode="numeric" value="${escapeHtml(state.adminPinInput)}" oninput="updateAuthField('adminPinInput', this.value)" onkeydown="if(event.key==='Enter')submitAdminPanelLogin()" placeholder="Masukkan PIN 1443..." class="w-full px-3 py-2.5 rounded-xl border border-hairline text-sm tracking-widest focus:outline-none" />
              </div>
              ${state.loginError ? `<p class="text-[11px] text-[#B91C1C] font-medium">${escapeHtml(state.loginError)}</p>` : ''}
              <button onclick="submitAdminPanelLogin()" class="w-full py-2.5 px-4 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover flex items-center justify-center gap-1.5">
                <i data-lucide="shield-check" class="w-4 h-4"></i>
                <span>Masuk Super Admin</span>
              </button>
            </div>
          `
          }
        </div>
      </div>

      <p class="text-[10px] text-center text-inkLight">Versi <strong>v${escapeHtml(state.appVersion)}</strong> • ${totalBooks} Kitab • ${totalUnits} Unit • ${totalEx} Soal</p>
    </div>
  `;
}
