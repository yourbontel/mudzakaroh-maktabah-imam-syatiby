import JSZip from 'jszip';
import type { BookData, BookMeta, BookToc, InstalledBookMeta, LibraryCatalog, UnitData } from '../types/library';
import { isSafeId } from '../utils/formatters';
import { bookStorage } from './bookStorage';

const CATALOG_CACHE_KEY = 'mudzakaroh_catalog_cache_v2';
const LEGACY_CATALOG_CACHE_KEY = 'mudzakaroh_catalog_cache_v1';
const DEFAULT_LOCAL_CATALOG_URL = './data/library.json';

const MAX_ZIP_BYTES = 25 * 1024 * 1024;
const MAX_ENTRY_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

const ALLOWED_ASSET_HOSTS = new Set([
  'elmumtaz.web-id.id',
  'yourbontel.github.io',
  'raw.githubusercontent.com',
  'github.com',
  'objects.githubusercontent.com',
  'drive.google.com'
]);

export function isAllowedAssetUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^\.\/(?!\/)/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin === window.location.origin) return true;
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_ASSET_HOSTS.has(host) || host.endsWith('.googleusercontent.com');
  } catch {
    return false;
  }
}

export function getCatalogUrl(): string {
  const custom = import.meta.env.VITE_LIBRARY_URL as string | undefined;
  if (custom && custom.trim() && import.meta.env.VITE_USE_REMOTE_ON_WEB === 'true' && isAllowedAssetUrl(custom)) {
    return custom.trim();
  }
  return DEFAULT_LOCAL_CATALOG_URL;
}

export async function fetchLibraryCatalog(preferNetwork = true): Promise<LibraryCatalog> {
  try {
    localStorage.removeItem(LEGACY_CATALOG_CACHE_KEY);
  } catch {
    // Ignore storage cleanup error
  }
  const url = getCatalogUrl();
  if (preferNetwork) {
    try {
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
        cache: 'no-store'
      });
      if (res.ok) {
        const catalog = (await res.json()) as LibraryCatalog;
        try {
          localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(catalog));
        } catch {
          // Ignore storage quota warning
        }
        return catalog;
      }
    } catch {
      // Fall back to cached or bundled local catalog
    }
  }

  try {
    const cached = localStorage.getItem(CATALOG_CACHE_KEY);
    if (cached) {
      return JSON.parse(cached) as LibraryCatalog;
    }
  } catch {
    // Ignore parse error
  }

  const localRes = await fetch(DEFAULT_LOCAL_CATALOG_URL);
  if (!localRes.ok) {
    throw new Error('Tidak dapat memuat katalog library.json');
  }
  const localCatalog = (await localRes.json()) as LibraryCatalog;
  try {
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(localCatalog));
  } catch {
    // Ignore
  }
  return localCatalog;
}

