import { minMax } from './format';
import { SPORTS } from './sports';
// Berechnungen für die Trainings-Auswertung

import { AppData, HrSample, Profile, TrackPoint, Workout } from './store';

type LatLon = { lat: number; lon: number };
export type Point = { x: number; y: number };

// ---------- Strecke ----------

/** Entfernung zwischen zwei GPS-Punkten in Metern. */
export function haversine(a: LatLon, b: LatLon) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Zwischenspeicher pro Strecke: Strecken ändern sich nach dem Speichern nicht mehr (neue Daten = neues Array),
 * deshalb können aufwendige Auswertungen am Array hängen bleiben und werden nur einmal gerechnet.
 */
function cached<A extends object, R>(fn: (a: A) => R): (a: A) => R {
  const cache = new WeakMap<A, { n: number; r: R }>();
  return (a: A) => {
    const n = Array.isArray(a) ? a.length : 0;
    const hit = cache.get(a);
    if (hit && hit.n === n) return hit.r; // live wächst das Array weiter, dann neu rechnen
    const r = fn(a);
    cache.set(a, { n, r });
    return r;
  };
}

/** Zurückgelegte Distanz bis zu jedem Punkt (Pausen-Lücken zählen nicht). */
export const cumulativeDistance = cached(cumulativeDistanceRaw);
function cumulativeDistanceRaw(track: TrackPoint[]) {
  const out: number[] = [];
  let d = 0;
  track.forEach((p, i) => {
    if (i > 0 && p.seg === track[i - 1].seg) d += haversine(track[i - 1], p);
    out.push(d);
  });
  return out;
}

export function trackDistance(track: TrackPoint[]) {
  const cum = cumulativeDistance(track);
  return cum.length ? cum[cum.length - 1] : 0;
}

/** Aktuelle Geschwindigkeit (m/s) aus den letzten `window` Sekunden. */
export function recentSpeed(track: TrackPoint[], window = 20) {
  if (track.length < 2) return 0;
  const last = track[track.length - 1];
  let i = track.length - 1;
  while (i > 0 && last.t - track[i - 1].t <= window && track[i - 1].seg === last.seg) i--;
  const part = track.slice(i);
  const dt = last.t - part[0].t;
  return dt >= 5 ? trackDistance(part) / dt : 0;
}

/** Geschwindigkeit (m/s) über die Zeit, geglättet über `window` Sekunden. */
export function speedSeries(track: TrackPoint[], window = 30): Point[] {
  const cum = cumulativeDistance(track);
  const out: Point[] = [];
  let j = 0;
  for (let i = 0; i < track.length; i++) {
    while (track[i].t - track[j].t > window) j++;
    const dt = track[i].t - track[j].t;
    if (dt >= 10) out.push({ x: track[i].t, y: (cum[i] - cum[j]) / dt });
  }
  return out;
}

export type Split = { km: number; distance: number; seconds: number; avgHr?: number };

/** Zwischenzeiten pro Kilometer. */
export function kmSplits(track: TrackPoint[], hr: HrSample[]): Split[] {
  if (track.length < 2) return [];
  const cum = cumulativeDistance(track);
  const out: Split[] = [];
  const make = (distance: number, t0: number, t1: number): Split => {
    const s = hr.filter((x) => x.t >= t0 && x.t < t1);
    return {
      km: out.length + 1,
      distance,
      seconds: t1 - t0,
      avgHr: s.length ? Math.round(s.reduce((a, b) => a + b.bpm, 0) / s.length) : undefined,
    };
  };
  let startT = track[0].t;
  let next = 1000;
  for (let i = 1; i < track.length; i++) {
    while (cum[i] >= next) {
      const d0 = cum[i - 1];
      const d1 = cum[i];
      const f = d1 > d0 ? (next - d0) / (d1 - d0) : 1;
      const tCross = track[i - 1].t + f * (track[i].t - track[i - 1].t);
      out.push(make(1000, startT, tCross));
      startT = tCross;
      next += 1000;
    }
  }
  const rest = cum[cum.length - 1] - (next - 1000);
  if (rest > 50) out.push(make(rest, startT, track[track.length - 1].t));
  return out;
}

