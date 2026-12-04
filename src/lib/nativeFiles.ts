// Dateien teilen und auswählen in der installierten iPhone-App (nativeFiles.ios.ts).
// In der Web-App wird das nicht benutzt; dort laufen Teilen und Auswählen über den Browser.

export async function shareFile(_name: string, _content: string | Uint8Array, _mime: string): Promise<boolean> {
  throw new Error('Nur in der iPhone-App verfügbar.');
}

export async function pickTextFile(_types: string[]): Promise<string | null> {
  throw new Error('Nur in der iPhone-App verfügbar.');
}

export async function pickFilesNative(_types: string[]): Promise<{ name: string; bytes: () => Promise<Uint8Array> }[]> {
  throw new Error('Nur in der iPhone-App verfügbar.');
}

export async function pickPhotoNative(_maxPx: number): Promise<{ base64: string; mime: string; preview: string } | null> {
  throw new Error('Nur in der iPhone-App verfügbar.');
}
