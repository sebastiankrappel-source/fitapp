import { activeSeconds, calories, distanceOf, effectiveProfile, hrStats } from './analysis';
import { addDays, dateKey } from './format';
import { SPORTS } from './sports';
import { AppData } from './store';

/**
 * Kalorienverbrauch eines Tages, geschätzt aus:
 * - Grundumsatz (Mifflin-St Jeor: Gewicht, Größe, Alter, Geschlecht)
 * - Alltagsbewegung aus den Schritten (ohne die Schritte der aufgezeichneten Läufe)
 * - Trainings (mit Puls genauer), ohne den Grundumsatz, der in der Zeit ohnehin anfällt
 * - Verdauung (ca. 10 % des Gegessenen)
 */
export function dayEnergy(data: AppData, date: string) {
  const p = effectiveProfile(data);
  const height = p.heightCm && p.heightCm > 100 ? p.heightCm : p.sex === 'w' ? 166 : 179;
  const bmr = Math.round(10 * p.weightKg + 6.25 * height - 5 * p.age + (p.sex === 'w' ? -161 : 5));
  const ws = data.workouts.filter((w) => w.finishedAt && dateKey(new Date(w.startedAt)) === date);
  let training = 0;
  let runSteps = 0;
  for (const w of ws) {
    const mins = activeSeconds(w) / 60;
    training += Math.max(0, calories(w, p, hrStats(w.hr)?.avg) - (bmr / 1440) * mins);
    if (SPORTS[w.type].pace) runSteps += (distanceOf(w) / 1000) * 1350;
  }
  training = Math.round(training);
  const steps = data.steps[date];
  const everydaySteps = steps !== undefined ? Math.max(0, steps - runSteps) : null;
  // ca. 0,04 kcal pro Schritt bei 70 kg; ohne Schrittdaten leichter Alltag (15 % vom Grundumsatz)
  const everyday = Math.round(everydaySteps !== null ? everydaySteps * 0.04 * (p.weightKg / 70) : bmr * 0.15);
  const eaten = Math.round(data.meals.filter((m) => m.date === date).reduce((s, m) => s + m.kcal, 0));
  const digestion = Math.round(eaten * 0.1);
  const isToday = date === dateKey();
  const now = new Date();
  const dayShare = isToday ? (now.getHours() * 60 + now.getMinutes()) / 1440 : 1;
  const total = bmr + everyday + training + digestion;
  return {
    bmr,
    everyday,
    training,
    digestion,
    total,
    /** bisher verbraucht (heute: Grundumsatz anteilig) */
    soFar: Math.round(bmr * dayShare + everyday + training + digestion),
    eaten,
    balance: eaten - total,
    hasSteps: everydaySteps !== null,
    heightGuessed: !(p.heightCm && p.heightCm > 100),
    isToday,
  };
}

/** Bilanz der letzten Tage mit eingetragenem Essen (heute ausgenommen) und was das fürs Gewicht bedeutet. */
export function energyTrend(data: AppData, days = 14) {
  const out: { date: string; balance: number; eaten: number; total: number }[] = [];
  for (let i = 1; i <= days; i++) {
    const d = addDays(dateKey(), -i);
    const e = dayEnergy(data, d);
    if (e.eaten >= 600) out.push({ date: d, balance: e.balance, eaten: e.eaten, total: e.total });
  }
  if (out.length < 3) return { days: out, avg: null as number | null, kgPerWeek: null as number | null };
  const avg = Math.round(out.reduce((s, x) => s + x.balance, 0) / out.length);
  return { days: out.reverse(), avg, kgPerWeek: Math.round(((avg * 7) / 7700) * 100) / 100 };
}
