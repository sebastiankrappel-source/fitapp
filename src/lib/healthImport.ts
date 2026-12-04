// Schritte aus dem Apple-Health-Export lesen (export.zip oder export.xml).
// Die Datei kann mehrere hundert MB groß sein. Sie wird deshalb Stück für Stück gelesen und nie ganz in den Speicher geladen.
// Entpacken mit der eingebauten DecompressionStream-Funktion des Browsers (Safari ab iOS 16.4), ohne Zusatzbibliothek.

import type { AppData, BodyWeight, SleepEntry } from './store';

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

export type HealthResult = {
  steps: Record<string, number>;
  sleep: SleepEntry[];
  vitals: Record<string, { rhr?: number; hrv?: number }>;
  weights: BodyWeight[];
  periodDays: string[];
};

/** "2024-01-01 23:10:00 +0100" → Date */
const parseHealthDate = (s: string) => new Date(s.replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2'));
const localKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Sammelt einzelne Health-Werte und fasst sie pro Tag zusammen.
 * Wird vom Datei-Import (Web-App) und vom direkten Lesen aus Apple Health (iPhone-App) gemeinsam benutzt.
 * iPhone und Apple Watch zählen teils dieselben Schritte. Darum wird pro Tag die Quelle mit den meisten Schritten genommen.
 */
export function healthCollector() {
  const perSource: Record<string, Record<string, number>> = {}; // Tag → Quelle → Schritte
  type Night = { start: number; end: number; asleep: number; awake: number; deep: number; rem: number; core: number; inBed: number };
  const nights: Record<string, Record<string, Night>> = {}; // Morgen → Quelle → Nacht
  const rhr: Record<string, number[]> = {};
  const hrv: Record<string, number[]> = {};
  const weights: Record<string, number> = {};
  const period = new Set<string>();

  return {
    step(date: string, src: string, n: number) {
      if (!n) return;
      const day = (perSource[date] = perSource[date] ?? {});
      day[src] = (day[src] ?? 0) + n;
    },
    rhr: (date: string, v: number) => void (rhr[date] ??= []).push(v),
    hrv: (date: string, v: number) => void (hrv[date] ??= []).push(v),
    weight(date: string, kg: number) {
      if (kg > 20) weights[date] = Math.round(kg * 10) / 10;
    },
    period: (date: string) => void period.add(date),
    /** val enthält „InBed“, „Awake“, „Deep“, „REM“, „Core“ oder nur „Asleep“ */
    sleep(st: Date, en: Date, val: string, src: string) {
      const min = (en.getTime() - st.getTime()) / 60000;
      if (!(min > 0) || min > 16 * 60) return;
      // Nacht gehört zum Morgen, an dem man aufwacht (Ende vor 18 Uhr = dieser Tag)
      const morning = new Date(en);
      if (morning.getHours() >= 18) morning.setDate(morning.getDate() + 1);
      const key = localKey(morning);
      const n = ((nights[key] ??= {})[src] ??= { start: st.getTime(), end: en.getTime(), asleep: 0, awake: 0, deep: 0, rem: 0, core: 0, inBed: 0 });
      n.start = Math.min(n.start, st.getTime());
      n.end = Math.max(n.end, en.getTime());
      if (/InBed/.test(val)) n.inBed += min;
      else if (/Awake/.test(val)) n.awake += min;
      else {
        n.asleep += min;
        if (/Deep/.test(val)) n.deep += min;
        else if (/REM/.test(val)) n.rem += min;
        else if (/Core/.test(val)) n.core += min;
      }
    },
    result(): HealthResult {
      const steps: Record<string, number> = {};
      for (const [d, src] of Object.entries(perSource)) steps[d] = Math.round(Math.max(...Object.values(src)));
      const sleep: SleepEntry[] = [];
      for (const [d, bySrc] of Object.entries(nights)) {
        // Quelle mit den meisten geschlafenen Minuten (meist die Uhr); nur „im Bett“ als Notlösung
        const best = Object.values(bySrc).sort((x, y) => y.asleep - x.asleep || y.inBed - x.inBed)[0];
        const asleep = Math.round(best.asleep || best.inBed);
        if (asleep < 60) continue;
        sleep.push({
          date: d,
          start: new Date(best.start).toISOString(),
          end: new Date(best.end).toISOString(),
          asleepMin: asleep,
          awakeMin: best.awake ? Math.round(best.awake) : undefined,
          stages: best.deep + best.rem + best.core > 0 ? { deep: Math.round(best.deep), rem: Math.round(best.rem), core: Math.round(best.core) } : undefined,
          source: 'health',
        });
      }
      const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
      const vitals: HealthResult['vitals'] = {};
      for (const [d, v] of Object.entries(rhr)) (vitals[d] ??= {}).rhr = Math.round(avg(v));
      for (const [d, v] of Object.entries(hrv)) (vitals[d] ??= {}).hrv = Math.round(avg(v));
      return {
        steps,
        sleep: sleep.sort((x, y) => x.date.localeCompare(y.date)),
        vitals,
        weights: Object.entries(weights).map(([date, kg]) => ({ date, kg })).sort((x, y) => x.date.localeCompare(y.date)),
        periodDays: [...period].sort(),
      };
    },
  };
}

/** Liest Schritte, Schlaf, Ruhepuls, HRV, Gewicht und Periode aus dem Health-Export. */
export async function importFromHealth(file: File, onProgress?: Progress): Promise<HealthResult> {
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

  const c = healthCollector();
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  const re = /<Record type="HK(?:QuantityTypeIdentifier(StepCount|RestingHeartRate|HeartRateVariabilitySDNN|BodyMass)|CategoryTypeIdentifier(SleepAnalysis|MenstrualFlow))"([^>]*)>/g;
  const attr = (a: string, k: string) => new RegExp(`${k}="([^"]*)"`).exec(a)?.[1];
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
      const kind = m[1] ?? m[2];
      const a = m[3];
      const startS = attr(a, 'startDate');
      if (!startS) continue;
      const date = startS.slice(0, 10);
      const val = attr(a, 'value') ?? '';
      const src = attr(a, 'sourceName') ?? '?';
      if (kind === 'StepCount') c.step(date, src, Number(val));
      else if (kind === 'RestingHeartRate') c.rhr(date, Number(val));
      else if (kind === 'HeartRateVariabilitySDNN') c.hrv(date, Number(val));
      else if (kind === 'BodyMass') c.weight(date, attr(a, 'unit') === 'lb' ? Number(val) * 0.4536 : Number(val));
      else if (kind === 'MenstrualFlow') {
        if (!/None/.test(val)) c.period(date);
      } else if (kind === 'SleepAnalysis') c.sleep(parseHealthDate(startS), parseHealthDate(attr(a, 'endDate') ?? startS), val, src);
    }
    const cut = Math.max(lastEnd, text.lastIndexOf('<'));
    carry = text.slice(cut).slice(-4000);
  }
  return c.result();
}

