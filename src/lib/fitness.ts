// Langzeit-Werte: VO2max, Wettkampfprognose, Fitness/Ermüdung/Form, gleiche Strecke.
import {
  activeSeconds,
  elevation,
  gradeAdjusted,
  haversine,
  hrStats,
  maxHrOf,
  trackDistance,
  trainingLoad,
} from './analysis';
import { dateKey } from './format';
import { SPORTS } from './sports';
import { Profile, Workout } from './store';

// ---------- VO2max (nach Jack Daniels, mit Puls statt Wettkampf) ----------

/** Sauerstoffbedarf (ml/kg/min) bei Tempo v (Meter pro Minute) */
const vo2AtSpeed = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;
/** Anteil der VO2max, den man über t Minuten durchhalten kann */
const sustainable = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);

/**
 * Geschätzte VO2max aus einem Lauf: Tempo (steigungsbereinigt) und Puls.
 * Der Pulsanteil vom Maximum entspricht ungefähr dem genutzten Anteil der VO2max (Swain).
 */
export function vo2FromWorkout(w: Workout, p: Profile): number | null {
  if (!SPORTS[w.type].pace || !SPORTS[w.type].gps || w.track.length < 20) return null;
  const secs = activeSeconds(w);
  const dist = trackDistance(w.track);
  if (secs < 15 * 60 || dist < 2000) return null;
  const s = hrStats(w.hr);
  if (!s) return null;
  const el = elevation(w.track, w.dem);
  const gap = el ? gradeAdjusted(w.track, el.series) : null;
  const v = ((dist * (gap?.ratio ?? 1)) / secs) * 60;
  const pct = (s.avg / maxHrOf(p) - 0.37) / 0.64;
  if (pct < 0.5 || pct > 1.05) return null;
  const est = vo2AtSpeed(v) / pct;
  return est >= 20 && est <= 85 ? Math.round(est * 10) / 10 : null;
}

/** Aktuelle VO2max: Mittel der Läufe der letzten 30 Tage, längere Läufe zählen mehr. */
export function currentVo2(workouts: Workout[], p: Profile, at = Date.now()) {
  let sum = 0;
  let weight = 0;
  for (const w of workouts) {
    const t = Date.parse(w.startedAt);
    if (!w.finishedAt || t > at || at - t > 30 * 86400000) continue;
    const v = vo2FromWorkout(w, p);
    if (v === null) continue;
    const wt = activeSeconds(w);
    sum += v * wt;
    weight += wt;
  }
  return weight ? Math.round((sum / weight) * 10) / 10 : null;
}

/** Verlauf der VO2max: Wert am Ende jeder der letzten n Wochen */
export function vo2History(workouts: Workout[], p: Profile, weeks = 26) {
  const out: { x: number; y: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const at = Date.now() - i * 7 * 86400000;
    const v = currentVo2(workouts, p, at);
    if (v !== null) out.push({ x: at, y: v });
  }
  return out;
}

/** Zielzeit (Sekunden) für eine Strecke bei gegebener VO2max */
export function predictTime(vo2max: number, meters: number) {
  let lo = 1, hi = 600; // Minuten
  for (let k = 0; k < 60; k++) {
    const t = (lo + hi) / 2;
    const need = vo2AtSpeed(meters / t) / sustainable(t);
    if (need > vo2max) lo = t;
    else hi = t;
  }
  return Math.round(((lo + hi) / 2) * 60);
}

export const RACES = [
  { m: 5000, label: '5 km' },
  { m: 10000, label: '10 km' },
  { m: 21097.5, label: 'Halbmarathon' },
  { m: 42195, label: 'Marathon' },
];

export function vo2Label(v: number, p: Profile) {
  // grobe Einordnung, Frauen etwa 5 Punkte niedriger
  const x = v + (p.sex === 'w' ? 5 : 0) + Math.max(0, p.age - 30) * 0.3;
  if (x >= 55) return 'sehr gut';
  if (x >= 48) return 'gut';
  if (x >= 42) return 'durchschnittlich';
  return 'ausbaufähig';
}

// ---------- Fitness, Ermüdung, Form ----------

/** Belastung eines Trainings: mit Puls TRIMP, ohne Puls geschätzt über Dauer und Sportart */
export function workoutLoad(w: Workout, p: Profile) {
  if (w.hr.length > 30) return trainingLoad(w.hr, p);
  const min = activeSeconds(w) / 60;
  return Math.round(min * SPORTS[w.type].met * 0.12);
}

/**
 * Fitness (42-Tage-Schnitt), Ermüdung (7-Tage-Schnitt) und Form (Fitness − Ermüdung),
 * wie bei Strava „Fitness & Freshness“ bzw. TrainingPeaks.
 */
