// Tagebuch: Ja/Nein-Fragen zum Vortag, Auswertung was der Erholung hilft, Erkennung fester Punkte im gesprochenen Text.
import { recoveryForDay } from './daily';
import { AppData, DiaryQuestion } from './store';

export type Q = DiaryQuestion & { time: 'tag' | 'nacht' | 'heute'; words?: RegExp };

export const QUESTIONS: Q[] = [
  { id: 'koffein', text: 'Kaffee nach 14 Uhr?', cat: 'Essen und Trinken', time: 'tag', hint: 'Koffein am Nachmittag', words: /kaffee|espresso|cola|energy/i },
  { id: 'alkohol', text: 'Alkohol?', cat: 'Essen und Trinken', time: 'nacht', words: /alkohol|bier|wein|sekt|cocktail|schnaps|getrunken/i },
  { id: 'spaetessen', text: 'Spät gegessen?', cat: 'Essen und Trinken', time: 'nacht', hint: 'weniger als 2 Stunden vor dem Schlafen', words: /spät gegessen|spät noch gegessen|nachts gegessen/i },
  { id: 'wasser', text: 'Genug getrunken?', cat: 'Essen und Trinken', time: 'tag', hint: 'etwa 2 Liter Wasser', words: /viel getrunken|genug getrunken|2 liter/i },
  { id: 'zucker', text: 'Viel Süßes?', cat: 'Essen und Trinken', time: 'tag', words: /süß|schokolade|kuchen|zucker/i },
  { id: 'stress', text: 'Viel Stress?', cat: 'Alltag', time: 'tag', hint: 'Arbeit, Familie, Termine', words: /stress|gestresst|hektik/i },
  { id: 'draussen', text: 'Draußen gewesen?', cat: 'Alltag', time: 'tag', hint: 'mindestens 30 Minuten Tageslicht', words: /draußen|spazieren|frische luft|sonne/i },
  { id: 'sitzen', text: 'Lange gesessen?', cat: 'Alltag', time: 'tag', hint: 'mehr als 8 Stunden', words: /lange gesessen|viel gesessen|schreibtisch/i },
  { id: 'homeoffice', text: 'Homeoffice?', cat: 'Alltag', time: 'tag', words: /homeoffice|home office|von zu hause/i },
  { id: 'reise', text: 'Unterwegs oder Reise?', cat: 'Alltag', time: 'tag', hint: 'anderes Bett, Zeitverschiebung', words: /reise|unterwegs|hotel|flug/i },
  { id: 'handy', text: 'Handy im Bett?', cat: 'Schlaf', time: 'nacht', hint: 'Bildschirm kurz vor dem Schlafen', words: /handy im bett|am handy|serie geschaut|bildschirm/i },
  { id: 'spaetbett', text: 'Später ins Bett als sonst?', cat: 'Schlaf', time: 'nacht', words: /spät ins bett|lange wach|spät geschlafen/i },
  { id: 'nickerchen', text: 'Mittagsschlaf?', cat: 'Schlaf', time: 'tag', words: /mittagsschlaf|nickerchen|power ?nap/i },
  { id: 'sauna', text: 'Sauna?', cat: 'Gesundheit', time: 'tag', words: /sauna/i },
  { id: 'meditation', text: 'Meditation oder Atemübung?', cat: 'Gesundheit', time: 'tag', words: /meditier|meditation|atemübung|yoga/i },
  { id: 'dehnen', text: 'Gedehnt oder Mobility?', cat: 'Gesundheit', time: 'tag', words: /gedehnt|dehnen|mobility|faszienrolle/i },
  { id: 'krank', text: 'Krank oder erkältet?', cat: 'Gesundheit', time: 'heute', words: /krank|erkält|fieber|halsweh|schnupfen/i },
  { id: 'muskelkater', text: 'Muskelkater?', cat: 'Gesundheit', time: 'heute', words: /muskelkater/i },
  { id: 'schmerzen', text: 'Schmerzen?', cat: 'Gesundheit', time: 'heute', hint: 'Gelenke, Rücken, Kopf', words: /schmerz|weh|verletzt|zerrung/i },
  { id: 'periode', text: 'Periode?', cat: 'Zyklus', time: 'heute', words: /periode|menstruation|tage bekommen/i },
  { id: 'regelschmerz', text: 'Regelschmerzen?', cat: 'Zyklus', time: 'heute', words: /regelschmerz|unterleib/i },
];

export const CATS = ['Alltag', 'Essen und Trinken', 'Schlaf', 'Gesundheit', 'Zyklus', 'Eigene'];

export function allQuestions(data: AppData): Q[] {
  return [...QUESTIONS, ...data.customQuestions.map((q) => ({ ...q, time: 'tag' as const, cat: 'Eigene' }))];
}

export function activeQuestions(data: AppData): Q[] {
  const all = allQuestions(data);
  return data.diaryQuestions.map((id) => all.find((q) => q.id === id)).filter(Boolean) as Q[];
}

/** Erkennt im gesprochenen Text, welche Fragen mit Ja beantwortet sind (nur ausgewählte Fragen, „kein“/„nicht“ davor = Nein) */
export function detectAnswers(text: string, qs: Q[]) {
  const out: Record<string, boolean> = {};
  const sentences = text.split(/[.!?\n]+/);
  for (const q of qs) {
    if (!q.words) continue;
    for (const s of sentences) {
      const m = q.words.exec(s);
      if (!m) continue;
      const before = s.slice(Math.max(0, m.index - 25), m.index).toLowerCase();
      out[q.id] = !/\b(kein|keine|keinen|nicht|ohne|nix|nichts)\b/.test(before);
    }
  }
  return out;
}

/**
 * Wie unterscheidet sich die Erholung am Tag nach „Ja“ und „Nein“?
 * Das Tagebuch von Tag D wird morgens ausgefüllt (Fragen zum Vortag und zum Befinden heute), die Erholung gilt für denselben Morgen.
 */
export function diaryImpact(data: AppData) {
  const res: { q: Q; diff: number; yes: number; no: number }[] = [];
  const few: { q: Q; yes: number; no: number }[] = [];
  for (const q of activeQuestions(data)) {
    const yes: number[] = [];
    const no: number[] = [];
    for (const [d, e] of Object.entries(data.diary)) {
      if (!(q.id in e.answers)) continue;
      const s = recoveryForDay(data, d)?.score;
      if (s == null) continue;
      (e.answers[q.id] ? yes : no).push(s);
    }
    if (yes.length >= 5 && no.length >= 5) {
      const m = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
      res.push({ q, diff: Math.round(m(yes) - m(no)), yes: yes.length, no: no.length });
    } else few.push({ q, yes: yes.length, no: no.length });
  }
  res.sort((a, b) => b.diff - a.diff);
  return { helps: res.filter((r) => r.diff >= 2), hurts: res.filter((r) => r.diff <= -2).reverse(), neutral: res.filter((r) => Math.abs(r.diff) < 2), few, days: Object.keys(data.diary).length };
}
