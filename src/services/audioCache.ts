import JSZip from 'jszip';
import type { AudioManifest, AudioPackItem, BookData, SubtopicAudioEntry } from '../types/library';
import { isSafeId } from '../utils/formatters';

const AUDIO_DB_NAME = 'mudzakaroh_audio_cache_v1';
const AUDIO_DB_VERSION = 1;
const STORE_AUDIO = 'audio_files';
const MAX_CACHED_AUDIO_BYTES = 45 * 1024 * 1024;

export interface CachedAudioRecord {
  driveFileId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  savedAt: number;
}

export interface AudioCacheStats {
  count: number;
  totalBytes: number;
  fileIds: string[];
}

const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/;

const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'drive.usercontent.google.com'
]);

export function extractDriveFileId(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (SAFE_DRIVE_ID_RE.test(trimmed)) return trimmed;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return null;
  }
  const proto = parsedUrl.protocol.toLowerCase();
  const host = parsedUrl.hostname.toLowerCase();
  if ((proto !== 'https:' && proto !== 'http:') || !ALLOWED_DRIVE_HOSTS.has(host)) {
    return null;
  }
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]{10,80})/,
    /[?&]id=([a-zA-Z0-9_-]{10,80})/,
    /\/d\/([a-zA-Z0-9_-]{10,80})/
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m && m[1] && SAFE_DRIVE_ID_RE.test(m[1])) {
      return m[1];
    }
  }
  return null;
}

