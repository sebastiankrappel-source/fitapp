// Export eines Trainings als GPX oder FIT, z. B. zum Hochladen bei Strava.
// Beide Formate enthalten Strecke, Höhe, Zeit und (falls vorhanden) Puls.

import { Platform } from 'react-native';

import { cumulativeDistance } from './analysis';
import { minMax } from './format';
import { shareFile } from './nativeFiles';
import { SPORTS } from './sports';
import { HrSample, Workout } from './store';

/** Echte Uhrzeit (ms) für eine Sekunde „aktive Zeit“: Pausen werden anhand der Abschnitte nachgebildet. */
function timeMapper(w: Workout) {
  const start = Date.parse(w.startedAt);
  const total = w.finishedAt ? (Date.parse(w.finishedAt) - start) / 1000 : 0;
  const active = total - w.pausedMs / 1000;
  // Ohne genaue Pausenzeitpunkte verteilen wir die Pausen auf die Abschnittswechsel.
  const segStarts = new Map<number, number>();
  w.track.forEach((p) => !segStarts.has(p.seg) && segStarts.set(p.seg, p.t));
  const gaps = segStarts.size - 1;
  const pausePerGap = gaps > 0 ? Math.max(0, total - active) / gaps : 0;
  return (t: number, seg = 0) => start + (t + pausePerGap * Math.max(0, [...segStarts.keys()].indexOf(seg))) * 1000;
}

/** Puls zu einer Sekunde (nächster Wert innerhalb von 5 s). */
function hrAt(hr: HrSample[], t: number) {
  let best: HrSample | undefined;
  for (const s of hr) {
    if (Math.abs(s.t - t) <= 5 && (!best || Math.abs(s.t - t) < Math.abs(best.t - t))) best = s;
    if (s.t > t + 5) break;
  }
  return best?.bpm;
}

