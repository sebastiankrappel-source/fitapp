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

/** Zurückgelegte Distanz bis zu jedem Punkt (Pausen-Lücken zählen nicht). */
export function cumulativeDistance(track: TrackPoint[]) {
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

export function zoneIndex(bpm: number, maxHr: number) {
  const pct = bpm / maxHr;
  for (let i = ZONES.length - 1; i > 0; i--) if (pct >= ZONES[i].from) return i;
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
export function zoneSeconds(hr: HrSample[], maxHr: number) {
  const out = ZONES.map(() => 0);
  const d = sampleDurations(hr);
  hr.forEach((s, i) => (out[zoneIndex(s.bpm, maxHr)] += d[i]));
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