export function buildDriveViewUrl(driveFileId: string): string {
  return `https://drive.google.com/file/d/${driveFileId}/view?usp=sharing`;
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface BulkAudioParseResult {
  entries: Record<string, SubtopicAudioEntry>;
  importedCount: number;
  skippedCount: number;
  error?: string;
}

export function parseBulkAudioJson(
  rawJson: string,
  booksData: Record<string, BookData>
): BulkAudioParseResult {
  const trimmed = (rawJson || '').trim();
  if (!trimmed) {
    return { entries: {}, importedCount: 0, skippedCount: 0, error: 'Tempelkan data JSON hasil Google Apps Script terlebih dahulu.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { entries: {}, importedCount: 0, skippedCount: 0, error: 'Format JSON tidak valid. Pastikan seluruh blok JSON tersalin dengan benar.' };
  }

  let rawItems: Array<{ keyHint?: string; item: Record<string, unknown> }> = [];
  if (Array.isArray(parsed)) {
    rawItems = parsed
      .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x))
      .map((item) => ({ item }));
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const inner = obj.subtopic_audios ?? obj.audios ?? obj.items;
    if (Array.isArray(inner)) {
      rawItems = inner
        .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x))
        .map((item) => ({ item }));
    } else if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      rawItems = Object.entries(inner as Record<string, unknown>)
        .filter(([, v]) => Boolean(v) && typeof v === 'object' && !Array.isArray(v))
        .map(([k, v]) => ({ keyHint: k, item: v as Record<string, unknown> }));
    } else {
      rawItems = Object.entries(obj)
        .filter(([, v]) => Boolean(v) && typeof v === 'object' && !Array.isArray(v))
        .map(([k, v]) => ({ keyHint: k, item: v as Record<string, unknown> }));
    }
  }

  if (rawItems.length === 0) {
    return { entries: {}, importedCount: 0, skippedCount: 0, error: 'Tidak ada entri audio sub-bab yang ditemukan dalam JSON.' };
  }

  const today = new Date().toISOString().slice(0, 10);
  const out: Record<string, SubtopicAudioEntry> = {};
  let importedCount = 0;
  let skippedCount = 0;

  for (const { keyHint, item } of rawItems) {
    let bookId = typeof item.bookId === 'string' ? item.bookId.trim() : typeof item.book_id === 'string' ? item.book_id.trim() : '';
    let unitId = typeof item.unitId === 'string' ? item.unitId.trim() : typeof item.unit_id === 'string' ? item.unit_id.trim() : '';
    let subIdx = -1;

    if (typeof item.subtopicIndex === 'number' && Number.isFinite(item.subtopicIndex)) {
      subIdx = Math.trunc(item.subtopicIndex);
    } else if (typeof item.subtopic_index === 'number' && Number.isFinite(item.subtopic_index)) {
      subIdx = Math.trunc(item.subtopic_index);
    } else if (typeof item.subtopicNumber === 'number' && Number.isFinite(item.subtopicNumber) && item.subtopicNumber >= 1) {
      subIdx = Math.trunc(item.subtopicNumber) - 1;
    } else if (typeof item.subtopic_number === 'number' && Number.isFinite(item.subtopic_number) && item.subtopic_number >= 1) {
      subIdx = Math.trunc(item.subtopic_number) - 1;
    }

    if ((!bookId || !unitId || subIdx < 0) && keyHint) {
      const parts = keyHint.split('::');
      if (parts.length === 3 && /^\d+$/.test(parts[2])) {
        if (!bookId) bookId = parts[0];
        if (!unitId) unitId = parts[1];
        if (subIdx < 0) subIdx = Number(parts[2]);
      }
    }

    const rawDrive =
      (typeof item.driveFileId === 'string' && item.driveFileId) ||
      (typeof item.drive_file_id === 'string' && item.drive_file_id) ||
      (typeof item.driveUrl === 'string' && item.driveUrl) ||
      (typeof item.drive_url === 'string' && item.drive_url) ||
      (typeof item.url === 'string' && item.url) ||
      '';
    const driveFileId = extractDriveFileId(rawDrive);

    if (!isSafeId(bookId, 80) || !isSafeId(unitId, 80) || subIdx < 0 || subIdx > 500 || !driveFileId) {
      skippedCount++;
      continue;
    }

    const subMeta = booksData[bookId]?.units[unitId]?.subtopics?.[subIdx];
    const titleAr =
      (typeof item.titleAr === 'string' && item.titleAr.trim()) ||
      (typeof item.title_ar === 'string' && item.title_ar.trim()) ||
      subMeta?.title_ar ||
      '';
    const titleId =
      (typeof item.titleId === 'string' && item.titleId.trim()) ||
      (typeof item.title_id === 'string' && item.title_id.trim()) ||
      subMeta?.title_id ||
      '';
    const summaryTextAr =
      (typeof item.summaryTextAr === 'string' && item.summaryTextAr.trim()) ||
      (typeof item.summary_text_ar === 'string' && item.summary_text_ar.trim()) ||
      '';
    const rawDur = item.durationSec ?? item.duration_sec;
    const durationSec = typeof rawDur === 'number' && Number.isFinite(rawDur) && rawDur > 0 ? Math.trunc(rawDur) : undefined;

    const canonicalKey = `${bookId}::${unitId}::${subIdx}`;
    out[canonicalKey] = {
      bookId,
      unitId,
      subtopicIndex: subIdx,
      driveFileId,
      driveUrl: buildDriveViewUrl(driveFileId),
      titleAr,
      titleId,
      ...(durationSec ? { durationSec } : {}),
      ...(summaryTextAr ? { summaryTextAr } : {}),
      updatedAt: typeof item.updatedAt === 'string' && item.updatedAt.trim() ? item.updatedAt.trim().slice(0, 32) : today,
      updatedBy: 'Super Admin'
    };
    importedCount++;
  }

  if (importedCount === 0) {
    return {
      entries: {},
      importedCount: 0,
      skippedCount,
      error: 'Semua entri tidak valid. Pastikan setiap item memiliki bookId, unitId, subtopicIndex, dan link/ID Google Drive yang valid.'
    };
  }

  return { entries: out, importedCount, skippedCount };
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO, { keyPath: 'driveFileId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB cache audio'));
  });
}

