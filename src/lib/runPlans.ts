// Einfache Laufpläne: 3 Läufe pro Woche (locker, Qualität, lang). Eigene Texte, frei erstellt.
import { activeSeconds } from './analysis';
import { addDays, dateKey, weekStart } from './format';
import { SPORTS } from './sports';
import { Workout } from './store';

export type Session = { title: string; note: string; iv?: string };
export type RunPlan = { id: string; name: string; goal: string; weeks: Session[][] };

const easy = (min: number): Session => ({ title: `Locker ${min} min`, note: `${min} Minuten ganz locker in Zone 2. Du solltest dich dabei unterhalten können.` });
const long = (min: number): Session => ({ title: `Lang ${min} min`, note: `Langer, ruhiger Lauf: ${min} Minuten in Zone 2. Lieber zu langsam als zu schnell.` });
const iv = (id: string, title: string, note: string): Session => ({ title, note, iv: id });
const tempo = (min: number): Session => ({ title: `Zügig ${min} min`, note: `10 min einlaufen, dann ${min} Minuten zügig (Zone 3–4, „angenehm hart“), 10 min auslaufen.` });

export const RUN_PLANS: RunPlan[] = [
  {
    id: '5k',
    name: '5 km schaffen und schneller werden',
    goal: '8 Wochen, 3 Läufe pro Woche. Für Einsteiger und alle, die 5 km zügig laufen wollen.',
    weeks: [
      [easy(25), iv('8x1min', '8 × 1 min', 'Kurze schnelle Abschnitte, dazwischen 1 min locker.'), long(35)],
      [easy(25), iv('8x1min', '8 × 1 min', 'Wie letzte Woche, versuch etwas gleichmäßiger zu laufen.'), long(40)],
      [easy(30), iv('6x400', '6 × 400 m', 'Schnell, aber kontrolliert. 90 s Pause.'), long(40)],
      [easy(25), tempo(10), long(35)],
      [easy(30), iv('5x3min', '5 × 3 min', 'Hart, 2 min Pause.'), long(45)],
      [easy(30), iv('6x400', '6 × 400 m', 'Etwas schneller als in Woche 3.'), long(45)],
      [easy(30), tempo(15), long(50)],
      [easy(20), iv('8x1min', '8 × 1 min', 'Locker-flott, nicht ausbelasten. Du sollst frisch sein.'), { title: '5 km Test', note: 'Gut einlaufen, dann 5 km so schnell, wie du das Tempo gleichmäßig halten kannst. Viel Erfolg!' }],
    ],
  },
  {
    id: '10k',
    name: '10 km',
    goal: '10 Wochen, 3 Läufe pro Woche. Du solltest schon 30 Minuten am Stück laufen können.',
    weeks: [
      [easy(30), iv('8x1min', '8 × 1 min', '1 min schnell, 1 min locker.'), long(50)],
      [easy(35), iv('5x3min', '5 × 3 min', 'Hart, 2 min Pause.'), long(55)],
      [easy(35), tempo(15), long(60)],
      [easy(30), iv('6x400', '6 × 400 m', 'Schnell, 90 s Pause.'), long(50)],
      [easy(40), iv('4x1km', '4 × 1 km', 'Im angestrebten 10-km-Tempo oder etwas schneller.'), long(65)],
      [easy(40), iv('3x10min', '3 × 10 min', 'Schwellentempo, Zone 4.'), long(70)],
      [easy(35), tempo(20), long(60)],
      [easy(40), iv('4x1km', '4 × 1 km', 'Etwas schneller als in Woche 5.'), long(75)],
      [easy(40), iv('5x3min', '5 × 3 min', 'Letzte harte Woche.'), long(60)],
      [easy(25), iv('8x1min', '8 × 1 min', 'Kurz und locker-flott, du sollst frisch sein.'), { title: '10 km Lauf', note: 'Dein 10-km-Lauf. Die ersten 2 km bewusst ruhig, dann Tempo halten.' }],
    ],
  },
  {
    id: 'hm',
    name: 'Halbmarathon',
    goal: '12 Wochen, 3 Läufe pro Woche. Du solltest schon 10 km laufen können.',
    weeks: [
      [easy(40), iv('5x3min', '5 × 3 min', 'Hart, 2 min Pause.'), long(70)],
      [easy(40), tempo(20), long(75)],
      [easy(45), iv('4x1km', '4 × 1 km', 'Etwas schneller als dein Halbmarathon-Tempo.'), long(80)],
      [easy(35), iv('8x1min', '8 × 1 min', 'Erholungswoche, locker-flott.'), long(65)],
      [easy(45), iv('3x10min', '3 × 10 min', 'Schwellentempo, Zone 4.'), long(90)],
      [easy(45), tempo(25), long(95)],
      [easy(45), iv('4x1km', '4 × 1 km', 'Gleichmäßig.'), long(100)],
      [easy(40), iv('5x3min', '5 × 3 min', 'Erholungswoche, nicht ausbelasten.'), long(75)],
      [easy(50), iv('3x10min', '3 × 10 min', 'Schwellentempo.'), long(105)],
      [easy(50), tempo(30), long(110)],
      [easy(40), iv('4x1km', '4 × 1 km', 'Im Halbmarathon-Tempo.'), long(80)],
      [easy(30), iv('8x1min', '8 × 1 min', 'Kurz und frisch.'), { title: 'Halbmarathon', note: 'Dein Halbmarathon. Ruhig starten, trinken, ab km 15 darfst du zulegen.' }],
    ],
  },
];

/** Stand im Plan: aktuelle Woche und welche Einheiten erledigt sind (n-ter Lauf der Woche = n-te Einheit) */
export function planStatus(plan: RunPlan, start: string, workouts: Workout[]) {
  const today = dateKey();
  const weekIdx = Math.floor((Date.parse(today) - Date.parse(start)) / (7 * 86400000));
  const weeks = plan.weeks.map((sessions, i) => {
    const from = addDays(start, i * 7);
    const to = addDays(from, 7);
    const runs = workouts.filter((w) => {
      const d = dateKey(new Date(w.startedAt));
      return w.finishedAt && SPORTS[w.type].pace && d >= from && d < to && activeSeconds(w) > 8 * 60;
    }).length;
    return { from, sessions: sessions.map((s, k) => ({ ...s, done: k < runs })) };
  });
  return { weekIdx, weeks, finished: weekIdx >= plan.weeks.length };
}

/** Nächster Montag (oder heute, wenn Montag) als Startdatum */
export function nextMonday() {
  const m = weekStart(new Date());
  const key = dateKey(m);
  return key === dateKey() ? key : addDays(key, 7);
}

/** Nächste offene Einheit des aktiven Plans in dieser Woche (oder null) */
export function nextSession(runPlan: { id: string; start: string } | undefined, workouts: Workout[]) {
  if (!runPlan) return null;
  const plan = RUN_PLANS.find((p) => p.id === runPlan.id);
  if (!plan) return null;
  const st = planStatus(plan, runPlan.start, workouts);
  if (st.weekIdx < 0 || st.finished) return null;
  return st.weeks[st.weekIdx]?.sessions.find((s) => !s.done) ?? null;
}
