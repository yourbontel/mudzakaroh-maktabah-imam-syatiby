import type { BookData } from '../types/library';
import { isSafeId } from '../utils/formatters';

const DB_NAME = 'mudzakaroh_maktabah_offline_v1';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';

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

async function idbPutBook(bookId: string, data: BookData): Promise<void> {
  if (!isSafeId(bookId, 80)) {
    throw new Error('ID kitab tidak valid');
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readwrite');
    tx.objectStore(STORE_BOOKS).put({ bookId, data, savedAt: Date.now() });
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

async function idbGetBook(bookId: string): Promise<BookData | null> {
  if (!isSafeId(bookId, 80)) {
    return null;
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const req = tx.objectStore(STORE_BOOKS).get(bookId);
    req.onsuccess = () => {
      db.close();
      const row = req.result as { bookId: string; data: BookData } | undefined;
      resolve(row ? row.data : null);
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
  async saveBook(bookId: string, data: BookData): Promise<void> {
    await idbPutBook(bookId, data);
  },

  async loadBook(bookId: string): Promise<BookData | null> {
    return idbGetBook(bookId);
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