export const audioCache = {
  async get(driveFileId: string): Promise<CachedAudioRecord | null> {
    if (!SAFE_DRIVE_ID_RE.test(driveFileId)) return null;
    try {
      const db = await openAudioDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_AUDIO, 'readonly');
        const req = tx.objectStore(STORE_AUDIO).get(driveFileId);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as CachedAudioRecord | undefined) || null);
        };
        req.onerror = () => {
          db.close();
          reject(req.error);
        };
      });
    } catch {
      return null;
    }
  },

  async save(driveFileId: string, blob: Blob, mimeType?: string): Promise<boolean> {
    if (!SAFE_DRIVE_ID_RE.test(driveFileId)) return false;
    if (!blob || blob.size <= 0 || blob.size > MAX_CACHED_AUDIO_BYTES) return false;
    try {
      const db = await openAudioDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_AUDIO, 'readwrite');
        const rec: CachedAudioRecord = {
          driveFileId,
          blob,
          mimeType: mimeType || blob.type || 'audio/mpeg',
          sizeBytes: blob.size,
          savedAt: Date.now()
        };
        tx.objectStore(STORE_AUDIO).put(rec);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
      return true;
    } catch {
      return false;
    }
  },

  async getStats(): Promise<AudioCacheStats> {
    try {
      const db = await openAudioDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_AUDIO, 'readonly');
        const store = tx.objectStore(STORE_AUDIO);
        const fileIds: string[] = [];
        let totalBytes = 0;
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            const val = cursor.value as CachedAudioRecord;
            if (val?.driveFileId) {
              fileIds.push(val.driveFileId);
              totalBytes += Number(val.sizeBytes || val.blob?.size || 0);
            }
            cursor.continue();
          } else {
            db.close();
            resolve({ count: fileIds.length, totalBytes, fileIds });
          }
        };
        cursorReq.onerror = () => {
          db.close();
          reject(cursorReq.error);
        };
      });
    } catch {
      return { count: 0, totalBytes: 0, fileIds: [] };
    }
  },

  async clearAll(): Promise<void> {
    try {
      const db = await openAudioDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_AUDIO, 'readwrite');
        tx.objectStore(STORE_AUDIO).clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
    } catch {
      // Ignore cache clear failure
    }
  }
};

export const DEFAULT_AUDIO_MANIFEST: AudioManifest = {
  schema_version: '1.0',
  updated_at: '2026-12-06',
  language: 'ar',
  format: 'mp3_32kbps_mono_22khz',
  total_tracks: 203,
  drive_folder_url: 'https://drive.google.com/drive/folders/15FPFDm5wB0s1NcZh5GDMOJGZpeJ0f3nh',
  books: {
    taqrib_dar_taarudh: {
      total_tracks: 35,
      packages: [
        {
          part: 1,
          units: [1, 5],
          track_count: 20,
          filename: 'taqrib_audio_part1_u01_u05.zip',
          size_bytes: 5146539,
          drive_file_id: '194a9xJX8Q7UP2jjDb78wZEZIpp9nmbJy'
        },
        {
          part: 2,
          units: [6, 11],
          track_count: 15,
          filename: 'taqrib_audio_part2_u06_u11.zip',
          size_bytes: 3795281,
          drive_file_id: '1JTqTsN01UTiaQY-4HYx_ySrjnDUPO8Mh'
        }
      ]
    },
    ushul_fiqh_sulami: {
      total_tracks: 168,
      packages: [
        {
          part: 1,
          units: [1, 5],
          track_count: 26,
          filename: 'ushul_audio_part1_u01_u05.zip',
          size_bytes: 6864147,
          drive_file_id: '13pdHbn2eOs__LQdkXb5X5HgLUVN4rCzF'
        },
        {
          part: 2,
          units: [6, 10],
          track_count: 22,
          filename: 'ushul_audio_part2_u06_u10.zip',
          size_bytes: 6187649,
          drive_file_id: '1H2MbSfVI68XsbEucKLiLNxwvNPjfPtkB'
        },
        {
          part: 3,
          units: [11, 13],
          track_count: 23,
          filename: 'ushul_audio_part3_u11_u13.zip',
          size_bytes: 5996285,
          drive_file_id: '1t-kGT6zm1uoQdogT3_nGI4SJwowZ_y_D'
        },
        {
          part: 4,
          units: [14, 17],
          track_count: 20,
          filename: 'ushul_audio_part4_u14_u17.zip',
          size_bytes: 5263947,
          drive_file_id: '1ooYIrt3oq7TtpWiK_Y1lvMGzBCmj8owt'
        },
        {
          part: 5,
          units: [18, 20],
          track_count: 27,
          filename: 'ushul_audio_part5_u18_u20.zip',
          size_bytes: 6900359,
          drive_file_id: '158OHt4WGBoan_5SY9fKXS2y-Hdra8BdL'
        },
        {
          part: 6,
          units: [21, 25],
          track_count: 22,
          filename: 'ushul_audio_part6_u21_u25.zip',
          size_bytes: 5876165,
          drive_file_id: '1WeLg068J_tIjSN-rKZCG2ObnnJYjgL8I'
        },
        {
          part: 7,
          units: [26, 31],
          track_count: 28,
          filename: 'ushul_audio_part7_u26_u31.zip',
          size_bytes: 7381487,
          drive_file_id: '1gBcW3EozYClhRV7zPRot6AIW8dhlJMT7'
        }
      ]
    }
  }
};

