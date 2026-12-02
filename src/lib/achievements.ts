// Motivation: Wochen-Serie, Abzeichen und Monats-Challenges.
import { activeSeconds, elevation, trackDistance } from './analysis';
import { dateKey, weekStart } from './format';
import { SPORTS } from './sports';
import { RecoveryEntry, Workout } from './store';

export type Badge = { id: string; icon: string; title: string; text: string; at: string | null };

const isRun = (w: Workout) => SPORTS[w.type].pace && SPORTS[w.type].gps;

/** Wochen in Folge mit mindestens einem Training (die laufende Woche zählt, sobald trainiert wurde) */
export function weekStreak(workouts: Workout[]) {
  const weeks = new Set(workouts.filter((w) => w.finishedAt).map((w) => dateKey(weekStart(new Date(w.startedAt)))));
  const cur = weekStart(new Date());
  let n = 0;
  const d = new Date(cur);
  if (!weeks.has(dateKey(d))) d.setDate(d.getDate() - 7); // diese Woche noch offen
  while (weeks.has(dateKey(d))) {
    n++;
    d.setDate(d.getDate() - 7);
  }
  return { weeks: n, thisWeekDone: weeks.has(dateKey(cur)) };
}

/** Längste Serie überhaupt */
function longestStreakUntil(workouts: Workout[]) {
  const keys = [...new Set(workouts.map((w) => dateKey(weekStart(new Date(w.startedAt)))))].sort();
  let run = 0, prev = '';
  const out: { key: string; len: number }[] = [];
  for (const k of keys) {
    const p = new Date(k);
    p.setDate(p.getDate() - 7);
    run = prev === dateKey(p) ? run + 1 : 1;
    prev = k;
    out.push({ key: k, len: run });
  }
  return out;
}

