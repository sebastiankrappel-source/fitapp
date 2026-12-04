// Tageswerte wie bei Whoop: Belastung (0–21), Erholung, Schlaf, Schlafbedarf und Kennzahlen für Dashboard und Trendansicht.
import { activeSeconds, distanceOf, effectiveProfile, zoneSeconds, zoneStarts } from './analysis';
import { currentVo2, workoutLoad } from './fitness';
import { addDays, dateKey, fmt, formatDuration, parseKey } from './format';
import { SPORTS } from './sports';
import { AppData, SleepEntry, Workout } from './store';

const DAY = 86400000;

export const dayOf = (w: Workout) => dateKey(new Date(w.startedAt));

export function workoutsOn(data: AppData, date: string) {
  return data.workouts.filter((w) => w.finishedAt && dayOf(w) === date).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

// ---------- Belastung ----------

/** Belastung eines Trainings auf der Skala 0–21 (wie die Tagesbelastung, nur für dieses eine Training) */
export function workoutStrain(w: Workout, data: AppData) {
  return toStrain(workoutLoad(w, effectiveProfile(data)));
}

const toStrain = (load: number) => Math.round(21 * (1 - Math.exp(-load / 95)) * 10) / 10;

/** Schritte außerhalb von Trainings zählen etwas mit (10.000 Schritte ≈ ein lockerer Spaziergang) */
const stepsLoad = (steps: number) => Math.max(0, steps - 3000) / 600;

export function dayStrain(data: AppData, date: string) {
  const p = effectiveProfile(data);
  const load = workoutsOn(data, date).reduce((s, w) => s + workoutLoad(w, p), 0);
  return toStrain(load + stepsLoad(data.steps[date] ?? 0));
}

/** Woraus sich die Belastung zusammensetzt */
export function strainParts(data: AppData, date: string) {
  const p = effectiveProfile(data);
  const starts = zoneStarts(p);
  let z13 = 0, z45 = 0, strength = 0;
  for (const w of workoutsOn(data, date)) {
    if (SPORTS[w.type].sets) strength += activeSeconds(w);
    if (w.hr.length > 30) {
      const z = zoneSeconds(w.hr, starts);
      z13 += z[0] + z[1] + z[2];
      z45 += z[3] + z[4];
    } else if (!SPORTS[w.type].sets) z13 += activeSeconds(w);
  }
  return { z13, z45, strength, steps: data.steps[date] ?? 0 };
}

export function recommendedStrain(score: number | null) {
  if (score === null) return { max: 14, text: 'normal trainieren' };
  if (score >= 67) return { max: 18, text: 'ein hartes Training ist okay' };
  if (score >= 34) return { max: 13, text: 'mittlere Belastung' };
  return { max: 9, text: 'heute lieber locker' };
}

// ---------- Erholung ----------

/** Erholung eines Tages: Morgenmessung mit dem Pulsgurt, sonst Werte aus Apple Health */
export function recoveryForDay(data: AppData, date: string) {
  const m = data.recovery.find((e) => e.date === date);
  if (m) return { score: m.score, hrv: m.hrv, rhr: m.rhr, source: 'messung' as const };
  const v = data.vitals[date];
  if (!v?.hrv || !v.rhr) return null;
  const base = Object.entries(data.vitals)
    .filter(([d, x]) => d < date && d >= addDays(date, -30) && x.hrv && x.rhr)
    .map(([, x]) => x);
  if (base.length < 3) return { score: null, hrv: v.hrv, rhr: v.rhr, source: 'health' as const };
  const ln = base.map((x) => Math.log(x.hrv!));
  const mean = ln.reduce((a, b) => a + b, 0) / ln.length;
  const sd = Math.max(0.1, Math.sqrt(ln.reduce((a, b) => a + (b - mean) ** 2, 0) / ln.length));
  const rhrMean = base.reduce((a, x) => a + x.rhr!, 0) / base.length;
  let score = 60 + ((Math.log(v.hrv) - mean) / sd) * 18 - (v.rhr - rhrMean) * 3;
  const sl = sleepScore(data, date);
  if (sl) score += (sl.score - 80) / 4;
  return { score: Math.max(1, Math.min(99, Math.round(score))), hrv: v.hrv, rhr: v.rhr, source: 'health' as const };
}

// ---------- Schlaf ----------

export const sleepOn = (data: AppData, date: string): SleepEntry | undefined => data.sleep.find((s) => s.date === date);

const minutesOfDay = (iso: string) => {
  const d = new Date(iso);
  let m = d.getHours() * 60 + d.getMinutes();
  if (m < 12 * 60) m += 24 * 60; // nach Mitternacht zählt zum Abend davor
  return m;
};

/** Schlafbedarf für die Nacht NACH diesem Tag: Grundbedarf + Ausgleich für die Belastung + Schlafschuld */
export function sleepNeed(data: AppData, date: string) {
  const base = data.sleepSettings.needMin;
  const strain = Math.round(Math.max(0, dayStrain(data, date) - 8) * 3);
  let debt = 0;
  for (let i = 0; i < 3; i++) {
    const s = sleepOn(data, addDays(date, -i));
    if (s) debt += Math.max(0, base - s.asleepMin) * (i === 0 ? 0.35 : 0.2);
  }
  debt = Math.min(60, Math.round(debt));
  return { base, strain, debt, total: base + strain + debt };
}

/** Wann ins Bett, um beim Wecker genug geschlafen zu haben (15 Minuten zum Einschlafen) */
export function bedtime(data: AppData, date: string) {
  const need = sleepNeed(data, date).total;
  const [h, m] = data.sleepSettings.wake.split(':').map(Number);
  let t = h * 60 + m - need - 15;
  t = ((t % 1440) + 1440) % 1440;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Schlaf-Bewertung 0–100: Stunden im Vergleich zum Bedarf, regelmäßige Bettzeiten, wenig wach */
export function sleepScore(data: AppData, date: string) {
  const s = sleepOn(data, date);
  if (!s) return null;
  const need = sleepNeed(data, addDays(date, -1)).total;
  const hours = Math.min(100, Math.round((s.asleepMin / need) * 100));
  const prev = [1, 2, 3, 4].map((i) => sleepOn(data, addDays(date, -i))).filter(Boolean) as SleepEntry[];
  let consistency: number | null = null;
  if (prev.length >= 2) {
    const dev = (a: number[], x: number) => Math.abs(x - a.reduce((p, q) => p + q, 0) / a.length);
    const bed = dev(prev.map((x) => minutesOfDay(x.start)), minutesOfDay(s.start));
    const wake = dev(prev.map((x) => minutesOfDay(x.end)), minutesOfDay(s.end));
    consistency = Math.max(0, Math.round(100 - (bed + wake) / 2 / 1.2));
  }
  const inBed = (Date.parse(s.end) - Date.parse(s.start)) / 60000;
  const efficiency = inBed > 0 ? Math.min(100, Math.round((s.asleepMin / inBed) * 100)) : null;
  const score = Math.round(hours * 0.7 + (consistency ?? hours) * 0.15 + (efficiency ?? 90) * 0.15);
  return { score, hours, consistency, efficiency, need, entry: s };
}

// ---------- Texte ----------

export function scoreColor(score: number | null) {
  if (score === null) return '#6B7280';
  return score >= 67 ? '#2F9E44' : score >= 34 ? '#E8890C' : '#E03131';
}

/** Ein Satz zum Tag, aus festen Regeln */
export function outlook(data: AppData, date: string, planText?: string) {
  const r = recoveryForDay(data, date);
  const sl = sleepScore(data, date);
  const parts: string[] = [];
  if (r?.score != null) parts.push(r.score >= 67 ? 'Gut erholt' : r.score >= 34 ? 'Mittel erholt' : 'Wenig erholt');
  if (sl) parts.push(sl.hours >= 90 ? 'ausgeschlafen' : sl.hours >= 75 ? 'etwas wenig Schlaf' : 'deutlich zu wenig Schlaf');
  let s = parts.length ? parts.join(' und ') + '. ' : '';
  if (!r && !sl) s = 'Miss morgens deine Erholung oder importiere Schlaf aus Apple Health, dann sage ich dir hier, wie viel heute geht. ';
  if (planText) s += `Laut Plan steht heute „${planText}“ an.` + (r?.score != null && r.score < 34 ? ' Mach es heute lieber lockerer.' : '');
  else if (r?.score != null) s += recommendedStrain(r.score).text[0].toUpperCase() + recommendedStrain(r.score).text.slice(1) + '.';
  const diary = data.diary[date];
  if (diary?.answers.alkohol) s += ' Alkohol gestern bremst die Erholung oft für 1 bis 2 Tage.';
  if (diary?.answers.krank) s += ' Wenn du dich krank fühlst: Pause hat Vorrang.';
  return s.trim();
}

// ---------- Kennzahlen für Dashboard und Trend ----------

export type Metric = {
  id: string;
  label: string;
  unit: string;
  /** höher ist besser (true), niedriger ist besser (false), egal (null) */
  better: boolean | null;
  /** Wochenwerte als Summe statt Durchschnitt */
  sum?: boolean;
  get: (data: AppData, date: string) => number | null;
  show: (v: number) => string;
  info: string;
};

const r1 = (v: number) => fmt(Math.round(v * 10) / 10);
const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;

export const METRICS: Metric[] = [
  { id: 'recovery', label: 'Erholung', unit: '%', better: true, get: (d, t) => recoveryForDay(d, t)?.score ?? null, show: (v) => `${Math.round(v)} %`,
    info: 'Wie gut dein Körper bereit für Belastung ist, aus HRV und Ruhepuls im Vergleich zu deinen eigenen letzten 30 Tagen, plus Schlaf.' },
  { id: 'hrv', label: 'HRV', unit: 'ms', better: true, get: (d, t) => recoveryForDay(d, t)?.hrv ?? null, show: (v) => `${Math.round(v)} ms`,
    info: 'Herzfrequenzvariabilität: wie stark der Abstand zwischen zwei Herzschlägen schwankt. Höher heißt meist entspannter und besser erholt. Vergleiche nur mit deinen eigenen Werten, nicht mit anderen. Apple Health misst eine andere Art HRV (SDNN) als der Pulsgurt (RMSSD), die Zahlen sind daher nicht direkt vergleichbar.' },
  { id: 'rhr', label: 'Ruhepuls', unit: 'bpm', better: false, get: (d, t) => recoveryForDay(d, t)?.rhr ?? null, show: (v) => `${Math.round(v)}`,
    info: 'Wie oft dein Herz in völliger Ruhe schlägt, am besten morgens gemessen. Ein sinkender Ruhepuls zeigt meist, dass deine Ausdauer besser wird. Steigt er ein paar Tage deutlich, kann das auf Stress, zu wenig Schlaf oder eine beginnende Erkältung hinweisen.' },
  { id: 'sleep', label: 'Schlaf', unit: 'h', better: true, get: (d, t) => sleepOn(d, t)?.asleepMin ?? null, show: (v) => `${hm(v)} h`,
    info: 'Geschlafene Zeit ohne Wachphasen. Erwachsene brauchen meist 7 bis 9 Stunden, nach harten Trainings etwas mehr.' },
  { id: 'sleepScore', label: 'Schlaf-Bewertung', unit: '%', better: true, get: (d, t) => sleepScore(d, t)?.score ?? null, show: (v) => `${Math.round(v)} %`,
    info: 'Zu 70 % die Stunden im Vergleich zu deinem Bedarf, dazu regelmäßige Bettzeiten und wie viel du wach im Bett lagst.' },
  { id: 'strain', label: 'Belastung', unit: '', better: null, get: (d, t) => dayStrain(d, t), show: r1,
    info: 'Wie anstrengend dein Tag war, auf einer Skala von 0 bis 21. Berechnet aus Puls und Dauer deiner Trainings (ohne Puls geschätzt aus Sportart und Dauer) und deinen Schritten. Ab etwa 14 ist ein Tag hart, über 18 sehr hart.' },
  { id: 'steps', label: 'Schritte', unit: '', better: true, sum: true, get: (d, t) => d.steps[t] ?? null, show: (v) => fmt(Math.round(v)),
    info: 'Schritte am Tag, aus Apple Health importiert. 7.000 bis 10.000 Schritte gelten als gutes Ziel für die Gesundheit.' },
  { id: 'weight', label: 'Gewicht', unit: 'kg', better: null, get: (d, t) => d.bodyWeights.find((b) => b.date === t)?.kg ?? null, show: (v) => `${r1(v)} kg`,
    info: 'Dein Körpergewicht schwankt von Tag zu Tag um 1 bis 2 kg, je nach Wasser und Essen. Aussagekräftig ist nur der Trend über Wochen.' },
  { id: 'vo2', label: 'VO2max', unit: '', better: true, get: (d, t) => currentVo2(d.workouts, effectiveProfile(d), parseKey(t).getTime() + DAY - 1), show: r1,
    info: 'Wie viel Sauerstoff dein Körper maximal verwerten kann (ml pro kg und Minute). Das wichtigste Maß für Ausdauer. Geschätzt aus Tempo und Puls deiner Läufe der letzten 30 Tage.' },
  { id: 'weekKm', label: 'Kilometer', unit: 'km', better: true, sum: true,
    get: (d, t) => workoutsOn(d, t).reduce((s, w) => s + distanceOf(w), 0) / 1000 || null,
    show: (v) => `${r1(v)} km`, info: 'Kilometer aus allen Outdoor-Trainings mit GPS.' },
  { id: 'activeMin', label: 'Trainingszeit', unit: 'min', better: true, sum: true,
    get: (d, t) => workoutsOn(d, t).reduce((s, w) => s + activeSeconds(w), 0) / 60 || null,
    show: (v) => formatDuration(v * 60), info: 'Aktive Zeit aller Trainings (ohne Pausen).' },
  { id: 'kcal', label: 'Kalorien gegessen', unit: 'kcal', better: null, get: (d, t) => d.meals.filter((m) => m.date === t).reduce((s, m) => s + m.kcal, 0) || null,
    show: (v) => `${Math.round(v)} kcal`, info: 'Summe der eingetragenen Mahlzeiten.' },
  { id: 'protein', label: 'Eiweiß', unit: 'g', better: true, get: (d, t) => d.meals.filter((m) => m.date === t).reduce((s, m) => s + m.protein, 0) || null,
    show: (v) => `${Math.round(v)} g`, info: 'Für Muskelaufbau gelten etwa 1,6 bis 2 g Eiweiß pro kg Körpergewicht am Tag als sinnvoll.' },
];

export const metricById = (id: string) => METRICS.find((m) => m.id === id);

/** Werte der letzten n Tage bis einschließlich date */
export function metricSeries(m: Metric, data: AppData, date: string, days: number) {
  const out: { date: string; v: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(date, -i);
    const v = m.get(data, d);
    if (v !== null && Number.isFinite(v)) out.push({ date: d, v });
  }
  return out;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** Wert heute und Schnitt der 30 Tage davor */
export function metricCompare(m: Metric, data: AppData, date: string) {
  const now = m.get(data, date);
  const prev = metricSeries(m, data, addDays(date, -1), 30).map((x) => x.v);
  return { now, avg: mean(prev) };
}

/** Durchschnitt eines Zeitraums und des Zeitraums davor, mit typischem Bereich */
export function metricPeriod(m: Metric, data: AppData, end: string, days: number) {
  const cur = metricSeries(m, data, end, days);
  const prev = metricSeries(m, data, addDays(end, -days), days);
  const a = mean(cur.map((x) => x.v));
  const b = mean(prev.map((x) => x.v));
  const all = [...cur, ...prev].map((x) => x.v).sort((x, y) => x - y);
  const q = (f: number) => all[Math.min(all.length - 1, Math.max(0, Math.round(f * (all.length - 1))))];
  return { cur, avg: a, prevAvg: b, low: all.length >= 6 ? q(0.25) : null, high: all.length >= 6 ? q(0.75) : null };
}

export const todayKey = () => dateKey();
export { hm as formatHm };

/** Bereiche der Startseite (Reihenfolge und Ein/Aus im Profil) */
export const HOME_SECTIONS: Record<string, string> = {
  werte: 'Körperwerte und Empfehlung',
  tag: 'Mein Tag',
  nacht: 'Heute Nacht',
  tagebuch: 'Mein Tagebuch',
  dashboard: 'Mein Dashboard',
  plan: 'Trainingsplan',
  woche: 'Wochenziele',
  muskeln: 'Muskeln vom Vortag',
  essen: 'Ernährung',
  letzte: 'Letzte Trainings',
  genuss: 'Koffein und Alkohol',
};
