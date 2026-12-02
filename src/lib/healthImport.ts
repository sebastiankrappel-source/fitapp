// Schritte aus dem Apple-Health-Export lesen (export.zip oder export.xml).
// Die Datei kann mehrere hundert MB groß sein. Sie wird deshalb Stück für Stück gelesen und nie ganz in den Speicher geladen.
// Entpacken mit der eingebauten DecompressionStream-Funktion des Browsers (Safari ab iOS 16.4), ohne Zusatzbibliothek.

type Progress = (done: number, total: number) => void;

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);
const u64 = (v: DataView, o: number) => u32(v, o) + u32(v, o + 4) * 2 ** 32;

async function view(file: Blob, start: number, end: number) {
  return new DataView(await file.slice(start, end).arrayBuffer());
}

/** Sucht export.xml in der ZIP-Datei und gibt Start, Länge und Methode der gepackten Daten zurück */
async function findXmlInZip(file: File) {
  const tailLen = Math.min(file.size, 70000);
  const tail = await view(file, file.size - tailLen, file.size);
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Das ist keine gültige ZIP-Datei.');
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    // ZIP64: Locator steht direkt vor dem EOCD
    const loc = eocd - 20;
    if (loc < 0 || u32(tail, loc) !== 0x07064b50) throw new Error('ZIP64-Datei konnte nicht gelesen werden.');
    const recOffset = u64(tail, loc + 8);
    const rec = await view(file, recOffset, recOffset + 56);
    cdSize = u64(rec, 40);
    cdOffset = u64(rec, 48);
  }
  const cd = await view(file, cdOffset, cdOffset + cdSize);
  const dec = new TextDecoder();
  for (let p = 0; p + 46 <= cd.byteLength && u32(cd, p) === 0x02014b50; ) {
    const method = u16(cd, p + 10);
    let comp = u32(cd, p + 20);
    let uncomp = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    let local = u32(cd, p + 42);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // ZIP64-Zusatzfeld: echte Größen und Position
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = u16(cd, e);
      const size = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (uncomp === 0xffffffff) { uncomp = u64(cd, q); q += 8; }
        if (comp === 0xffffffff) { comp = u64(cd, q); q += 8; }
        if (local === 0xffffffff) { local = u64(cd, q); q += 8; }
      }
      e += 4 + size;
    }
    if (/(^|\/)export\.xml$/.test(name)) {
      const lh = await view(file, local, local + 30);
      const start = local + 30 + u16(lh, 26) + u16(lh, 28);
      return { start, comp, method };
    }
    p = eEnd + commentLen;
  }
  throw new Error('In der ZIP-Datei wurde keine export.xml gefunden. Ist das der Export aus der Health-App?');
}

/**
 * Liest alle Schritt-Einträge und summiert sie pro Tag.
 * iPhone und Apple Watch zählen teils dieselben Schritte. Darum wird pro Tag die Quelle mit den meisten Schritten genommen.
 */
export async function importStepsFromHealth(file: File, onProgress?: Progress): Promise<Record<string, number>> {
  let stream: ReadableStream<Uint8Array>;
  let total: number;
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Dein Browser kann keine ZIP-Dateien entpacken. Bitte iOS aktualisieren oder die export.xml direkt wählen.');
    const z = await findXmlInZip(file);
    const raw = file.slice(z.start, z.start + z.comp);
    total = z.comp;
    const counted = countBytes(raw.stream(), (n) => onProgress?.(n, total));
    stream = z.method === 8 ? counted.pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>) : counted;
  } else {
    total = file.size;
    stream = countBytes(file.stream(), (n) => onProgress?.(n, total));
  }

  const perSource: Record<string, Record<string, number>> = {}; // Tag → Quelle → Schritte
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  const re = /<Record type="HKQuantityTypeIdentifierStepCount"([^>]*)>/g;
  let carry = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const text = carry + value;
    let lastEnd = 0;
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      lastEnd = re.lastIndex;
      const attrs = m[1];
      const date = /startDate="(\d{4}-\d{2}-\d{2})/.exec(attrs)?.[1];
      const val = Number(/value="([\d.]+)"/.exec(attrs)?.[1]);
      const src = /sourceName="([^"]*)"/.exec(attrs)?.[1] ?? '?';
      if (!date || !val) continue;
      const day = (perSource[date] = perSource[date] ?? {});
      day[src] = (day[src] ?? 0) + val;
    }
    // Rest ab dem letzten unvollständigen Tag aufheben
    const cut = Math.max(lastEnd, text.lastIndexOf('<'));
    carry = text.slice(cut).slice(-4000);
  }
  const out: Record<string, number> = {};
  for (const [d, src] of Object.entries(perSource)) out[d] = Math.round(Math.max(...Object.values(src)));
  return out;
}

function countBytes(s: ReadableStream<Uint8Array>, onBytes: (n: number) => void) {
  let n = 0;
  let last = 0;
  return s.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctrl) {
        n += chunk.byteLength;
        if (n - last > 2_000_000) {
          last = n;
          onBytes(n);
        }
        ctrl.enqueue(chunk);
      },
    }),
  );
}

/** Datei auswählen (öffnet die Dateien-App auf dem iPhone) */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}
