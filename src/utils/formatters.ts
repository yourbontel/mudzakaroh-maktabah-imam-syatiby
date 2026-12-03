const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د'];

export function toArabicDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);
}

export function safeInt(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function isSafeId(val: unknown, maxLen = 120): val is string {
  return typeof val === 'string' && val.length > 0 && val.length <= maxLen && /^[a-zA-Z0-9_.:@-]+$/.test(val);
}

export function escapeHtml(s: unknown): string {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatArabicKitab(text: string, showHarakat: boolean): string {
  if (!text || !text.trim()) {
    return '<p class="text-xs italic opacity-60 py-6 text-center" dir="ltr">Halaman pemisah kitab (kosong pada cetakan asli).</p>';
  }
  const parts = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const bodyHtml: string[] = [];
  const footHtml: string[] = [];

  parts.forEach((raw, idx) => {
    const isFoot = /^\([٠-٩0-9]+\)/.test(raw);
    let processed = raw;
    if (!showHarakat) {
      // Strip Arabic tashkil/harakat outside Qur'anic verses ﴿...﴾ for kitab gundul practice
      processed = processed
        .split(/(﴿[^﴾]+﴾)/g)
        .map((seg) => (seg.startsWith('﴿') ? seg : seg.replace(/[\u064B-\u065F\u0670]/g, '')))
        .join('');
    }
    const safe = escapeHtml(processed).replace(/(﴿[^﴾]+﴾)/g, '<span class="reader-quran">$1</span>');
    if (isFoot) {
      footHtml.push(`<p class="mb-1.5 last:mb-0">${safe}</p>`);
    } else {
      const isShortHeading =
        raw.length <= 64 &&
        !/[.؟!]$/.test(raw) &&
        (raw.endsWith(':') ||
          idx === 0 ||
          /^(المقدمة|التمهيد|الباب|الفصل|المبحث|المطلب|الفرع|تعريف|أقسام|شروط|أنواع|خاتمة|أهم النتائج|النوع|الدليل|الاتجاه|أولاً|ثانياً)/.test(
            raw
          ));
      if (isShortHeading) {
        bodyHtml.push(`<h3 class="reader-heading text-[1.06em] mt-4 first:mt-0 mb-2 leading-snug">${safe}</h3>`);
      } else {
        bodyHtml.push(`<p class="mb-4 last:mb-0">${safe}</p>`);
      }
    }
  });

  let out = bodyHtml.join('');
  if (footHtml.length) {
    out += `<div class="reader-footnote mt-5 pt-3 border-t text-[0.76em] leading-[1.85]">${footHtml.join('')}</div>`;
  }
  return out;
}

export function formatIndonesianKitab(text: string): string {
  if (!text || !text.trim()) {
    return '<p class="text-xs italic opacity-60 py-4 text-center">Halaman pemisah kitab (kosong pada cetakan asli).</p>';
  }
  const parts = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts
    .map((raw, idx) => {
      const safe = escapeHtml(raw);
      const isHeading = raw.length <= 76 && !/[.?!]$/.test(raw) && (raw.endsWith(':') || idx === 0);
      if (isHeading) {
        return `<h4 class="reader-heading text-[15px] mt-4 first:mt-0 mb-1.5 leading-snug">${safe}</h4>`;
      }
      return `<p class="mb-3.5 last:mb-0">${safe}</p>`;
    })
    .join('');
}