function resolveDownloadCandidates(book: BookMeta): string[] {
  const candidates: string[] = [];
  const pkg = book.package;
  const catalogUrl = getCatalogUrl();

  if (pkg.url && pkg.url.trim()) {
    const rawUrl = pkg.url.trim();
    if (/^https?:\/\//i.test(rawUrl)) {
      if (isAllowedAssetUrl(rawUrl)) candidates.push(rawUrl);
    } else if (/^https?:\/\//i.test(catalogUrl)) {
      const folderBase = catalogUrl.replace(/[^/]+$/, '');
      const fileOnly = rawUrl.replace(/^\.\/data\//, '').replace(/^\.\//, '');
      const resolved = new URL(fileOnly, folderBase).toString();
      if (isAllowedAssetUrl(resolved)) candidates.push(resolved);
      if (isAllowedAssetUrl(rawUrl)) candidates.push(rawUrl);
    } else if (isAllowedAssetUrl(rawUrl)) {
      candidates.push(rawUrl);
    }
  }
  if (pkg.filename && /^[a-zA-Z0-9._-]+$/.test(pkg.filename)) {
    if (/^https?:\/\//i.test(catalogUrl)) {
      const folderBase = catalogUrl.replace(/[^/]+$/, '');
      const remoteByFilename = new URL(pkg.filename, folderBase).toString();
      if (isAllowedAssetUrl(remoteByFilename) && !candidates.includes(remoteByFilename)) {
        candidates.push(remoteByFilename);
      }
    }
    const localCandidate = `./data/${pkg.filename}`;
    if (!candidates.includes(localCandidate)) {
      candidates.push(localCandidate);
    }
  }
  if (pkg.download_url && pkg.download_url.trim()) {
    const dl = pkg.download_url.trim();
    if (isAllowedAssetUrl(dl) && !candidates.includes(dl)) {
      candidates.push(dl);
    }
  }
  return candidates;
}

async function fetchZipBuffer(
  urls: string[],
  onProgress?: (pct: number) => void
): Promise<ArrayBuffer> {
  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status} saat mengunduh paket kitab`);
        continue;
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        lastError = new Error('Respons server bukan arsip .zip');
        continue;
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > MAX_ZIP_BYTES) {
        lastError = new Error('Ukuran arsip kitab melebihi batas aman.');
        continue;
      }
      if (!res.body || !contentLength) {
        onProgress?.(40);
        const buf = await res.arrayBuffer();
        if (buf.byteLength > MAX_ZIP_BYTES) {
          lastError = new Error('Ukuran arsip kitab melebihi batas aman.');
          continue;
        }
        onProgress?.(65);
        return buf;
      }

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          if (received > MAX_ZIP_BYTES) {
            await reader.cancel().catch(() => {});
            throw new Error('Ukuran arsip kitab melebihi batas aman.');
          }
          chunks.push(value);
          const pct = Math.min(65, Math.round((received / contentLength) * 65));
          onProgress?.(pct);
        }
      }

      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return merged.buffer;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError || new Error('Gagal mengunduh paket kitab .zip');
}

async function verifyOptionalSha256(buf: ArrayBuffer, expectedHex?: string): Promise<void> {
  const clean = (expectedHex || '').trim().toLowerCase();
  if (!clean) return;
  if (!crypto?.subtle) return;
  const digest = await crypto.subtle.digest('SHA-256', buf);
  const actual = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (actual !== clean) {
    throw new Error('Verifikasi integritas (SHA-256) paket kitab gagal.');
  }
}

async function readSafeZipEntryText(entry: JSZip.JSZipObject, totalTracker: { bytes: number }): Promise<string> {
  const bytes = await entry.async('uint8array');
  if (bytes.byteLength > MAX_ENTRY_BYTES) {
    throw new Error('Ukuran file di dalam arsip melebihi batas aman.');
  }
  totalTracker.bytes += bytes.byteLength;
  if (totalTracker.bytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
    throw new Error('Total ukuran ekstraksi arsip melebihi batas aman.');
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export async function downloadAndExtractBook(
  book: BookMeta,
  onProgress?: (pct: number) => void
): Promise<BookData> {
  if (!isSafeId(book.book_id, 80)) {
    throw new Error('ID kitab tidak valid.');
  }
  const candidates = resolveDownloadCandidates(book);
  if (candidates.length === 0) {
    throw new Error('Sumber unduhan kitab tidak valid atau tidak diizinkan.');
  }
  onProgress?.(5);
  const zipBuffer = await fetchZipBuffer(candidates, onProgress);
  await verifyOptionalSha256(zipBuffer, book.package.sha256);

  onProgress?.(70);
  const zip = await JSZip.loadAsync(zipBuffer);
  const totalTracker = { bytes: 0 };

  const tocFile = zip.file('toc.json');
  if (!tocFile) {
    throw new Error(`Paket ${book.package.filename} tidak memiliki toc.json`);
  }
  const tocText = await readSafeZipEntryText(tocFile, totalTracker);
  const toc = JSON.parse(tocText) as BookToc;

  const unitFiles = Object.keys(zip.files)
    .filter((name) => /^units\/[a-zA-Z0-9_-]+\.json$/i.test(name) && !zip.files[name].dir)
    .sort();

  const units: Record<string, UnitData> = {};
  const total = Math.max(1, unitFiles.length);
  for (let i = 0; i < unitFiles.length; i++) {
    const path = unitFiles[i];
    const content = await readSafeZipEntryText(zip.file(path)!, totalTracker);
    const parsed = JSON.parse(content) as UnitData;
    const fallbackKey = path.replace(/^units\//i, '').replace(/\.json$/i, '');
    const key = isSafeId(parsed.unit_id, 80) ? parsed.unit_id : fallbackKey;
    if (!isSafeId(key, 80)) continue;
    units[key] = parsed;
    if (i % 4 === 0 || i === total - 1) {
      onProgress?.(70 + Math.round(((i + 1) / total) * 25));
    }
  }

  const bookData: BookData = { toc, units };
  const pkgMeta: InstalledBookMeta = {
    filename: book.package.filename || '',
    data_version: book.package.data_version || '',
    size_kb: book.package.size_kb || 0
  };
  await bookStorage.saveBook(book.book_id, bookData, pkgMeta);
  onProgress?.(100);
  return bookData;
}
