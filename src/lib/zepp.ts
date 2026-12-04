// Import aus der Zepp-App (Amazfit). Zepp kann alle Daten als ZIP mit CSV-Dateien exportieren
// (Profil › Einstellungen › Konto › Daten exportieren). Gelesen werden Schritte, Schlaf, Puls, Sport und Gewicht.
// Spaltennamen werden tolerant gesucht, weil sie je nach App-Version leicht anders heißen.

import { inflateSync, strFromU8 } from 'fflate';
import { Platform } from 'react-native';

import { pickFilesNative } from './nativeFiles';
import { BodyWeight, SleepEntry, SportType, Workout } from './store';

/** Eine gewählte Datei: Name und Inhalt als Bytes (Browser und iPhone-App gleich). */
export type PickedFile = { name: string; bytes: () => Promise<Uint8Array> };

export type ZeppResult = {
  steps: Record<string, number>;
  sleep: SleepEntry[];
  rhr: Record<string, number>;
  workouts: Workout[];
  weights: BodyWeight[];
  files: string[];
};

type Csv = { name: string; text: string };

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);

function readZip(file: { name: string }, bytes: Uint8Array): Csv[] {
  const buf = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (u32(buf, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error(`${file.name} ist keine gültige ZIP-Datei.`);
  const cdSize = u32(buf, eocd + 12);
  let p = u32(buf, eocd + 16);
  const end = p + cdSize;
  const out: Csv[] = [];
  while (p < end && u32(buf, p) === 0x02014b50) {
    const flags = u16(buf, p + 8);
    const method = u16(buf, p + 10);
    const comp = u32(buf, p + 20);
    const nameLen = u16(buf, p + 28), extraLen = u16(buf, p + 30), commentLen = u16(buf, p + 32);
    const local = u32(buf, p + 42);
    const name = strFromU8(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!/\.csv$/i.test(name)) continue;
    if (flags & 1)
      throw new Error('Die ZIP-Datei ist mit einem Passwort geschützt. Entpacke sie zuerst (in der Dateien-App lange drücken › Entpacken, Passwort aus der Zepp-Mail) und wähle dann die CSV-Dateien aus.');
    const start = local + 30 + u16(buf, local + 26) + u16(buf, local + 28);
    const raw = bytes.subarray(start, start + comp);
    out.push({ name, text: strFromU8(method === 8 ? inflateSync(raw) : raw) });
  }
  return out;
}

function parse(text: string) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const head = (lines[0] ?? '').split(',').map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((l) => {
    const c = l.split(',');
    const row: Record<string, string> = {};
    head.forEach((h, i) => (row[h] = (c[i] ?? '').trim()));
    return row;
  });
}
const pick = (r: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) if (r[k.toLowerCase()] !== undefined && r[k.toLowerCase()] !== '') return r[k.toLowerCase()];
  return undefined;
};
const toDate = (v?: string) => {
  if (!v) return null;
  if (/^\d{10,13}$/.test(v)) return new Date(Number(v) * (v.length === 10 ? 1000 : 1));
  const d = new Date(v.replace(' ', 'T').replace(/\+0000$/, 'Z'));
  return isNaN(d.getTime()) ? null : d;
};
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Zepp-Sportarten → App-Sportarten (häufigste Typen; Unbekanntes wird „Sonstiges“) */
const SPORT_MAP: Record<string, SportType> = {
  '1': 'run', '6': 'walk', '7': 'trailrun', '8': 'treadmill', '9': 'ride', '10': 'spinning', '12': 'elliptical',
  '14': 'swim', '15': 'openwater', '16': 'functional', '17': 'tennis', '18': 'soccer', '21': 'jumprope', '23': 'rowing',
  '52': 'strength', '60': 'yoga', '61': 'pilates',
};