/** Strecke eines Trainings in Metern: GPS-Spur oder von Hand eingetragen */
export function distanceOf(w: Workout) {
  return w.track.length > 1 ? trackDistance(w.track) : (w.manualKm ?? 0) * 1000;
}

// ---------- Zeit ----------

/** Aktive Trainingszeit in Sekunden (ohne Pausen). */
export function activeSeconds(w: Workout, now = Date.now()) {
  const end = w.finishedAt ? Date.parse(w.finishedAt) : now;
  const pausedNow = w.pausedAt && !w.finishedAt ? now - Date.parse(w.pausedAt) : 0;
  return Math.max(0, (end - Date.parse(w.startedAt) - w.pausedMs - pausedNow) / 1000);
}

// ---------- Puls ----------

/** Profil mit dem zuletzt eingetragenen Körpergewicht. */
export function effectiveProfile(data: AppData): Profile {
  const last = [...data.bodyWeights].sort((a, b) => a.date.localeCompare(b.date)).pop();
  return { ...data.profile, weightKg: last?.kg ?? data.profile.weightKg };
}

/** Maximalpuls: eingetragen oder geschätzt (Formel nach Tanaka: 208 − 0,7 × Alter). */
export function maxHrOf(p: Profile) {
  return p.maxHr > 0 ? p.maxHr : Math.round(208 - 0.7 * p.age);
}

export const ZONES = [
  { name: 'Zone 1', label: 'Erholung', from: 0.5, color: '#94A3B8', tip: 'sehr locker, Aufwärmen und Regeneration' },
  { name: 'Zone 2', label: 'Grundlage', from: 0.6, color: '#3B82F6', tip: 'lockere Ausdauer, baut die Basis auf' },
  { name: 'Zone 3', label: 'Aerob', from: 0.7, color: '#22C55E', tip: 'zügig, verbessert die Ausdauerleistung' },
  { name: 'Zone 4', label: 'Schwelle', from: 0.8, color: '#F97316', tip: 'hart, erhöht das Tempo auf Dauer' },
  { name: 'Zone 5', label: 'Maximum', from: 0.9, color: '#EF4444', tip: 'maximal, nur kurze Intervalle' },
];

/** Ab welchem Puls (bpm) jede Zone beginnt: eigene Werte aus dem Profil oder automatisch aus dem Maximalpuls. */
export function zoneStarts(p: Profile): number[] {
  const z = p.hrZones;
  if (z && z.length === ZONES.length && z.every((v, i) => v > 0 && (i === 0 || v > z[i - 1]))) return z;
  const max = maxHrOf(p);
  return ZONES.map((x) => Math.round(x.from * max));
}

export const customZones = (p: Profile) => zoneStarts(p) === p.hrZones;

/** Farbige Bereiche für Puls-Diagramme */
export function zoneBands(starts: number[], maxHr: number) {
  return ZONES.map((z, i) => ({ from: starts[i], to: starts[i + 1] ?? Math.max(maxHr, starts[i]) * 1.1, color: z.color }));
}

export function zoneIndex(bpm: number, starts: number[]) {
  for (let i = ZONES.length - 1; i > 0; i--) if (bpm >= starts[i]) return i;
  return 0;
}

/** Wie lange jeder Pulswert gilt (Lücken über 5 s zählen nicht). */
function sampleDurations(hr: HrSample[]) {
  return hr.map((s, i) => (i < hr.length - 1 ? Math.min(5, Math.max(0, hr[i + 1].t - s.t)) : 1));
}

export function hrStats(hr: HrSample[]) {
  if (!hr.length) return null;
  const d = sampleDurations(hr);
  const total = d.reduce((a, b) => a + b, 0) || 1;
  const avg = hr.reduce((s, x, i) => s + x.bpm * d[i], 0) / total;
  let max = 0;
  let min = Infinity;
  hr.forEach((s) => {
    max = Math.max(max, s.bpm);
    min = Math.min(min, s.bpm);
  });
  return { avg: Math.round(avg), max, min };
}

/** Sekunden pro Pulszone. */
export function zoneSeconds(hr: HrSample[], starts: number[]) {
  const out = ZONES.map(() => 0);
  const d = sampleDurations(hr);
  hr.forEach((s, i) => (out[zoneIndex(s.bpm, starts)] += d[i]));
  return out;
}

