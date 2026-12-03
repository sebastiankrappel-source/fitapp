// Koffein und Alkohol: Einfluss auf den Schlaf in der Nacht danach und die Erholung am nächsten Morgen.
import { recoveryForDay, sleepOn, sleepScore } from './daily';
import { addDays } from './format';
import { AppData } from './store';

export type Group = { label: string; n: number; sleep: number | null; score: number | null; rec: number | null };
export type Comparison = { title: string; a: Group; b: Group; enough: boolean; text: string };

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

function group(data: AppData, label: string, days: string[]): Group {
  const next = days.map((d) => addDays(d, 1));
  return {
    label,
    n: days.length,
    sleep: avg(next.map((d) => sleepOn(data, d)?.asleepMin).filter((v): v is number => typeof v === 'number')),
    score: avg(next.map((d) => sleepScore(data, d)?.score).filter((v): v is number => typeof v === 'number')),
    rec: avg(next.map((d) => recoveryForDay(data, d)?.score).filter((v): v is number => typeof v === 'number')),
  };
}

function compare(data: AppData, title: string, la: string, lb: string, test: (d: string) => boolean | null, extraDays: string[] = []): Comparison {
  const days = [...new Set([...Object.keys(data.intake), ...extraDays])].filter((d) => test(d) !== null);
  const a = group(data, la, days.filter((d) => test(d)));
  const b = group(data, lb, days.filter((d) => !test(d)));
  const enough = a.n >= 3 && b.n >= 3;
  let text = `Noch zu wenig Daten (${a.n}× ${la}, ${b.n}× ${lb}). Ab je 3 Tagen siehst du hier einen Vergleich.`;
  if (enough) {
    const parts: string[] = [];
    if (a.sleep !== null && b.sleep !== null) {
      const dm = Math.round(a.sleep - b.sleep);
      if (Math.abs(dm) >= 5) parts.push(`${Math.abs(dm)} Minuten ${dm < 0 ? 'weniger' : 'mehr'} Schlaf`);
    }
    if (a.rec !== null && b.rec !== null) {
      const dr = Math.round(a.rec - b.rec);
      if (Math.abs(dr) >= 3) parts.push(`${Math.abs(dr)} Punkte ${dr < 0 ? 'weniger' : 'mehr'} Erholung`);
    }
    text = parts.length ? `Nach Tagen mit „${la}“ hattest du ${parts.join(' und ')}.` : `Kein deutlicher Unterschied zwischen „${la}“ und „${lb}“.`;
  }
  return { title, a, b, enough, text };
}

export function intakeImpact(data: AppData): Comparison[] {
  const it = (d: string) => data.intake[d];
  // Ältere Tage ohne Zähler: Antwort aus dem Tagebuch am Morgen danach („gestern Alkohol?“)
  const diaryAlc = (d: string) => {
    const v = data.diary[addDays(d, 1)]?.answers?.alkohol;
    return typeof v === 'boolean' ? v : null;
  };
  const diaryDays = Object.keys(data.diary).map((k) => addDays(k, -1));
  return [
    compare(data, 'Alkohol', 'mit Alkohol', 'ohne Alkohol', (d) => (it(d) ? it(d).alcohol > 0 : diaryAlc(d)), diaryDays),
    compare(data, 'Koffein am Nachmittag', 'Kaffee nach 14 Uhr', 'vorher oder keiner', (d) => !!it(d).lastCoffee && it(d).lastCoffee! >= '14:00' && it(d).coffee > 0),
    compare(data, 'Viel Koffein', '3 oder mehr Tassen', 'weniger', (d) => it(d).coffee >= 3),
  ];
}

/** Hinweis für heute Abend */
export function intakeTip(data: AppData, date: string) {
  const i = data.intake[date];
  if (!i) return null;
  if (i.alcohol >= 2) return 'Heute schon mehr Alkohol: Der Schlaf wird meist unruhiger und die Erholung morgen niedriger. Viel Wasser trinken.';
  if (i.alcohol === 1) return 'Ein Glas Alkohol heute: Am besten nicht kurz vor dem Schlafen.';
  if (i.coffee > 0 && i.lastCoffee && i.lastCoffee >= '15:00') return `Letzter Kaffee um ${i.lastCoffee}: Koffein wirkt 5 bis 6 Stunden, das kann das Einschlafen verzögern.`;
  return null;
}