export function fitnessCurve(workouts: Workout[], p: Profile, days = 90) {
  const loads: Record<string, number> = {};
  let first = Date.now();
  for (const w of workouts) {
    if (!w.finishedAt) continue;
    const d = dateKey(new Date(w.startedAt));
    loads[d] = (loads[d] ?? 0) + workoutLoad(w, p);
    first = Math.min(first, Date.parse(w.startedAt));
  }
  const kF = Math.exp(-1 / 42);
  const kE = Math.exp(-1 / 7);
  let fit = 0;
  let fat = 0;
  const series: { x: number; fit: number; fat: number; form: number }[] = [];
  const start = new Date(Math.min(first, Date.now() - days * 86400000));
  start.setHours(12, 0, 0, 0);
  for (let t = start.getTime(); t <= Date.now(); t += 86400000) {
    const form = fit - fat; // Form = Stand vom Vortag
    const l = loads[dateKey(new Date(t))] ?? 0;
    fit = fit * kF + l * (1 - kF);
    fat = fat * kE + l * (1 - kE);
    if (Date.now() - t <= days * 86400000) series.push({ x: t, fit, fat, form });
  }
  const last = series[series.length - 1];
  return { series, fit: last?.fit ?? 0, fat: last?.fat ?? 0, form: last ? last.fit - last.fat : 0 };
}

export function formLabel(form: number, fit: number) {
  if (fit < 5) return { text: 'Noch zu wenig Daten', tip: 'Nach ein paar Wochen Training zeigt die Kurve, wie du in Form bist.', color: '#6B7280' };
  if (form > 10) return { text: 'Frisch', tip: 'Gut erholt. Ideal für einen Wettkampf oder ein hartes Training.', color: '#16A34A' };
  if (form > -10) return { text: 'Ausgewogen', tip: 'Belastung und Erholung sind im Gleichgewicht.', color: '#2563EB' };
  if (form > -30) return { text: 'Im Aufbau', tip: 'Du trainierst mehr als sonst, so wirst du fitter. Achte auf Schlaf und Erholung.', color: '#D97706' };
  return { text: 'Sehr ermüdet', tip: 'Deutlich mehr Belastung als gewohnt. Plane ein paar lockere Tage ein, sonst steigt das Verletzungsrisiko.', color: '#DC2626' };
}

// ---------- Gleiche Strecke ----------

function sample(track: Workout['track'], n: number) {
  if (track.length <= n) return track;
  return Array.from({ length: n }, (_, k) => track[Math.round((k * (track.length - 1)) / (n - 1))]);
}

/** Liegen zwei Strecken übereinander? Start, Ziel, Länge und Verlauf müssen passen. */
export function sameRoute(a: Workout, b: Workout) {
  if (a.track.length < 10 || b.track.length < 10) return false;
  const da = trackDistance(a.track);
  const db = trackDistance(b.track);
  if (Math.abs(da - db) > Math.max(300, da * 0.08)) return false;
  if (haversine(a.track[0], b.track[0]) > 200) return false;
  if (haversine(a.track[a.track.length - 1], b.track[b.track.length - 1]) > 200) return false;
  const sa = sample(a.track, 30);
  const sb = sample(b.track, 200);
  const ok = sa.filter((p) => sb.some((q) => haversine(p, q) < 80)).length;
  return ok / sa.length >= 0.9;
}

/** Frühere Läufe auf derselben Strecke (inkl. diesem), schnellster zuerst markiert */
export function routeHistory(w: Workout, all: Workout[], p: Profile) {
  const same = all.filter((x) => x.finishedAt && x.type === w.type && (x.id === w.id || sameRoute(w, x)));
  return same
    .map((x) => {
      const secs = activeSeconds(x);
      const dist = trackDistance(x.track);
      return { id: x.id, date: x.startedAt, secs, dist, hr: hrStats(x.hr)?.avg ?? null, load: x.hr.length ? trainingLoad(x.hr, p) : null };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}


/**
 * Fitnessalter: das Alter, in dem der Durchschnitt deines Geschlechts deine VO2max hat.
 * Grobe Normwerte (nach HUNT-Fitnessstudie, NTNU): Männer ca. 54 mit 20 Jahren, Frauen ca. 45, etwa −0,4 bzw. −0,33 pro Jahr.
 */
export function fitnessAge(vo2: number, p: Profile) {
  const w = p.sex === 'w';
  const at20 = w ? 45 : 54;
  const slope = w ? 0.33 : 0.4;
  const age = 20 + (at20 - vo2) / slope;
  return Math.round(Math.max(18, Math.min(90, age)));
}