/** Trainingsbelastung (TRIMP nach Banister) – je höher, desto anstrengender. */
export function trainingLoad(hr: HrSample[], p: Profile) {
  const max = maxHrOf(p);
  const rest = p.restHr || 60;
  const [k1, k2] = p.sex === 'w' ? [0.86, 1.67] : [0.64, 1.92];
  const d = sampleDurations(hr);
  let sum = 0;
  hr.forEach((s, i) => {
    const r = Math.min(1, Math.max(0, (s.bpm - rest) / (max - rest)));
    sum += (d[i] / 60) * r * k1 * Math.exp(k2 * r);
  });
  return Math.round(sum);
}

export function loadLabel(load: number) {
  if (load < 50) return 'leicht';
  if (load < 120) return 'mittel';
  if (load < 250) return 'hart';
  return 'sehr hart';
}


/** Kalorien: mit Puls nach Keytel-Formel, sonst grob über den Energieumsatz der Sportart. */
export function calories(w: Workout, p: Profile, avgHr?: number) {
  const minutes = activeSeconds(w) / 60;
  const W = p.weightKg;
  const A = p.age;
  if (avgHr) {
    const perMin =
      p.sex === 'w'
        ? (-20.4022 + 0.4472 * avgHr - 0.1263 * W + 0.074 * A) / 4.184
        : (-55.0969 + 0.6309 * avgHr + 0.1988 * W + 0.2017 * A) / 4.184;
    return Math.max(0, Math.round(perMin * minutes));
  }
  return Math.round((SPORTS[w.type].met * W * minutes) / 60);
}

/**
 * Aerobe Entkopplung: Wie stark steigt der Puls in der 2. Hälfte bei gleichem Tempo?
 * Unter 5 % = gute Ausdauerbasis. Nur für Einheiten ab 20 Minuten.
 */
export function decoupling(track: TrackPoint[], hr: HrSample[]) {
  if (track.length < 10 || hr.length < 60) return null;
  const total = track[track.length - 1].t - track[0].t;
  if (total < 20 * 60) return null;
  const half = track[0].t + total / 2;
  const cum = cumulativeDistance(track);
  const k = track.findIndex((p) => p.t >= half);
  const avg = (list: HrSample[]) => list.reduce((a, b) => a + b.bpm, 0) / (list.length || 1);
  const hr1 = avg(hr.filter((s) => s.t < half));
  const hr2 = avg(hr.filter((s) => s.t >= half));
  const v1 = cum[k] / (track[k].t - track[0].t);
  const v2 = (cum[cum.length - 1] - cum[k]) / (track[track.length - 1].t - track[k].t);
  if (!hr1 || !hr2 || !v1 || !v2) return null;
  const ef1 = v1 / hr1;
  const ef2 = v2 / hr2;
  return ((ef1 - ef2) / ef1) * 100;
}

// ---------- Diagramm-Hilfen ----------

/** Reduziert viele Messpunkte auf höchstens `max` Punkte (Mittelwerte). */
export function downsample(points: Point[], max = 200): Point[] {
  if (points.length <= max) return points;
  const size = points.length / max;
  const out: Point[] = [];
  for (let i = 0; i < max; i++) {
    const slice = points.slice(Math.floor(i * size), Math.floor((i + 1) * size));
    if (slice.length) out.push({ x: slice[0].x, y: slice.reduce((a, b) => a + b.y, 0) / slice.length });
  }
  return out;
}

// ---------- Bestzeiten, Höhe, Effizienz ----------

export const EFFORT_DISTANCES = [
  { m: 400, label: '400 m' },
  { m: 1000, label: '1 km' },
  { m: 5000, label: '5 km' },
  { m: 10000, label: '10 km' },
  { m: 21097.5, label: 'Halbmarathon' },
  { m: 42195, label: 'Marathon' },
];

