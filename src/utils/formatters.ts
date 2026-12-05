import type { KajianMarkerKind, KajianSentenceLang } from '../types/library';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د'];

const SENTENCE_END_CHARS = new Set(['.', '؟', '?', '!']);
const CLOSING_PUNCT = new Set(['"', "'", '”', '’', '»', ')', ']', '}', '﴾']);
const NON_BREAKING_ABBREVS = new Set([
  'dst',
  'dll',
  'dkk',
  'hlm',
  'hal',
  'no',
  'vol',
  'cet',
  'terj',
  'qs',
  'hr',
  'saw',
  'swt',
  'ra',
  'as',
  'rh',
  'prof',
  'dr',
  'kh',
  'ust',
  'إلخ',
  'هـ',
  'ص',
  'ج',
  'ط'
]);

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

export function truncateSnippet(text: string, maxLen = 140): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trimEnd()}…`;
}

export function stripHarakatOutsideQuran(text: string): string {
  // Strip Arabic tashkil/harakat outside Qur'anic verses ﴿...﴾ for kitab gundul practice
  return text
    .split(/(﴿[^﴾]+﴾)/g)
    .map((seg) => (seg.startsWith('﴿') ? seg : seg.replace(/[\u064B-\u065F\u0670]/g, '')))
    .join('');
}

function isAnyDigitChar(ch: string): boolean {
  return (ch >= '0' && ch <= '9') || (ch >= '٠' && ch <= '٩');
}

function extractTokenBeforeDot(line: string, dotIdx: number): string {
  let k = dotIdx - 1;
  while (k >= 0 && !/\s/.test(line[k])) {
    k--;
  }
  const raw = line.slice(k + 1, dotIdx);
  return raw.replace(/^[("'«\[{]+/, '');
}

function shouldIgnorePeriod(line: string, dotIdx: number): boolean {
  if (dotIdx + 1 < line.length && isAnyDigitChar(line[dotIdx + 1])) {
    return true;
  }
  const token = extractTokenBeforeDot(line, dotIdx);
  if (!token) return false;
  if (/^[0-9٠-٩]{1,3}$/.test(token)) return true;
  if (/^[A-Za-z]$/.test(token)) return true;
  if (token.includes('.') && token.length <= 8) return true;
  return NON_BREAKING_ABBREVS.has(token.toLowerCase());
}

/**
 * Memecah satu baris teks menjadi array kalimat secara deterministik
 * (konsisten dengan ArabicFormatter.kt di Native Android).
 */
export function splitLineIntoSentences(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  const sentences: string[] = [];
  let inQuran = false;
  let start = 0;
  let i = 0;

  while (i < trimmed.length) {
    const ch = trimmed[i];
    if (ch === '﴿') {
      inQuran = true;
      i++;
      continue;
    }
    if (ch === '﴾') {
      inQuran = false;
      i++;
      continue;
    }

    if (!inQuran && SENTENCE_END_CHARS.has(ch)) {
      // Jangan memotong pada elipsis (...)
      if (ch === '.' && ((i > 0 && trimmed[i - 1] === '.') || (i + 1 < trimmed.length && trimmed[i + 1] === '.'))) {
        while (i < trimmed.length && trimmed[i] === '.') i++;
        continue;
      }

      if (ch === '.' && shouldIgnorePeriod(trimmed, i)) {
        i++;
        continue;
      }

      let j = i + 1;
      while (j < trimmed.length && CLOSING_PUNCT.has(trimmed[j])) {
        j++;
      }

      if (j < trimmed.length && !/\s/.test(trimmed[j])) {
        i = j;
        continue;
      }

      const piece = trimmed.slice(start, j).trim();
      if (piece) sentences.push(piece);
      while (j < trimmed.length && /\s/.test(trimmed[j])) {
        j++;
      }
      start = j;
      i = j;
      continue;
    }
    i++;
  }

  if (start < trimmed.length) {
    const tail = trimmed.slice(start).trim();
    if (tail) sentences.push(tail);
  }
  return sentences;
}

export interface ParsedSentence {
  index: number;
  rawText: string;
  displayText: string;
}

export interface ParsedKitabLine {
  sentences: ParsedSentence[];
}

export interface ParsedKitabBlock {
  isHeading: boolean;
  isFootnote: boolean;
  lines: ParsedKitabLine[];
}

export interface ParsedKitabPage {
  bodyBlocks: ParsedKitabBlock[];
  footnoteBlocks: ParsedKitabBlock[];
  sentencesByIndex: Map<number, ParsedSentence>;
}

const AR_HEADING_PREFIX_RE =
  /^(المقدمة|التمهيد|الباب|الفصل|المبحث|المطلب|الفرع|تعريف|أقسام|شروط|أنواع|خاتمة|أهم النتائج|النوع|الدليل|الاتجاه|أولاً|ثانياً)/;

export function parseKitabPage(
  text: string,
  lang: KajianSentenceLang,
  showHarakat = true
): ParsedKitabPage {
  const empty: ParsedKitabPage = {
    bodyBlocks: [],
    footnoteBlocks: [],
    sentencesByIndex: new Map()
  };
  if (!text || !text.trim()) return empty;

  const parts = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawBody: Array<{ raw: string; isHeading: boolean }> = [];
  const rawFeet: Array<{ raw: string }> = [];

  parts.forEach((raw, idx) => {
    const isFoot = /^\([٠-٩0-9]+\)/.test(raw);
    if (isFoot) {
      rawFeet.push({ raw });
      return;
    }
    const isHeading =
      lang === 'ar'
        ? raw.length <= 64 &&
          !/[.؟!]$/.test(raw) &&
          (raw.endsWith(':') || idx === 0 || AR_HEADING_PREFIX_RE.test(raw))
        : raw.length <= 76 && !/[.?!]$/.test(raw) && (raw.endsWith(':') || idx === 0);
    rawBody.push({ raw, isHeading });
  });

  let counter = 0;
  const sentencesByIndex = new Map<number, ParsedSentence>();

  const buildBlock = (raw: string, isHeading: boolean, isFootnote: boolean): ParsedKitabBlock => {
    const rawLines = raw
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const lines: ParsedKitabLine[] = rawLines.map((line) => {
      const sentenceStrings = splitLineIntoSentences(line);
      const sentences: ParsedSentence[] = sentenceStrings.map((rawSentence) => {
        counter += 1;
        const displayText = lang === 'ar' && !showHarakat ? stripHarakatOutsideQuran(rawSentence) : rawSentence;
        const entry: ParsedSentence = {
          index: counter,
          rawText: rawSentence,
          displayText
        };
        sentencesByIndex.set(counter, entry);
        return entry;
      });
      return { sentences };
    });
    return { isHeading, isFootnote, lines };
  };

  const bodyBlocks = rawBody.map((b) => buildBlock(b.raw, b.isHeading, false));
  const footnoteBlocks = rawFeet.map((f) => buildBlock(f.raw, false, true));

  return { bodyBlocks, footnoteBlocks, sentencesByIndex };
}

export interface KitabRenderOptions {
  showHarakat?: boolean;
  plannedSentenceIdx?: number | null;
  completedSentenceIdx?: number | null;
  selectionKind?: KajianMarkerKind | null;
  activeDraftSentenceIdx?: number | null;
}

function renderSentenceSpan(
  sentence: ParsedSentence,
  lang: KajianSentenceLang,
  opts: KitabRenderOptions
): string {
  const isPlanned = opts.plannedSentenceIdx === sentence.index;
  const isCompleted = opts.completedSentenceIdx === sentence.index;
  const isSelecting = Boolean(opts.selectionKind);
  const isActiveDraft = opts.activeDraftSentenceIdx === sentence.index;

  let safe = escapeHtml(sentence.displayText);
  if (lang === 'ar') {
    safe = safe.replace(/(﴿[^﴾]+﴾)/g, '<span class="reader-quran">$1</span>');
  }

  const classes = ['kitab-sentence'];
  if (isPlanned && isCompleted) classes.push('kajian-hl-both');
  else if (isPlanned) classes.push('kajian-hl-planned');
  else if (isCompleted) classes.push('kajian-hl-completed');

  if (isSelecting) classes.push('kitab-sentence-selectable');
  if (isActiveDraft) classes.push('kitab-sentence-draft');

  let badgeHtml = '';
  if (isPlanned && isCompleted) {
    badgeHtml = `<span class="kajian-tag kajian-tag-both" dir="ltr">🏁📌 Batas &amp; Kajian #${sentence.index}</span>`;
  } else if (isPlanned) {
    badgeHtml = `<span class="kajian-tag kajian-tag-planned" dir="ltr">📌 Akan Dibahas #${sentence.index}</span>`;
  } else if (isCompleted) {
    badgeHtml = `<span class="kajian-tag kajian-tag-completed" dir="ltr">🏁 Batas Selesai #${sentence.index}</span>`;
  }

  const numChipHtml = isSelecting
    ? `<span class="kajian-num-chip" dir="ltr">${sentence.index}</span>`
    : '';

  const idAttr = isPlanned || isCompleted ? ` id="kajian-sentence-${lang}-${sentence.index}"` : '';
  const actionAttrs = isSelecting
    ? ` data-action="select-kajian-sentence" data-sentence-idx="${sentence.index}" data-sentence-lang="${lang}" role="button" tabindex="0"`
    : '';

  return `<span${idAttr} class="${classes.join(' ')}"${actionAttrs}>${numChipHtml}${badgeHtml}${safe}</span>`;
}

