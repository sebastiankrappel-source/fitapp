// Dateien teilen (Teilen-Menü: Dateien, AirDrop, Strava …) und auswählen in der installierten iPhone-App.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Datei anlegen und das Teilen-Menü öffnen. */
export async function shareFile(name: string, content: string | Uint8Array, mime: string): Promise<boolean> {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(content);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name, UTI: mime === 'application/json' ? 'public.json' : undefined });
  return true;
}

/** Datei aus der Dateien-App wählen und als Text lesen. null = abgebrochen. */
export async function pickTextFile(types: string[]): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets?.[0]) return null;
  return new File(r.assets[0].uri).text();
}
