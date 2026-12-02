import { Capacitor } from '@capacitor/core';
import JSZip from 'jszip';
import type { BookData, BookMeta, BookToc, LibraryCatalog, UnitData } from '../types/library';
import { bookStorage } from './bookStorage';

const CATALOG_CACHE_KEY = 'mudzakaroh_catalog_cache_v1';

const DEFAULT_LOCAL_CATALOG_URL = './data/library.json';

export function getCatalogUrl(): string {
  const custom = import.meta.env.VITE_LIBRARY_URL as string | undefined;
  if (custom && custom.trim() && (Capacitor.isNativePlatform() || import.meta.env.VITE_USE_REMOTE_ON_WEB === 'true')) {
    return custom.trim();
  }
  return DEFAULT_LOCAL_CATALOG_URL;
}

export async function fetchLibraryCatalog(preferNetwork = true): Promise<LibraryCatalog> {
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
      candidates.push(rawUrl);
    } else if (/^https?:\/\//i.test(catalogUrl)) {
      // Resolve relative to remote catalog (e.g. raw.githubusercontent.com/.../public/data/library.json)
      const folderBase = catalogUrl.replace(/[^/]+$/, '');
      const fileOnly = rawUrl.replace(/^\.\/data\//, '').replace(/^\.\//, '');
      candidates.push(new URL(fileOnly, folderBase).toString());
      candidates.push(rawUrl);
    } else {
      candidates.push(rawUrl);
    }
  }
  if (pkg.filename) {
    if (/^https?:\/\//i.test(catalogUrl)) {
      const folderBase = catalogUrl.replace(/[^/]+$/, '');
      const remoteByFilename = new URL(pkg.filename, folderBase).toString();
      if (!candidates.includes(remoteByFilename)) {
        candidates.push(remoteByFilename);
      }
    }
    const localCandidate = `./data/${pkg.filename}`;
    if (!candidates.includes(localCandidate)) {
      candidates.push(localCandidate);
    }
  }
  if (pkg.download_url && pkg.download_url.trim() && !candidates.includes(pkg.download_url.trim())) {
    candidates.push(pkg.download_url.trim());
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
        lastError = new Error(`HTTP ${res.status} saat mengunduh ${url}`);
        continue;
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        lastError = new Error(`Respons bukan arsip .zip (${url})`);
        continue;
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (!res.body || !contentLength) {
        onProgress?.(40);
        const buf = await res.arrayBuffer();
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
          chunks.push(value);
          received += value.byteLength;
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

export async function downloadAndExtractBook(
  book: BookMeta,
  onProgress?: (pct: number) => void
): Promise<BookData> {
  const candidates = resolveDownloadCandidates(book);
  onProgress?.(5);
  const zipBuffer = await fetchZipBuffer(candidates, onProgress);

  onProgress?.(70);
  const zip = await JSZip.loadAsync(zipBuffer);

  const tocFile = zip.file('toc.json');
  if (!tocFile) {
    throw new Error(`Paket ${book.package.filename} tidak memiliki toc.json`);
  }
  const tocText = await tocFile.async('string');
  const toc = JSON.parse(tocText) as BookToc;

  const unitFiles = Object.keys(zip.files)
    .filter((name) => /^units\/[^/]+\.json$/i.test(name) && !zip.files[name].dir)
    .sort();

  const units: Record<string, UnitData> = {};
  const total = Math.max(1, unitFiles.length);
  for (let i = 0; i < unitFiles.length; i++) {
    const path = unitFiles[i];
    const content = await zip.file(path)!.async('string');
    const parsed = JSON.parse(content) as UnitData;
    const key = parsed.unit_id || path.replace(/^units\//i, '').replace(/\.json$/i, '');
    units[key] = parsed;
    if (i % 4 === 0 || i === total - 1) {
      onProgress?.(70 + Math.round(((i + 1) / total) * 25));
    }
  }

  const bookData: BookData = { toc, units };
  await bookStorage.saveBook(book.book_id, bookData);
  onProgress?.(100);
  return bookData;
}