function renderBlockContent(
  block: ParsedKitabBlock,
  lang: KajianSentenceLang,
  opts: KitabRenderOptions
): string {
  return block.lines
    .map((line) => line.sentences.map((s) => renderSentenceSpan(s, lang, opts)).join(' '))
    .join('<br />');
}

export function formatArabicKitab(text: string, showHarakat: boolean, opts: KitabRenderOptions = {}): string {
  const parsed = parseKitabPage(text, 'ar', showHarakat);
  if (!parsed.bodyBlocks.length && !parsed.footnoteBlocks.length) {
    return '<p class="text-xs italic opacity-60 py-6 text-center" dir="ltr">Halaman pemisah kitab (kosong pada cetakan asli).</p>';
  }

  const bodyHtml = parsed.bodyBlocks.map((block) => {
    const inner = renderBlockContent(block, 'ar', opts);
    if (block.isHeading) {
      return `<h3 class="reader-heading text-[1.06em] mt-4 first:mt-0 mb-2 leading-snug">${inner}</h3>`;
    }
    return `<p class="mb-4 last:mb-0">${inner}</p>`;
  });

  let out = bodyHtml.join('');
  if (parsed.footnoteBlocks.length) {
    const footHtml = parsed.footnoteBlocks
      .map((block) => `<p class="mb-1.5 last:mb-0">${renderBlockContent(block, 'ar', opts)}</p>`)
      .join('');
    out += `<div class="reader-footnote mt-5 pt-3 border-t text-[0.76em] leading-[1.85]">${footHtml}</div>`;
  }
  return out;
}

export function formatIndonesianKitab(text: string, opts: KitabRenderOptions = {}): string {
  const parsed = parseKitabPage(text, 'id', true);
  if (!parsed.bodyBlocks.length && !parsed.footnoteBlocks.length) {
    return '<p class="text-xs italic opacity-60 py-4 text-center">Halaman pemisah kitab (kosong pada cetakan asli).</p>';
  }

  const allBlocks = [...parsed.bodyBlocks, ...parsed.footnoteBlocks];
  return allBlocks
    .map((block) => {
      const inner = renderBlockContent(block, 'id', opts);
      if (block.isHeading) {
        return `<h4 class="reader-heading text-[15px] mt-4 first:mt-0 mb-1.5 leading-snug">${inner}</h4>`;
      }
      return `<p class="mb-3.5 last:mb-0">${inner}</p>`;
    })
    .join('');
}
