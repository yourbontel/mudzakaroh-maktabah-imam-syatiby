import type { BookData, BookMeta, InstalledBookMeta } from '../types/library';
import { isSafeId } from '../utils/formatters';

const DB_NAME = 'mudzakaroh_maktabah_offline_v1';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';

export const LATEST_BOOK_PACKAGES: Record<string, { filename: string; data_version: string }> = {
  ushul_fiqh_sulami: {
    filename: 'ushul_fiqh_app_data_v2.4.zip',
    data_version: '2.4'
  },
  taqrib_dar_taarudh: {
    filename: 'taqrib_dar_taarudh_app_data_v2.3.zip',
    data_version: '2.3'
  }
};

interface StoredBookRow {
  bookId: string;
  data: BookData;
  pkgMeta?: InstalledBookMeta;
  savedAt: number;
}

export function isBookDataOutdated(
  installed: InstalledBookMeta | null | undefined,
  book: BookMeta
): boolean {
  if (!installed || !installed.filename) return true;
  const expected = LATEST_BOOK_PACKAGES[book.book_id];
  const targetFilename = book.package.filename || expected?.filename || '';
  const targetVersion = book.package.data_version || expected?.data_version || '';
  if (targetFilename && installed.filename !== targetFilename) return true;
  if (targetVersion && installed.data_version !== targetVersion) return true;
  if (book.package.size_kb > 0 && installed.size_kb > 0 && installed.size_kb !== book.package.size_kb) {
    return true;
  }
  return false;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'bookId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB'));
  });
}

async function idbPutBook(
  bookId: string,
  data: BookData,
  pkgMeta?: InstalledBookMeta
): Promise<void> {
  if (!isSafeId(bookId, 80)) {
    throw new Error('ID kitab tidak valid');
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readwrite');
    const row: StoredBookRow = {
      bookId,
      data,
      ...(pkgMeta ? { pkgMeta } : {}),
      savedAt: Date.now()
    };
    tx.objectStore(STORE_BOOKS).put(row);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menyimpan kitab ke IndexedDB'));
    };
  });
}

async function idbGetBookRow(bookId: string): Promise<StoredBookRow | null> {
  if (!isSafeId(bookId, 80)) {
    return null;
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const req = tx.objectStore(STORE_BOOKS).get(bookId);
    req.onsuccess = () => {
      db.close();
      const row = req.result as StoredBookRow | undefined;
      resolve(row || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Gagal membaca kitab dari IndexedDB'));
    };
  });
}

async function idbListBookIds(): Promise<string[]> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const req = tx.objectStore(STORE_BOOKS).getAllKeys();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as IDBValidKey[]).map((k) => String(k)).filter((k) => isSafeId(k, 80)));
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Gagal membaca daftar kitab dari IndexedDB'));
    };
  });
}

async function idbDeleteBook(bookId: string): Promise<void> {
  if (!isSafeId(bookId, 80)) {
    return;
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readwrite');
    tx.objectStore(STORE_BOOKS).delete(bookId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menghapus kitab dari IndexedDB'));
    };
  });
}

export const bookStorage = {
  async saveBook(bookId: string, data: BookData, pkgMeta?: InstalledBookMeta): Promise<void> {
    await idbPutBook(bookId, data, pkgMeta);
  },

  async loadBook(bookId: string): Promise<BookData | null> {
    const row = await idbGetBookRow(bookId);
    return row ? row.data : null;
  },

  async loadBookWithMeta(
    bookId: string
  ): Promise<{ data: BookData; pkgMeta?: InstalledBookMeta } | null> {
    const row = await idbGetBookRow(bookId);
    if (!row) return null;
    return { data: row.data, pkgMeta: row.pkgMeta };
  },

  async loadBookMeta(bookId: string): Promise<InstalledBookMeta | null> {
    const row = await idbGetBookRow(bookId);
    return row?.pkgMeta || null;
  },

  async listDownloadedBookIds(): Promise<string[]> {
    try {
      return await idbListBookIds();
    } catch {
      return [];
    }
  },

  async deleteBook(bookId: string): Promise<void> {
    await idbDeleteBook(bookId);
  }
};