export async function importZepp(files: PickedFile[]): Promise<ZeppResult> {
  const csvs: Csv[] = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) csvs.push(...readZip(f, await f.bytes()));
    else if (/\.csv$/i.test(f.name)) csvs.push({ name: f.name, text: strFromU8(await f.bytes()) });
  }
  if (!csvs.length) throw new Error('Keine CSV-Dateien gefunden. Wähle die ZIP-Datei oder die CSV-Dateien aus dem Zepp-Export.');
  const res: ZeppResult = { steps: {}, sleep: [], rhr: {}, workouts: [], weights: [], files: [] };
  const hrByDay: Record<string, number[]> = {};
  for (const c of csvs) {
    const n = c.name.toUpperCase();
    const rows = parse(c.text);
    if (!rows.length) continue;
    res.files.push(c.name.split('/').pop()!);
    if (n.includes('ACTIVITY') && !n.includes('MINUTE') && !n.includes('STAGE')) {
      for (const r of rows) {
        const d = pick(r, 'date'), s = Number(pick(r, 'steps'));
        if (d && s > 0) res.steps[d.slice(0, 10)] = Math.max(res.steps[d.slice(0, 10)] ?? 0, Math.round(s));
      }
    } else if (n.includes('SLEEP')) {
      for (const r of rows) {
        const deep = Number(pick(r, 'deepSleepTime', 'deepsleep')) || 0;
        const light = Number(pick(r, 'shallowSleepTime', 'lightsleep')) || 0;
        const rem = Number(pick(r, 'REMTime', 'rem')) || 0;
        const wake = Number(pick(r, 'wakeTime')) || 0;
        const st = toDate(pick(r, 'start')), en = toDate(pick(r, 'stop', 'end'));
        const asleep = deep + light + rem;
        if (!st || !en || asleep < 60) continue;
        res.sleep.push({ date: key(en), start: st.toISOString(), end: en.toISOString(), asleepMin: asleep, awakeMin: wake || undefined, stages: { deep, rem, core: light }, source: 'health' });
      }
    } else if (n.includes('HEARTRATE')) {
      for (const r of rows) {
        const d = pick(r, 'date') ?? pick(r, 'time')?.slice(0, 10);
        const bpm = Number(pick(r, 'heartRate', 'heartrate', 'bpm'));
        const t = pick(r, 'time') ?? '';
        // nur Nachtwerte (0–6 Uhr) für den Ruhepuls
        const hour = Number((/(\d{1,2}):\d{2}/.exec(t) ?? [])[1] ?? -1);
        if (d && bpm > 30 && bpm < 120 && hour >= 0 && hour < 6) (hrByDay[d.slice(0, 10)] ??= []).push(bpm);
      }
    } else if (n.includes('SPORT')) {
      for (const r of rows) {
        const st = toDate(pick(r, 'startTime', 'start'));
        const secs = Number(pick(r, 'sportTime', 'duration')) || 0;
        if (!st || secs < 60) continue;
        const dist = Number(pick(r, 'distance')) || 0;
        const type = SPORT_MAP[pick(r, 'type') ?? ''] ?? 'other';
        res.workouts.push({
          id: `zepp-${st.getTime()}`, type, name: `Zepp-Training`, startedAt: st.toISOString(), finishedAt: new Date(st.getTime() + secs * 1000).toISOString(),
          pausedMs: 0, exercises: [], hr: [], track: [], manualKm: dist > 0 ? Math.round(dist / 10) / 100 : undefined, note: 'Aus Zepp importiert',
        });
      }
    } else if (n.includes('BODY')) {
      for (const r of rows) {
        const d = toDate(pick(r, 'time', 'date'));
        const kg = Number(pick(r, 'weight'));
        if (d && kg > 20) res.weights.push({ date: key(d), kg: Math.round(kg * 10) / 10 });
      }
    }
  }
  // Ruhepuls: Mittel der niedrigsten 10 % der Nachtwerte
  for (const [d, v] of Object.entries(hrByDay)) {
    if (v.length < 5) continue;
    const low = [...v].sort((x, y) => x - y).slice(0, Math.max(3, Math.floor(v.length * 0.1)));
    res.rhr[d] = Math.round(low.reduce((x, y) => x + y, 0) / low.length);
  }
  return res;
}

export function pickFiles(): Promise<PickedFile[]> {
  if (Platform.OS !== 'web') return pickFilesNative(['application/zip', 'text/csv', 'text/comma-separated-values', 'public.zip-archive', 'public.comma-separated-values-text']);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.zip,.csv,application/zip,text/csv';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => {
      resolve([...(input.files ?? [])].map((f) => ({ name: f.name, bytes: async () => new Uint8Array(await f.arrayBuffer()) })));
      input.remove();
    };
    input.click();
  });
}