export function parseUnitNumberFromId(unitId: string, fallback = 0): number {
  const m = (unitId || '').match(/(\d+)/);
  if (m && m[1]) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n >= 1) return n;
  }
  return fallback;
}

export function packTrackCacheKey(bookId: string, unitNumber: number, subtopicIndex: number): string {
  const uPad = String(Math.max(1, unitNumber)).padStart(2, '0');
  const sPad = String(Math.max(1, subtopicIndex + 1)).padStart(2, '0');
  return `pack_${bookId}_u${uPad}_s${sPad}`;
}

export function findAudioPackForUnit(
  manifest: AudioManifest | null | undefined,
  bookId: string,
  unitNumber: number
): AudioPackItem | null {
  if (!manifest || !bookId || unitNumber < 1) return null;
  const bookCfg = manifest.books?.[bookId];
  if (!bookCfg || !Array.isArray(bookCfg.packages)) return null;
  for (const pkg of bookCfg.packages) {
    if (Array.isArray(pkg.units) && pkg.units.length >= 2) {
      if (unitNumber >= pkg.units[0] && unitNumber <= pkg.units[1]) {
        return pkg;
      }
    }
  }
  return null;
}

export async function loadAudioManifest(): Promise<AudioManifest> {
  try {
    const res = await fetch('./data/audio_manifest.json', { cache: 'no-cache' });
    if (res.ok) {
      const json = (await res.json()) as AudioManifest;
      if (json && json.books && typeof json.books === 'object') {
        return json;
      }
    }
  } catch {
    // Fallback to built-in verified manifest
  }
  return DEFAULT_AUDIO_MANIFEST;
}

const PACK_TRACK_NAME_RE = /u(\d{1,3})_s(\d{1,3})\.mp3$/i;

export async function downloadAndUnpackAudioPack(
  packZipUrl: string,
  bookId: string,
  targetCacheKey: string,
  signal?: AbortSignal
): Promise<Blob | null> {
  const res = await fetch(packZipUrl, { signal });
  if (!res.ok) return null;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json')) return null;

  const arrayBuf = await res.arrayBuffer();
  if (signal?.aborted || arrayBuf.byteLength < 100) return null;

  const zip = await JSZip.loadAsync(arrayBuf);
  let targetBlob: Blob | null = null;

  const entries = Object.values(zip.files);
  for (const file of entries) {
    if (file.dir) continue;
    const m = file.name.match(PACK_TRACK_NAME_RE);
    if (!m) continue;
    const uNum = parseInt(m[1], 10);
    const sNum = parseInt(m[2], 10);
    if (!Number.isFinite(uNum) || !Number.isFinite(sNum) || uNum < 1 || sNum < 1) continue;

    const blob = await file.async('blob');
    if (signal?.aborted || blob.size === 0) continue;
    const mp3Blob = new Blob([blob], { type: 'audio/mpeg' });
    const cacheKey = packTrackCacheKey(bookId, uNum, sNum - 1);
    await audioCache.save(cacheKey, mp3Blob, 'audio/mpeg');
    if (cacheKey === targetCacheKey) {
      targetBlob = mp3Blob;
    }
  }

  return targetBlob;
}
