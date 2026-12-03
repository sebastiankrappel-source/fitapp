// Fotos zu Trainings: verkleinert und im Browser-Speicher (IndexedDB) abgelegt, nicht im normalen Datenspeicher,
// weil der nur wenige MB fasst. Die Fotos bleiben auf dem Handy.

const DB = 'fitapp-fotos';
const STORE = 'fotos';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const savePhoto = (id: string, dataUrl: string) => tx('readwrite', (s) => s.put(dataUrl, id));
export const loadPhoto = (id: string) => tx<string | undefined>('readonly', (s) => s.get(id));
export const deletePhoto = (id: string) => tx('readwrite', (s) => s.delete(id));

/** Ein oder mehrere Fotos wählen und auf max. 1280 px verkleinern */
export function pickPhotos(): Promise<string[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = async () => {
      const files = [...(input.files ?? [])].slice(0, 10);
      const out: string[] = [];
      for (const f of files) {
        const url = await new Promise<string | null>((res) => {
          const img = new Image();
          img.onload = () => {
            const s = Math.min(1, 1280 / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * s);
            c.height = Math.round(img.height * s);
            c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.8));
          };
          img.onerror = () => res(null);
          img.src = URL.createObjectURL(f);
        });
        if (url) out.push(url);
      }
      resolve(out);
    };
    input.click();
  });
}

/** Alle Fotos (für das Backup) */
export async function allPhotos(): Promise<Record<string, string>> {
  if (typeof indexedDB === 'undefined') return {};
  const db = await open();
  return new Promise((resolve, reject) => {
    const out: Record<string, string> = {};
    const cur = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c) return resolve(out);
      out[String(c.key)] = c.value as string;
      c.continue();
    };
    cur.onerror = () => reject(cur.error);
  });
}
