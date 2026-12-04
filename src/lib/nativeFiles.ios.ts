// Dateien teilen (Teilen-Menü: Dateien, AirDrop, Strava …) und auswählen in der installierten iPhone-App.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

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

/** Mehrere Dateien aus der Dateien-App wählen (z. B. Zepp-Export). Leere Liste = abgebrochen. */
export async function pickFilesNative(types: string[]): Promise<{ name: string; bytes: () => Promise<Uint8Array> }[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: true });
  if (r.canceled || !r.assets) return [];
  return r.assets.map((a) => ({ name: a.name, bytes: () => new File(a.uri).bytes() }));
}

/** Foto aufnehmen oder aus der Mediathek wählen, auf maxPx verkleinern, als Base64-JPEG. null = abgebrochen. */
export async function pickPhotoNative(maxPx: number): Promise<{ base64: string; mime: string; preview: string } | null> {
  const source = await new Promise<'camera' | 'library' | null>((resolve) =>
    Alert.alert('Foto', undefined, [
      { text: 'Foto aufnehmen', onPress: () => resolve('camera') },
      { text: 'Aus Mediathek wählen', onPress: () => resolve('library') },
      { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(null) },
    ]),
  );
  if (!source) return null;
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Kamera nicht erlaubt (Einstellungen → FitApp → Kamera).');
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const s = Math.min(1, maxPx / Math.max(a.width || maxPx, a.height || maxPx));
  const ctx = ImageManipulator.manipulate(a.uri);
  if (s < 1) ctx.resize({ width: Math.round((a.width || maxPx) * s) });
  const res = await (await ctx.renderAsync()).saveAsync({ compress: 0.82, format: SaveFormat.JPEG, base64: true });
  if (!res.base64) return null;
  return { base64: res.base64, mime: 'image/jpeg', preview: `data:image/jpeg;base64,${res.base64}` };
}