/** Schnellste Zeit (s) für jede Distanz innerhalb eines Trainings (gleitendes Fenster). */
export const bestEfforts = cached(bestEffortsRaw);
function bestEffortsRaw(track: TrackPoint[]) {
  const cum = cumulativeDistance(track);
  const total = cum.length ? cum[cum.length - 1] : 0;
  const out: { m: number; label: string; seconds: number }[] = [];
  for (const d of EFFORT_DISTANCES) {
    if (total < d.m) break;
    let best = Infinity;
    let j = 0;
    for (let i = 1; i < track.length; i++) {
      // j = letzter Punkt, ab dem bis i noch mindestens d.m liegen
      while (j + 1 < i && cum[i] - cum[j + 1] >= d.m) j++;
      if (cum[i] - cum[j] >= d.m) {
        // auf exakt d.m interpolieren
        const over = cum[i] - cum[j] - d.m;
        const segD = cum[j + 1] - cum[j] || 1;
        const tStart = track[j].t + (track[j + 1].t - track[j].t) * Math.min(1, over / segD);
        best = Math.min(best, track[i].t - tStart);
      }
    }
    if (best < Infinity && best > 0) out.push({ ...d, seconds: best });
  }
  return out;
}

/**
 * Höhe geglättet, Anstieg und Abstieg in Metern.
 * Mit `dem` (Höhen aus einem Geländemodell an einzelnen Punkten) wird statt der ungenauen GPS-Höhe diese genutzt.
 */