/** Alle Abzeichen mit Datum, an dem sie erreicht wurden (null = noch offen) */
export function badges(workouts: Workout[], recovery: RecoveryEntry[]): Badge[] {
  const ws = workouts.filter((w) => w.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const list: Badge[] = [];
  const add = (id: string, icon: string, title: string, text: string, find: () => string | null | undefined) =>
    list.push({ id, icon, title, text, at: find() ?? null });
  const firstWhere = (fn: (w: Workout) => boolean) => ws.find(fn)?.startedAt;
  const nth = (fn: (w: Workout) => boolean, n: number) => ws.filter(fn)[n - 1]?.startedAt;
  const cumKm = (km: number) => {
    let s = 0;
    for (const w of ws.filter(isRun)) {
      s += trackDistance(w.track) / 1000;
      if (s >= km) return w.startedAt;
    }
    return null;
  };
  const streaks = longestStreakUntil(ws);
  const streak = (n: number) => streaks.find((s) => s.len >= n)?.key;

  add('first', '🎉', 'Los geht’s', 'Erstes Training abgeschlossen', () => ws[0]?.startedAt);
  add('run1', '👟', 'Erster Lauf', 'Ersten Lauf aufgezeichnet', () => firstWhere(isRun));
  add('5k', '🥉', '5 km', 'Einen Lauf über 5 km geschafft', () => firstWhere((w) => isRun(w) && trackDistance(w.track) >= 5000));
  add('10k', '🥈', '10 km', 'Einen Lauf über 10 km geschafft', () => firstWhere((w) => isRun(w) && trackDistance(w.track) >= 10000));
  add('hm', '🥇', 'Halbmarathon', '21,1 km am Stück', () => firstWhere((w) => isRun(w) && trackDistance(w.track) >= 21097));
  add('m', '🏅', 'Marathon', '42,2 km am Stück', () => firstWhere((w) => isRun(w) && trackDistance(w.track) >= 42195));
  add('km100', '💯', '100 km', '100 km gelaufen (gesamt)', () => cumKm(100));
  add('km500', '🚀', '500 km', '500 km gelaufen (gesamt)', () => cumKm(500));
  add('km1000', '🌍', '1.000 km', '1.000 km gelaufen (gesamt)', () => cumKm(1000));
  add('t10', '🔟', '10 Trainings', '10 Trainings abgeschlossen', () => nth(() => true, 10));
  add('t50', '⭐', '50 Trainings', '50 Trainings abgeschlossen', () => nth(() => true, 50));
  add('t100', '🌟', '100 Trainings', '100 Trainings abgeschlossen', () => nth(() => true, 100));
  add('kraft25', '🏋️', 'Eisenfreund', '25 Krafttrainings', () => nth((w) => !!SPORTS[w.type].sets, 25));
  add('early', '🌅', 'Frühaufsteher', 'Training vor 7 Uhr begonnen', () => firstWhere((w) => new Date(w.startedAt).getHours() < 7));
  add('late', '🌙', 'Nachteule', 'Training nach 21 Uhr begonnen', () => firstWhere((w) => new Date(w.startedAt).getHours() >= 21));
  add('hill', '⛰️', 'Bergziege', 'Über 300 Höhenmeter in einem Training', () => firstWhere((w) => SPORTS[w.type].gps && (elevation(w.track, w.dem)?.up ?? 0) >= 300));
  add('long', '⏱️', 'Ausdauer', 'Über 2 Stunden am Stück aktiv', () => firstWhere((w) => activeSeconds(w) >= 7200));
  add('iv', '⚡', 'Intervall', 'Erstes Intervall-Training', () => firstWhere((w) => !!w.interval && (w.laps?.length ?? 0) > 1));
  add('s4', '🔥', '4 Wochen Serie', '4 Wochen in Folge trainiert', () => streak(4));
  add('s12', '🔥', '12 Wochen Serie', '12 Wochen in Folge trainiert', () => streak(12));
  add('s52', '👑', 'Ein ganzes Jahr', '52 Wochen in Folge trainiert', () => streak(52));
  add('rec7', '💚', 'Achtsam', '7 Erholungsmessungen', () => recovery[6]?.date);
  return list;
}

/** Monats-Challenges, an deinen letzten 3 Monaten ausgerichtet (etwas mehr als sonst) */
export function monthChallenges(workouts: Workout[]) {
  const ws = workouts.filter((w) => w.finishedAt);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const inMonth = (w: Workout, m: Date) => {
    const d = new Date(w.startedAt);
    return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
  };
  const prevMonths = [1, 2, 3].map((k) => new Date(now.getFullYear(), now.getMonth() - k, 1));
  const avg = (fn: (list: Workout[]) => number) => prevMonths.reduce((s, m) => s + fn(ws.filter((w) => inMonth(w, m))), 0) / 3;
  const round = (v: number, step: number, min: number) => Math.max(min, Math.ceil((v * 1.1) / step) * step);

  const cur = ws.filter((w) => inMonth(w, monthStart));
  const runKm = (l: Workout[]) => l.filter(isRun).reduce((s, w) => s + trackDistance(w.track), 0) / 1000;
  const mins = (l: Workout[]) => l.reduce((s, w) => s + activeSeconds(w), 0) / 60;
  const strength = (l: Workout[]) => l.filter((w) => SPORTS[w.type].sets).length;
  const days = (l: Workout[]) => new Set(l.map((w) => dateKey(new Date(w.startedAt)))).size;
  const monthName = monthStart.toLocaleDateString('de-DE', { month: 'long' });
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();

  return {
    monthName,
    daysLeft,
    items: [
      { icon: '🏃', title: 'Kilometer laufen', value: runKm(cur), goal: round(avg(runKm), 5, 20), unit: 'km' },
      { icon: '📅', title: 'Aktive Tage', value: days(cur), goal: round(avg(days), 1, 8), unit: 'Tage' },
      { icon: '⏱️', title: 'Aktive Minuten', value: mins(cur), goal: round(avg(mins), 30, 300), unit: 'min' },
      { icon: '🏋️', title: 'Krafttrainings', value: strength(cur), goal: round(avg(strength), 1, 4), unit: '×' },
    ],
  };
}
