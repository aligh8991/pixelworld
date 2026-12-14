import type { SaveData, SaveMeta } from '../shared/protocol';

const DB_NAME = 'pixelworld';
const STORE = 'saves';

interface SaveRow {
  slot: string;
  meta: SaveMeta;
  data: SaveData;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'slot' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function wrap<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          resolve(req.result as T);
          db.close();
        };
        tx.onerror = () => {
          reject(tx.error);
          db.close();
        };
      }),
  );
}

export function putSave(slot: string, meta: SaveMeta, data: SaveData): Promise<void> {
  return wrap<void>('readwrite', (s) => s.put({ slot, meta, data }));
}

export function getSave(slot: string): Promise<SaveData | null> {
  return wrap<SaveRow | undefined>('readonly', (s) => s.get(slot)).then((r) => (r ? r.data : null));
}

export function listSaves(): Promise<SaveMeta[]> {
  return wrap<SaveRow[]>('readonly', (s) => s.getAll()).then((rows) => rows.map((r) => r.meta).sort((a, b) => b.savedAt - a.savedAt));
}

export function deleteSave(slot: string): Promise<void> {
  return wrap<void>('readwrite', (s) => s.delete(slot));
}
