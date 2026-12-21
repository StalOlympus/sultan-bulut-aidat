import { MediaBlob } from '../types';

const DB_NAME = 'site-aidat-blobs-v1';
const STORE_NAME = 'blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB açılamadı'));
  });
}

export async function saveBlob(blob: MediaBlob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // IndexedDB kullanılamıyorsa sessizce localStorage fallback'e geç
    try {
      localStorage.setItem(`blob:${blob.id}`, JSON.stringify(blob));
    } catch {
      // Depolama doluysa yoksay
    }
  }
}

export async function getBlob(id: string): Promise<MediaBlob | null> {
  try {
    const db = await openDb();
    const res = await new Promise<MediaBlob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as MediaBlob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res) return res;
  } catch {
    // fallback
  }
  try {
    const raw = localStorage.getItem(`blob:${id}`);
    return raw ? (JSON.parse(raw) as MediaBlob) : null;
  } catch {
    return null;
  }
}

export async function deleteBlob(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // fallback
  }
  try {
    localStorage.removeItem(`blob:${id}`);
  } catch {
    // ignore
  }
}

export async function clearAllBlobs(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('blob:'))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
