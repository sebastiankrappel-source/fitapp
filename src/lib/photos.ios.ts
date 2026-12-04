// Fotos zu Trainings in der installierten iPhone-App: verkleinert als Dateien im App-Ordner.
// Gleiche Funktionen wie photos.ts (Web-App, IndexedDB), damit der Rest der App nichts merkt.

import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

const dir = () => {
  const d = new Directory(Paths.document, 'fotos');
  if (!d.exists) d.create();
  return d;
};
const fileOf = (id: string) => new File(dir(), `${id.replace(/[^\w-]/g, '_')}.txt`);

export async function savePhoto(id: string, dataUrl: string) {
  const f = fileOf(id);
  if (!f.exists) f.create();
  await f.write(dataUrl);
}
export async function loadPhoto(id: string): Promise<string | undefined> {
  const f = fileOf(id);
  return f.exists ? f.text() : undefined;
}
export async function deletePhoto(id: string) {
  const f = fileOf(id);
  if (f.exists) f.delete();
}

/** Ein oder mehrere Fotos wählen und auf max. 1280 px verkleinern */
export async function pickPhotos(): Promise<string[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 1 });
  if (r.canceled) return [];
  const out: string[] = [];
  for (const a of r.assets.slice(0, 10)) {
    const s = Math.min(1, 1280 / Math.max(a.width || 1280, a.height || 1280));
    const ctx = ImageManipulator.manipulate(a.uri);
    if (s < 1) ctx.resize({ width: Math.round((a.width || 1280) * s) });
    const img = await ctx.renderAsync();
    const res = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
    if (res.base64) out.push(`data:image/jpeg;base64,${res.base64}`);
  }
  return out;
}

/** Alle Fotos (für das Backup) */
export async function allPhotos(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const f of dir().list()) {
    if (f instanceof File && f.name.endsWith('.txt')) out[f.name.slice(0, -4)] = await f.text();
  }
  return out;
}
