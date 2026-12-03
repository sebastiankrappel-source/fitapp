// Dauerhafter Speicher für die Web-App: IndexedDB statt localStorage.
// localStorage fasst in Safari nur ca. 5 MB – mit vielen GPS-Strecken wäre er irgendwann voll und
// neue Daten würden nicht mehr gespeichert. IndexedDB fasst ein Vielfaches.
// Zusätzlich: eine Sicherheitskopie pro Tag (die letzten 7 Tage) zum Zurückholen.

const DB = 'fitapp-daten';
const KV = 'kv';
const SNAP = 'kopien';
export const KEEP_SNAPSHOTS = 7;

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(KV);
        r.result.createObjectStore(SNAP);
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('Speicher blockiert'));
    });
    dbp.catch(() => (dbp = null));
  }
  return dbp;
}

function req<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        // Erst nach dem Abschluss der Transaktion gilt ein Schreibvorgang als gesichert
        t.oncomplete = () => resolve(r.result);
        t.onerror = () => reject(t.error ?? r.error);
        t.onabort = () => reject(t.error ?? new Error('Speichern abgebrochen'));
      }),
  );
}

export const hasIDB = () => typeof indexedDB !== 'undefined';
export const dbGet = <T>(key: string) => req<T | undefined>(KV, 'readonly', (s) => s.get(key));
export const dbSet = (key: string, value: unknown) => req(KV, 'readwrite', (s) => s.put(value, key));

export type Snapshot = { date: string; at: string; workouts: number; json: string };

/** Tageskopie anlegen (einmal pro Tag) und ältere als 7 Tage löschen */
export async function snapshotIfDue(date: string, json: string, workouts: number) {
  const keys = (await req<IDBValidKey[]>(SNAP, 'readonly', (s) => s.getAllKeys())) as string[];
  if (keys.includes(date)) return false;
  await req(SNAP, 'readwrite', (s) => s.put({ date, at: new Date().toISOString(), workouts, json } satisfies Snapshot, date));
  const old = [...keys, date].sort().reverse().slice(KEEP_SNAPSHOTS);
  for (const k of old) await req(SNAP, 'readwrite', (s) => s.delete(k));
  return true;
}

/** Liste der Tageskopien (neueste zuerst), ohne Inhalt */
export async function listSnapshots(): Promise<Omit<Snapshot, 'json'>[]> {
  if (!hasIDB()) return [];
  const all = await req<Snapshot[]>(SNAP, 'readonly', (s) => s.getAll());
  return all.map(({ json: _j, ...rest }) => rest).sort((a, b) => b.date.localeCompare(a.date));
}

export const loadSnapshot = (date: string) => req<Snapshot | undefined>(SNAP, 'readonly', (s) => s.get(date));

/** Den Browser bitten, die Daten nicht bei Speichermangel zu löschen */
export async function askPersist() {
  try {
    const s = navigator.storage;
    if (s?.persist && !(await s.persisted())) await s.persist();
  } catch {
    // nicht unterstützt – kein Problem
  }
}
