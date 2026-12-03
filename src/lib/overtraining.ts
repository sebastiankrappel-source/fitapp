// Übertraining früh erkennen: mehrere Warnzeichen gleichzeitig über einige Tage.
// Vergleich: letzte 7 Tage gegen die 30 Tage davor (eigene Normalwerte).
import { dayStrain, metricById, sleepNeed } from './daily';
import { addDays } from './format';
import { AppData } from './store';

const avg = (a: (number | null)[]) => {
  const v = a.filter((x): x is number => typeof x === 'number');
  return v.length >= 3 ? v.reduce((x, y) => x + y, 0) / v.length : null;
};
const range = (date: string, from: number, n: number) => Array.from({ length: n }, (_, i) => addDays(date, -from - i));

export function overtraining(data: AppData, date: string) {
  const hrv = metricById('hrv')!, rhr = metricById('rhr')!, rec = metricById('recovery')!;
  const recent = range(date, 0, 7);
  const base = range(date, 7, 30);
  const signs: string[] = [];
  const ok: string[] = [];

  const h7 = avg(recent.map((d) => hrv.get(data, d))), h30 = avg(base.map((d) => hrv.get(data, d)));
  if (h7 !== null && h30 !== null) {
    const p = Math.round(((h7 - h30) / h30) * 100);
    if (p <= -10) signs.push(`HRV seit einer Woche ${Math.abs(p)} % unter deinem Normalwert`);
    else ok.push('HRV normal');
  }
  const r7 = avg(recent.map((d) => rhr.get(data, d))), r30 = avg(base.map((d) => rhr.get(data, d)));
  if (r7 !== null && r30 !== null) {
    const d = Math.round(r7 - r30);
    if (d >= 3) signs.push(`Ruhepuls seit einer Woche ${d} Schläge höher als sonst`);
    else ok.push('Ruhepuls normal');
  }
  // Belastung: akute (7 Tage) gegen chronische (28 Tage) Last
  const acute = recent.reduce((s, d) => s + dayStrain(data, d), 0) / 7;
  const chronic = range(date, 0, 28).reduce((s, d) => s + dayStrain(data, d), 0) / 28;
  if (chronic > 2) {
    const ratio = acute / chronic;
    if (ratio >= 1.5) signs.push(`Belastung der letzten Woche ${Math.round((ratio - 1) * 100)} % über deinem 4-Wochen-Schnitt`);
    else ok.push('Belastung im Rahmen');
  }
  const sl = avg(recent.map((d) => metricById('sleep')!.get(data, d)));
  if (sl !== null) {
    const need = sleepNeed(data, date).base;
    if (sl < need - 45) signs.push(`Im Schnitt ${Math.round(need - sl)} Minuten zu wenig Schlaf pro Nacht`);
    else ok.push('Schlaf ausreichend');
  }
  const rc = avg(range(date, 0, 5).map((d) => rec.get(data, d)));
  if (rc !== null && rc < 40) signs.push(`Erholung seit Tagen niedrig (Ø ${Math.round(rc)} %)`);

  const level = signs.length >= 3 ? 2 : signs.length === 2 ? 1 : 0;
  const text =
    level === 2
      ? 'Mehrere Zeichen für Überlastung gleichzeitig. Plane 2 bis 3 ruhige Tage ein: nur locker bewegen, viel schlafen, genug essen. Wenn du dich krank fühlst, ganz pausieren.'
      : level === 1
        ? 'Zwei Warnzeichen. Heute lieber locker trainieren und früh ins Bett, dann schau morgen wieder.'
        : 'Keine Anzeichen von Überlastung.';
  return { level, signs, ok, text };
}