function fileName(w: Workout, ext: string) {
  const d = new Date(w.startedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${w.name.replace(/[^\wäöüÄÖÜß-]+/g, '_')}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.${ext}`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- GPX ----------

export function toGpx(w: Workout) {
  const at = timeMapper(w);
  const segs = new Map<number, string[]>();
  w.track.forEach((p) => {
    const bpm = hrAt(w.hr, p.t);
    const pt =
      `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">` +
      (p.alt !== undefined ? `<ele>${p.alt.toFixed(1)}</ele>` : '') +
      `<time>${new Date(at(p.t, p.seg)).toISOString()}</time>` +
      (bpm ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${bpm}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : '') +
      `</trkpt>`;
    if (!segs.has(p.seg)) segs.set(p.seg, []);
    segs.get(p.seg)!.push(pt);
  });
  const type = ({ run: 'running', trailrun: 'running', ride: 'cycling', roadbike: 'cycling', mtb: 'cycling', walk: 'walking', nordicwalk: 'walking', hike: 'hiking' } as Record<string, string>)[w.type] ?? 'other';
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="FitApp" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
<metadata><time>${w.startedAt}</time></metadata>
<trk><name>${esc(w.name)}</name><type>${type}</type>
${[...segs.values()].map((pts) => `<trkseg>\n${pts.join('\n')}\n</trkseg>`).join('\n')}
</trk>
</gpx>
`;
}

// ---------- FIT (Garmin-Format, binär) ----------

const FIT_EPOCH = Date.UTC(1989, 11, 31) / 1000;
const fitTime = (ms: number) => Math.round(ms / 1000 - FIT_EPOCH);
const semi = (deg: number) => Math.round(deg * (2 ** 31 / 180));

/** Kleiner FIT-Schreiber: nur die Nachrichten, die Strava & Co. für eine Aktivität brauchen. */
class FitWriter {
  private bytes: number[] = [];
  private defined = new Set<number>();

  private u8(v: number) { this.bytes.push(v & 0xff); }
  private u16(v: number) { this.u8(v); this.u8(v >> 8); }
  private u32(v: number) { this.u16(v & 0xffff); this.u16((v >>> 16) & 0xffff); }
  private s32(v: number) { this.u32(v >>> 0); }

  /** fields: [Feldnummer, Größe in Bytes, Basistyp] */
  define(local: number, global: number, fields: [number, number, number][]) {
    this.u8(0x40 | local);
    this.u8(0); // reserviert
    this.u8(0); // Little Endian
    this.u16(global);
    this.u8(fields.length);
    fields.forEach(([n, size, type]) => { this.u8(n); this.u8(size); this.u8(type); });
    this.defined.add(local);
  }

  /** values passend zu den definierten Feldern; null = „ungültig“ */
  write(local: number, fields: [number, number, number][], values: (number | null)[]) {
    this.u8(local);
    fields.forEach(([, size, type], i) => {
      const v = values[i];
      if (size === 1) this.u8(v ?? 0xff);
      else if (size === 2) this.u16(v ?? 0xffff);
      else if (type === 0x85) v === null ? this.u32(0x7fffffff) : this.s32(v);
      else this.u32(v ?? 0xffffffff);
    });
  }

  build() {
    const data = this.bytes;
    const header = [14, 0x20, 0x08, 0x08, 0, 0, 0, 0, 0x2e, 0x46, 0x49, 0x54, 0, 0]; // ".FIT"
    const len = data.length;
    header[4] = len & 0xff; header[5] = (len >> 8) & 0xff; header[6] = (len >> 16) & 0xff; header[7] = (len >>> 24) & 0xff;
    const hcrc = fitCrc(header.slice(0, 12));
    header[12] = hcrc & 0xff; header[13] = hcrc >> 8;
    const all = [...header, ...data];
    const crc = fitCrc(all);
    all.push(crc & 0xff, crc >> 8);
    return new Uint8Array(all);
  }
}

function fitCrc(bytes: number[]) {
  const t = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];
  let crc = 0;
  for (const b of bytes) {
    let tmp = t[crc & 0xf]; crc = (crc >> 4) & 0x0fff; crc = crc ^ tmp ^ t[b & 0xf];
    tmp = t[crc & 0xf]; crc = (crc >> 4) & 0x0fff; crc = crc ^ tmp ^ t[(b >> 4) & 0xf];
  }
  return crc;
}

// Basistypen
const ENUM = 0x00, U8 = 0x02, U16 = 0x84, S32 = 0x85, U32 = 0x86;

export function toFit(w: Workout) {
  const at = timeMapper(w);
  const f = new FitWriter();
  const start = Date.parse(w.startedAt);
  const end = w.finishedAt ? Date.parse(w.finishedAt) : Date.now();
  const cum = cumulativeDistance(w.track);
  const dist = cum.length ? cum[cum.length - 1] : 0;
  const activeMs = end - start - w.pausedMs;
  const sport = ({ run: 1, trailrun: 1, treadmill: 1, walk: 11, nordicwalk: 11, hike: 17, ride: 2, roadbike: 2, mtb: 2, spinning: 2, swim: 5, openwater: 5, rowing: 15, xcski: 12, ski: 13, snowboard: 14 } as Record<string, number>)[w.type] ?? 0;
  const bpms = w.hr.map((h) => h.bpm);
  const avgHr = bpms.length ? Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length) : null;
  const maxHr = bpms.length ? minMax(bpms).max : null;

  // file_id
  const FID: [number, number, number][] = [[0, 1, ENUM], [1, 2, U16], [2, 2, U16], [4, 4, U32]];
  f.define(0, 0, FID);
  f.write(0, FID, [4 /* Aktivität */, 255 /* Entwicklung */, 0, fitTime(start)]);

  // Event: Start
  const EV: [number, number, number][] = [[253, 4, U32], [0, 1, ENUM], [1, 1, ENUM]];
  f.define(1, 21, EV);
  f.write(1, EV, [fitTime(start), 0 /* timer */, 0 /* start */]);

  // record: Zeit, Position, Distanz (cm), Höhe, Puls
  const REC: [number, number, number][] = [[253, 4, U32], [0, 4, S32], [1, 4, S32], [5, 4, U32], [2, 2, U16], [3, 1, U8]];
  f.define(2, 20, REC);
  if (w.track.length) {
    w.track.forEach((p, i) => {
      const bpm = hrAt(w.hr, p.t);
      f.write(2, REC, [
        fitTime(at(p.t, p.seg)), semi(p.lat), semi(p.lon), Math.round(cum[i] * 100),
        p.alt !== undefined ? Math.round((p.alt + 500) * 5) : null, bpm ?? null,
      ]);
    });
  } else {
    // Indoor: nur Puls
    w.hr.forEach((h) => f.write(2, REC, [fitTime(start + h.t * 1000), null, null, null, null, h.bpm]));
  }

  // Event: Stopp
  f.write(1, EV, [fitTime(end), 0, 4 /* stop_all */]);

  // lap + session: Zeitstempel, Start, Gesamtzeit (ms), Bewegungszeit (ms), Distanz (cm), Sport, Ø/Max-Puls
  const SUM: [number, number, number][] = [[253, 4, U32], [2, 4, U32], [7, 4, U32], [8, 4, U32], [9, 4, U32], [0, 1, ENUM], [1, 1, ENUM]];
  const lapFields: [number, number, number][] = [...SUM.slice(0, 5), [25, 1, ENUM], [15, 1, U8], [16, 1, U8]];
  f.define(3, 19, lapFields);
  f.write(3, lapFields, [fitTime(end), fitTime(start), end - start, activeMs, Math.round(dist * 100), sport, avgHr, maxHr]);

  const sesFields: [number, number, number][] = [...SUM.slice(0, 5), [5, 1, ENUM], [16, 1, U8], [17, 1, U8], [26, 2, U16], [25, 2, U16]];
  f.define(4, 18, sesFields);
  f.write(4, sesFields, [fitTime(end), fitTime(start), end - start, activeMs, Math.round(dist * 100), sport, avgHr, maxHr, 1, 0]);

  // activity
  const ACT: [number, number, number][] = [[253, 4, U32], [0, 4, U32], [1, 2, U16], [2, 1, ENUM], [3, 1, ENUM], [4, 1, ENUM]];
  f.define(5, 34, ACT);
  f.write(5, ACT, [fitTime(end), activeMs, 1, 0, 26 /* activity */, 1 /* stop */]);

  return f.build();
}

/** Datei teilen (iPhone: Teilen-Menü, z. B. an Strava oder „In Dateien sichern“) oder herunterladen. */
export async function shareWorkout(w: Workout, format: 'gpx' | 'fit') {
  const name = fileName(w, format);
  if (Platform.OS !== 'web') {
    await shareFile(name, format === 'gpx' ? toGpx(w) : toFit(w), format === 'gpx' ? 'application/gpx+xml' : 'application/octet-stream');
    return;
  }
  const blob =
    format === 'gpx'
      ? new Blob([toGpx(w)], { type: 'application/gpx+xml' })
      : new Blob([toFit(w)], { type: 'application/octet-stream' });
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Für die Anzeige: Gibt es überhaupt etwas zu exportieren? */
export function canExport(w: Workout) {
  return SPORTS[w.type].gps ? w.track.length > 1 : w.hr.length > 0;
}
