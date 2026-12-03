import { state } from '../state/store';
import type { ReaderTheme } from '../types/library';
import { escapeHtml } from '../utils/formatters';

export function themeSwitcherHtml(): string {
  const opts: { id: ReaderTheme; label: string }[] = [
    { id: 'light', label: 'Terang' },
    { id: 'cream', label: 'Krem' },
    { id: 'dark', label: 'Gelap' }
  ];
  return `
    <div class="inline-flex items-center bg-paper border border-hairline rounded-full p-0.5 text-[10px] shrink-0">
      ${opts
        .map(
          (o) =>
            `<button data-action="set-reader-theme" data-theme="${escapeHtml(o.id)}" class="px-2 py-0.5 rounded-full font-semibold transition-colors ${
              state.readerTheme === o.id ? 'bg-emeraldDeep text-white' : 'text-inkMuted hover:text-ink'
            }">${escapeHtml(o.label)}</button>`
        )
        .join('')}
    </div>
  `;
}

export function adminBadgeHtml(): string {
  if (!state.isSuperAdmin) return '';
  return `
    <div class="mb-2 px-2.5 py-1.5 rounded-xl bg-goldSoft border border-goldMuted/40 flex items-center justify-between gap-2 text-[11px]">
      <span class="font-bold text-ink flex items-center gap-1.5">
        <i data-lucide="shield-check" class="w-3.5 h-3.5 text-goldMuted"></i>
        <span>Super Admin • Pelajar</span>
      </span>
      <button data-action="logout-super-admin" class="px-2 py-0.5 rounded-full bg-paper border border-hairline text-[10px] font-semibold text-ink">Keluar (Mode Santri)</button>
    </div>
  `;
}