/** Aus Periodentagen die Starttage machen (Lücke von mehr als 3 Tagen = neue Periode) */
export function periodStarts(days: string[]) {
  const out: string[] = [];
  let prev = 0;
  for (const d of days) {
    const t = Date.parse(d);
    if (!prev || t - prev > 3 * 86400000) out.push(d);
    prev = t;
  }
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

/** Gelesene Health-Werte in die App-Daten übernehmen. Von Hand Eingetragenes bleibt, ältere Health-Werte werden ersetzt. */
export function mergeHealth(d: AppData, r: HealthResult): AppData {
  const sleep = d.sleep.filter((x) => x.source === 'manual' || !r.sleep.some((y) => y.date === x.date));
  for (const e of r.sleep) if (!sleep.some((x) => x.date === e.date)) sleep.push(e);
  const vitals = { ...d.vitals };
  for (const [k, v] of Object.entries(r.vitals)) vitals[k] = { ...vitals[k], ...v };
  const weights = [...d.bodyWeights.filter((x) => !r.weights.some((y) => y.date === x.date)), ...r.weights].sort((a, b) => a.date.localeCompare(b.date));
  const starts = periodStarts(r.periodDays);
  return {
    ...d,
    steps: { ...d.steps, ...r.steps },
    sleep: sleep.sort((a, b) => a.date.localeCompare(b.date)),
    vitals,
    bodyWeights: weights,
    cycle: starts.length ? { ...d.cycle, enabled: true, starts: [...new Set([...d.cycle.starts, ...starts])].sort() } : d.cycle,
  };
}

/** Kurze Zusammenfassung, was übernommen wurde */
export function healthSummary(r: HealthResult) {
  return (
    [
      `${Object.keys(r.steps).length} Tage Schritte`,
      r.sleep.length ? `${r.sleep.length} Nächte Schlaf` : '',
      Object.keys(r.vitals).length ? `${Object.keys(r.vitals).length} Tage Ruhepuls/HRV` : '',
      r.weights.length ? `${r.weights.length} Gewichtswerte` : '',
      r.periodDays.length ? `${periodStarts(r.periodDays).length} Perioden` : '',
    ]
      .filter(Boolean)
      .join(', ') + ' übernommen.'
  );
}
