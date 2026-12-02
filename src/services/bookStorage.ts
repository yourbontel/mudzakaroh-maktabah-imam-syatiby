import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { BookData } from '../types/library';

const DB_NAME = 'mudzakaroh_maktabah_offline_v1';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const FS_ROOT = 'maktabah_books';

function isNativeFsAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Filesystem');
  } catch {
    return false;
  }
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

async function idbPutBook(bookId: string, data: BookData): Promise<void> {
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
      resolve((req.result as IDBValidKey[]).map((k) => String(k)));
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Gagal membaca daftar kitab dari IndexedDB'));
    };
  });
}

async function idbDeleteBook(bookId: string): Promise<void> {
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

async function fsSaveBook(bookId: string, data: BookData): Promise<void> {
  const basePath = `${FS_ROOT}/${bookId}`;
  await Filesystem.mkdir({
    path: `${basePath}/units`,
    directory: Directory.Data,
    recursive: true
  });
  await Filesystem.writeFile({
    path: `${basePath}/toc.json`,
    data: JSON.stringify(data.toc),
    directory: Directory.Data,
    encoding: Encoding.UTF8
  });
  for (const [unitId, unitData] of Object.entries(data.units)) {
    await Filesystem.writeFile({
      path: `${basePath}/units/${unitId}.json`,
      data: JSON.stringify(unitData),
      directory: Directory.Data,
      encoding: Encoding.UTF8
    });
  }
}

async function fsLoadBook(bookId: string): Promise<BookData | null> {
  const basePath = `${FS_ROOT}/${bookId}`;
  try {
    const tocRes = await Filesystem.readFile({
      path: `${basePath}/toc.json`,
      directory: Directory.Data,
      encoding: Encoding.UTF8
    });
    const toc = JSON.parse(String(tocRes.data));
    const unitsDir = await Filesystem.readdir({
      path: `${basePath}/units`,
      directory: Directory.Data
    });
    const units: BookData['units'] = {};
    for (const entry of unitsDir.files) {
      const name = typeof entry === 'string' ? entry : entry.name;
      if (!name.endsWith('.json')) continue;
      const unitId = name.replace(/\.json$/, '');
      const uRes = await Filesystem.readFile({
        path: `${basePath}/units/${name}`,
        directory: Directory.Data,
        encoding: Encoding.UTF8
      });
      units[unitId] = JSON.parse(String(uRes.data));
    }
    return { toc, units };
  } catch {
    return null;
  }
}

async function fsListBookIds(): Promise<string[]> {
  try {
    const res = await Filesystem.readdir({
      path: FS_ROOT,
      directory: Directory.Data
    });
    const ids: string[] = [];
    for (const entry of res.files) {
      const name = typeof entry === 'string' ? entry : entry.name;
      try {
        await Filesystem.stat({
          path: `${FS_ROOT}/${name}/toc.json`,
          directory: Directory.Data
        });
        ids.push(name);
      } catch {
        // Ignore incomplete directory
      }
    }
    return ids;
  } catch {
    return [];
  }
}

async function fsDeleteBook(bookId: string): Promise<void> {
  try {
    await Filesystem.rmdir({
      path: `${FS_ROOT}/${bookId}`,
      directory: Directory.Data,
      recursive: true
    });
  } catch {
    // Ignore if already removed
  }
}

export const bookStorage = {
  async saveBook(bookId: string, data: BookData): Promise<void> {
    if (isNativeFsAvailable()) {
      await fsSaveBook(bookId, data);
    }
    // Always keep IndexedDB mirror as fast fallback for webview queries
    await idbPutBook(bookId, data);
  },

  async loadBook(bookId: string): Promise<BookData | null> {
    if (isNativeFsAvailable()) {
      const fsBook = await fsLoadBook(bookId);
      if (fsBook) return fsBook;
    }
    return idbGetBook(bookId);
  },

  async listDownloadedBookIds(): Promise<string[]> {
    const idSet = new Set<string>();
    if (isNativeFsAvailable()) {
      const fsIds = await fsListBookIds();
      fsIds.forEach((id) => idSet.add(id));
    }
    try {
      const idbIds = await idbListBookIds();
      idbIds.forEach((id) => idSet.add(id));
    } catch {
      // Ignore if IndexedDB unavailable
    }
    return Array.from(idSet);
  },

  async deleteBook(bookId: string): Promise<void> {
    if (isNativeFsAvailable()) {
      await fsDeleteBook(bookId);
    }
    await idbDeleteBook(bookId);
  }
};