const elevCache = new WeakMap<TrackPoint[], { n: number; dem: unknown; r: ReturnType<typeof elevationRaw> }>();
export function elevation(track: TrackPoint[], dem?: { i: number[]; alt: number[] }) {
  const hit = elevCache.get(track);
  if (hit && hit.n === track.length && hit.dem === dem) return hit.r;
  const r = elevationRaw(track, dem);
  elevCache.set(track, { n: track.length, dem, r });
  return r;
}
function elevationRaw(track: TrackPoint[], dem?: { i: number[]; alt: number[] }) {
  const cumAll = cumulativeDistance(track);
  let xs: number[];
  let raw: number[];
  let win: number;
  let step: number;
  if (dem && dem.i.length >= 10) {
    xs = dem.i.map((i) => cumAll[i] ?? 0);
    raw = dem.alt;
    win = 1;
    step = 2;
  } else {
    const idx = track.map((p, i) => (p.alt !== undefined && p.alt !== null ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 10) return null;
    xs = idx.map((i) => cumAll[i]);
    raw = idx.map((i) => track[i].alt as number);
    win = 7;
    step = 3;
  }
  const smooth = raw.map((_, i) => {
    const part = raw.slice(Math.max(0, i - win), i + win + 1);
    return part.reduce((a, b) => a + b, 0) / part.length;
  });
  let up = 0, down = 0, ref = smooth[0];
  for (const a of smooth) {
    if (a - ref >= step) { up += a - ref; ref = a; }
    else if (ref - a >= step) { down += ref - a; ref = a; }
  }
  return {
    up: Math.round(up),
    down: Math.round(down),
    min: Math.round(minMax(smooth).min),
    max: Math.round(minMax(smooth).max),
    /** x = km, y = Höhe in m */
    series: smooth.map((y, i) => ({ x: xs[i] / 1000, y })),
    fromDem: !!(dem && dem.i.length >= 10),
  };
}

/** Höhe an einer Stelle (km) aus der Höhenkurve ablesen */
function altAt(series: Point[], km: number) {
  if (km <= series[0].x) return series[0].y;
  for (let i = 1; i < series.length; i++) {
    if (series[i].x >= km) {
      const a = series[i - 1], b = series[i];
      const f = (km - a.x) / (b.x - a.x || 1);
      return a.y + f * (b.y - a.y);
    }
  }
  return series[series.length - 1].y;
}

/**
 * Mehraufwand bergauf/bergab gegenüber flach (1 = flach). Kurve nach dem Prinzip, das auch Strava
 * für GAP nutzt (aus Puls-Daten vieler Läufer abgeleitet): bergauf teurer, leicht bergab etwas leichter,
 * steil bergab wieder anstrengender.
 */
export function gradeFactor(g: number) {
  const x = Math.max(-30, Math.min(30, g * 100));
  const f = 0.98462 + 0.030266 * x + 0.0018814 * x ** 2 - 3.3882e-6 * x ** 3 - 4.5704e-7 * x ** 4;
  return f / 0.98462;
}

/**
 * Steigungsbereinigtes Tempo: Wie viele Meter wären auf flacher Strecke "gleich anstrengend" gewesen?
 * Ergebnis: gesamt und pro Kilometer das Verhältnis flache Meter / echte Meter.
 */
const gapCache = new WeakMap<Point[], { track: TrackPoint[]; n: number; r: ReturnType<typeof gradeAdjustedRaw> }>();
export function gradeAdjusted(track: TrackPoint[], series: Point[]) {
  const hit = gapCache.get(series);
  if (hit && hit.track === track && hit.n === track.length) return hit.r;
  const r = gradeAdjustedRaw(track, series);
  gapCache.set(series, { track, n: track.length, r });
  return r;
}
function gradeAdjustedRaw(track: TrackPoint[], series: Point[]) {
  if (series.length < 2) return null;
  const cum = cumulativeDistance(track);
  let flat = 0;
  const perKm: { real: number; flat: number; rise: number }[] = [];
  let upM = 0, downM = 0, flatM = 0;
  for (let i = 1; i < track.length; i++) {
    const d = cum[i] - cum[i - 1];
    if (d <= 0) continue;
    const mid = (cum[i] + cum[i - 1]) / 2 / 1000;
    const g = (altAt(series, mid + 0.025) - altAt(series, mid - 0.025)) / 50;
    const f = d * gradeFactor(g);
    flat += f;
    if (g >= 0.03) upM += d;
    else if (g <= -0.03) downM += d;
    else flatM += d;
    const k = Math.floor(cum[i - 1] / 1000);
    perKm[k] = perKm[k] ?? { real: 0, flat: 0, rise: 0 };
    perKm[k].real += d;
    perKm[k].flat += f;
    perKm[k].rise += g * d;
  }
  const real = cum[cum.length - 1];
  if (real < 500) return null;
  // steilstes Stück über 200 m
  let steep = 0, steepAt = 0;
  const totalKm = real / 1000;
  for (let km = 0; km + 0.2 <= totalKm; km += 0.05) {
    const g = (altAt(series, km + 0.2) - altAt(series, km)) / 200;
    if (g > steep) { steep = g; steepAt = km; }
  }
  return {
    ratio: flat / real,
    perKm: Array.from(perKm, (k) => (k && k.real > 0 ? k.flat / k.real : 1)),
    /** Ø Steigung pro km (0.05 = 5 %) */
    gradeKm: Array.from(perKm, (k) => (k && k.real > 0 ? k.rise / k.real : 0)),
    /** Anteil der Strecke bergauf / flach / bergab (ab ±3 %) */
    share: { up: upM / real, flat: flatM / real, down: downM / real },
    steepest: steep >= 0.02 ? { grade: steep, km: steepAt } : null,
  };
}

/**
 * Steigung jetzt (für die Live-Anzeige): Höhenunterschied über die letzten ~150 m.
 * GPS-Höhe ist ungenau, daher Mittel aus mehreren Punkten an beiden Enden. null = zu wenig Daten.
 */
export function liveGrade(track: TrackPoint[], span = 150) {
  if (track.length < 8) return null;
  const pts: { d: number; alt: number }[] = [];
  let d = 0;
  for (let i = track.length - 1; i > 0 && d < span + 60; i--) {
    const p = track[i];
    if (p.alt !== undefined && p.alt !== null) pts.push({ d, alt: p.alt as number });
    d += haversine(track[i - 1], p);
  }
  if (d < span * 0.6 || pts.length < 8) return null;
  const n = Math.max(3, Math.floor(pts.length / 4));
  const near = pts.slice(0, n), far = pts.slice(-n);
  const avg = (a: { d: number; alt: number }[], k: 'd' | 'alt') => a.reduce((s, x) => s + x[k], 0) / a.length;
  const run = avg(far, 'd') - avg(near, 'd');
  if (run < 50) return null;
  const g = (avg(near, 'alt') - avg(far, 'alt')) / run;
  return Math.max(-0.3, Math.min(0.3, g));
}

/** Effizienz: Meter pro Herzschlag (Tempo geteilt durch Puls). Steigt der Wert bei gleicher Belastung, wirst du fitter. */
export function efficiency(track: TrackPoint[], hr: HrSample[]) {
  const s = hrStats(hr);
  if (!s || track.length < 10) return null;
  const secs = track[track.length - 1].t - track[0].t;
  if (secs < 10 * 60) return null;
  const metersPerMin = (trackDistance(track) / secs) * 60;
  return metersPerMin / s.avg;
}
