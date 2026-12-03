import { state } from '../state/store';
import { escapeHtml, safeInt } from '../utils/formatters';
import { themeSwitcherHtml } from './shared';

export function renderLoginScreen(): string {
  const isStudent = state.loginTab === 'student';
  const isRegister = state.studentAuthMode === 'register';
  const totalBooks = safeInt(state.catalog?.books.length);
  const totalUnits = (state.catalog?.books || []).reduce((acc, b) => acc + safeInt(b.stats.total_units), 0);
  const totalEx = (state.catalog?.books || []).reduce((acc, b) => acc + safeInt(b.stats.total_exercises), 0);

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
          <img src="./icons/icon.svg" alt="Logo Mudzakaroh Maktabah Imam Syatiby" class="w-16 h-16 mx-auto rounded-2xl shadow-sm" />
          <h1 class="text-lg font-bold text-ink leading-tight">Mudzakaroh Maktabah Imam Syatiby</h1>
          <p class="font-arabic text-sm text-goldMuted font-semibold" dir="rtl">مذاكرة مكتبة الإمام الشاطبي</p>
          <p class="text-xs text-inkMuted">${
            isStudent && isRegister
              ? 'Buat akun pelajar baru untuk menyimpan progres belajar Anda (wajib online).'
              : 'Masuk untuk menyimpan progres bacaan &amp; nilai latihan Anda (wajib online).'
          }</p>
        </div>

        <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3.5">
          <div class="grid grid-cols-2 gap-1 bg-ivory border border-hairline rounded-xl p-1">
            <button data-action="set-login-tab" data-tab="student" class="py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              isStudent ? 'bg-emeraldDeep text-white' : 'text-inkMuted'
            }">
              <i data-lucide="graduation-cap" class="w-3.5 h-3.5"></i>
              <span>Pelajar</span>
            </button>
            <button data-action="set-login-tab" data-tab="admin" class="py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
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
                <input type="text" value="${escapeHtml(state.loginUsername)}" data-input-action="auth-field" data-field="loginUsername" data-enter-action="submit-student-login" placeholder="Masukkan username atau email..." class="w-full px-3 py-2.5 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Kata Sandi</label>
                <input type="password" value="${escapeHtml(state.loginPassword)}" data-input-action="auth-field" data-field="loginPassword" data-enter-action="submit-student-login" placeholder="Masukkan kata sandi..." class="w-full px-3 py-2.5 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              ${state.loginError ? `<p class="text-[11px] text-[#B91C1C] font-medium leading-snug">${escapeHtml(state.loginError)}</p>` : ''}
              <button data-action="submit-student-login" ${state.authLoading ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover flex items-center justify-center gap-1.5 ${state.authLoading ? 'opacity-70' : ''}">
                <i data-lucide="log-in" class="w-4 h-4"></i>
                <span>${state.authLoading ? 'Menghubungkan...' : 'Masuk sebagai Pelajar'}</span>
              </button>
              <button data-action="set-student-auth-mode" data-mode="register" class="w-full py-2.5 px-4 rounded-xl bg-goldSoft border border-goldMuted/40 text-ink text-xs font-semibold flex items-center justify-center gap-1.5">
                <i data-lucide="user-plus" class="w-4 h-4 text-goldMuted"></i>
                <span>Daftar Akun Pelajar Baru</span>
              </button>
            </div>
          `
                : `
            <div class="space-y-2.5">
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Nama Lengkap</label>
                <input type="text" value="${escapeHtml(state.regName)}" data-input-action="auth-field" data-field="regName" placeholder="Contoh: Fatimah Azzahra" class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Username / Email</label>
                <input type="text" value="${escapeHtml(state.regUsername)}" data-input-action="auth-field" data-field="regUsername" placeholder="Contoh: fatimah" class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Kelas / Halaqah (Opsional)</label>
                <input type="text" value="${escapeHtml(state.regClass)}" data-input-action="auth-field" data-field="regClass" placeholder="Contoh: Halaqah Aqidah-02" class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">Buat Kata Sandi (Min. 8 karakter)</label>
                <input type="password" value="${escapeHtml(state.regPassword)}" data-input-action="auth-field" data-field="regPassword" data-enter-action="submit-student-register" placeholder="Minimal 8 karakter..." class="w-full px-3 py-2 rounded-xl border border-hairline text-xs focus:outline-none" />
              </div>
              ${state.loginError ? `<p class="text-[11px] text-[#B91C1C] font-medium leading-snug">${escapeHtml(state.loginError)}</p>` : ''}
              <button data-action="submit-student-register" ${state.authLoading ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover flex items-center justify-center gap-1.5 ${state.authLoading ? 'opacity-70' : ''}">
                <i data-lucide="user-plus" class="w-4 h-4"></i>
                <span>${state.authLoading ? 'Mendaftarkan...' : 'Daftar &amp; Masuk'}</span>
              </button>
              <button data-action="set-student-auth-mode" data-mode="login" class="w-full py-2 px-3 rounded-xl bg-ivory border border-hairline text-[11px] font-medium text-inkMuted hover:text-ink">
                Sudah punya akun? Kembali ke Masuk
              </button>
            </div>
          `
              : `
            <div class="space-y-3">
              <div>
                <label class="block text-[10px] font-semibold uppercase tracking-wider text-inkLight mb-1">PIN / Kata Sandi Super Admin</label>
                <input type="password" value="${escapeHtml(state.adminPinInput)}" data-input-action="auth-field" data-field="adminPinInput" data-enter-action="submit-admin-panel-login" placeholder="Masukkan sandi Super Admin..." class="w-full px-3 py-2.5 rounded-xl border border-hairline text-sm tracking-widest focus:outline-none" />
              </div>
              ${state.loginError ? `<p class="text-[11px] text-[#B91C1C] font-medium">${escapeHtml(state.loginError)}</p>` : ''}
              <button data-action="submit-admin-panel-login" ${state.authLoading ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover flex items-center justify-center gap-1.5 ${state.authLoading ? 'opacity-70' : ''}">
                <i data-lucide="shield-check" class="w-4 h-4"></i>
                <span>${state.authLoading ? 'Memeriksa...' : 'Masuk Super Admin'}</span>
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
