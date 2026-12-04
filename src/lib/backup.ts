import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { dateKey } from './format';
import { pickTextFile, shareFile } from './nativeFiles';
import { allPhotos, savePhoto } from './photos';
import { AppData, migrate } from './store';

/** Backup-Datei erstellen und teilen (iPhone: Teilen-Menü → „In Dateien sichern“) bzw. herunterladen. */
export async function saveBackup(data: AppData, preloaded?: Record<string, string>) {
  const day = dateKey();
  const name = `FitApp-Backup-${day}.json`;
  // Fotos kommen mit in die Datei, damit beim Wiederherstellen nichts fehlt
  // (vorher geladen, damit das Teilen-Menü direkt nach dem Tippen aufgeht – iOS verlangt das)
  const photos = preloaded ?? (await allPhotos().catch(() => ({})));
  const json = JSON.stringify({ ...data, lastBackup: new Date().toISOString(), backupPhotos: photos });
  // iPhone-App: Teilen-Menü der App (z. B. „In Dateien sichern“)
  if (Platform.OS !== 'web') return shareFile(name, json, 'application/json');
  const file = new File([json], name, { type: 'application/json' });

  // Auf dem iPhone: Teilen-Menü öffnen (iCloud Drive, AirDrop, Mail …)
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false; // abgebrochen
    }
  }
  // Am PC: normaler Download
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export type Restored = { data: AppData; photos: Record<string, string> };

/** Fotos aus einem Backup zurück in den Foto-Speicher legen */
export async function restorePhotos(photos: Record<string, string>) {
  for (const [id, url] of Object.entries(photos)) await savePhoto(id, url);
}

/** Inhalt einer Backup-Datei prüfen und lesen */
export function parseBackup(text: string): Restored {
  const raw = JSON.parse(text);
  if (!raw || !Array.isArray(raw.workouts)) throw new Error('Das ist keine FitApp-Backup-Datei.');
  const photos = (raw.backupPhotos ?? {}) as Record<string, string>;
  delete raw.backupPhotos;
  return { data: migrate(raw), photos };
}

/** Backup-Datei auswählen und einlesen. Gibt null zurück, wenn abgebrochen. */
export function pickBackup(): Promise<Restored | null> {
  if (Platform.OS !== 'web') {
    return pickTextFile(['application/json', 'public.json', 'public.text']).then((t) => {
      if (t === null) return null;
      try {
        return parseBackup(t);
      } catch (e) {
        throw e instanceof SyntaxError ? new Error('Die Datei konnte nicht gelesen werden.') : e;
      }
    });
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = async () => {
      input.remove();
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try {
        resolve(parseBackup(await f.text()));
      } catch (e) {
        reject(e instanceof SyntaxError ? new Error('Die Datei konnte nicht gelesen werden.') : e);
      }
    };
    input.click();
  });
}

/** Fotos schon vorab laden, damit „Backup speichern“ sofort teilen kann */
export function useBackupPhotos(enabled = true) {
  const [photos, setPhotos] = useState<Record<string, string> | undefined>();
  useEffect(() => {
    if (enabled && Platform.OS === 'web') allPhotos().then(setPhotos).catch(() => setPhotos({}));
  }, [enabled]);
  return photos;
}

/** Ist ein Backup fällig? (älter als 7 Tage und es gibt schon Daten) */
export function backupDue(data: AppData) {
  if (data.workouts.length < 3) return false;
  const last = data.lastBackup ? Date.parse(data.lastBackup) : 0;
  const snooze = data.backupSnooze ? Date.parse(data.backupSnooze) : 0;
  return Date.now() - Math.max(last, snooze) > 7 * 86400000;
}
