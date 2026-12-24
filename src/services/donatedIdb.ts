import { DonatedBatchBundle } from '../types';

const DB_NAME = 'gb_study_donated_db';
const DB_VERSION = 1;
const STORE_NAME = 'bundles';
const LEGACY_LOCAL_KEY = 'gb_donated_batches_v1';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'batch.id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function readLegacyLocalBundles(): DonatedBatchBundle[] {
  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is DonatedBatchBundle =>
        Boolean(b && typeof b === 'object' && b.batch?.id && Array.isArray(b.subjects))
    );
  } catch {
    return [];
  }
}

export async function idbGetAllBundles(): Promise<DonatedBatchBundle[]> {
  const db = await openDb();
  const legacy = readLegacyLocalBundles();

  if (!db) {
    return legacy;
  }

  const fromIdb = await new Promise<DonatedBatchBundle[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        resolve(
          rows.filter(
            (b): b is DonatedBatchBundle =>
              Boolean(b && typeof b === 'object' && b.batch?.id && Array.isArray(b.subjects))
          )
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  // One-time migration from legacy localStorage into IndexedDB (no 5MB cap)
  if (legacy.length > 0) {
    const existingIds = new Set(fromIdb.map((b) => String(b.batch.id)));
    const toMigrate = legacy.filter((b) => !existingIds.has(String(b.batch.id)));
    for (const bundle of toMigrate) {
      await idbPutBundle(bundle);
      fromIdb.push(bundle);
    }
    try {
      localStorage.removeItem(LEGACY_LOCAL_KEY);
    } catch {
      // ignore
    }
  }

  return fromIdb.sort((a, b) => (Number(b.donatedAt) || 0) - (Number(a.donatedAt) || 0));
}

export async function idbPutBundle(bundle: DonatedBatchBundle): Promise<boolean> {
  const db = await openDb();
  if (!db) {
    try {
      const existing = readLegacyLocalBundles().filter(
        (b) => String(b.batch.id) !== String(bundle.batch.id)
      );
      localStorage.setItem(LEGACY_LOCAL_KEY, JSON.stringify([bundle, ...existing]));
      return true;
    } catch {
      return false;
    }
  }

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(bundle);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDeleteBundle(courseId: string): Promise<boolean> {
  const db = await openDb();
  if (!db) {
    try {
      const filtered = readLegacyLocalBundles().filter(
        (b) => String(b.batch.id) !== String(courseId)
      );
      localStorage.setItem(LEGACY_LOCAL_KEY, JSON.stringify(filtered));
      return true;
    } catch {
      return false;
    }
  }

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(String(courseId));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
