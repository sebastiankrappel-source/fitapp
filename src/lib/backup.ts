import { Platform } from 'react-native';

import { AppData, migrate } from './store';

/** Backup-Datei erstellen und teilen (iPhone: Teilen-Menü → „In Dateien sichern“) bzw. herunterladen. */
export async function saveBackup(data: AppData) {
  if (Platform.OS !== 'web') throw new Error('Backup gibt es nur in der Web-App.');
  const day = new Date().toISOString().slice(0, 10);
  const name = `FitApp-Backup-${day}.json`;
  const json = JSON.stringify({ ...data, lastBackup: new Date().toISOString() });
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

/** Backup-Datei auswählen und einlesen. Gibt null zurück, wenn abgebrochen. */
export function pickBackup(): Promise<AppData | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try {
        const raw = JSON.parse(await f.text());
        if (!raw || !Array.isArray(raw.workouts)) throw new Error('Das ist keine FitApp-Backup-Datei.');
        resolve(migrate(raw));
      } catch (e) {
        reject(e instanceof SyntaxError ? new Error('Die Datei konnte nicht gelesen werden.') : e);
      }
    };
    input.click();
  });
}
