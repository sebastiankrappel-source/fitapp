// Intervall-Programme: fertige Vorlagen und Texte für Anzeige und Ansagen.
import { formatPace } from './format';
import { IntervalStep } from './store';

export type IntervalProgram = { id: string; name: string; hint: string; steps: IntervalStep[] };

const rep = (n: number, work: IntervalStep, rest: IntervalStep | null): IntervalStep[] =>
  Array.from({ length: n }, (_, i) => (rest && i < n - 1 ? [work, rest] : [work])).flat();

export function buildProgram(o: { reps: number; workM?: number; workS?: number; restS: number; warmupS: number; cooldownS: number }): IntervalStep[] {
  return [
    ...(o.warmupS ? [{ kind: 'warmup' as const, s: o.warmupS }] : []),
    ...rep(o.reps, { kind: 'work', m: o.workM, s: o.workM ? undefined : o.workS }, { kind: 'rest', s: o.restS }),
    ...(o.cooldownS ? [{ kind: 'cooldown' as const, s: o.cooldownS }] : []),
  ];
}

export const PRESETS: IntervalProgram[] = [
  { id: '4x1km', name: '4 × 1 km', hint: 'Klassiker für 10 km: zügig, 2 min Trabpause', steps: buildProgram({ reps: 4, workM: 1000, restS: 120, warmupS: 600, cooldownS: 600 }) },
  { id: '6x400', name: '6 × 400 m', hint: 'Schnell, 90 s Pause. Macht dich spritzig', steps: buildProgram({ reps: 6, workM: 400, restS: 90, warmupS: 600, cooldownS: 300 }) },
  { id: '8x1min', name: '8 × 1 min', hint: '1 min schnell, 1 min locker. Gut für den Einstieg', steps: buildProgram({ reps: 8, workS: 60, restS: 60, warmupS: 600, cooldownS: 300 }) },
  { id: '5x3min', name: '5 × 3 min', hint: 'Hart, 2 min Pause. Verbessert die VO2max', steps: buildProgram({ reps: 5, workS: 180, restS: 120, warmupS: 600, cooldownS: 300 }) },
  { id: '3x10min', name: '3 × 10 min', hint: 'Schwellentempo (Zone 4), 2 min Pause', steps: buildProgram({ reps: 3, workS: 600, restS: 120, warmupS: 600, cooldownS: 600 }) },
  {
    id: 'pyramide',
    name: 'Pyramide 1-2-3-2-1',
    hint: 'Minuten schnell, gleich lange Pause',
    steps: [
      { kind: 'warmup', s: 600 },
      ...[1, 2, 3, 2, 1].flatMap((m, i, a) => [{ kind: 'work' as const, s: m * 60 }, ...(i < a.length - 1 ? [{ kind: 'rest' as const, s: m * 60 }] : [])]),
      { kind: 'cooldown', s: 300 },
    ],
  },
];

export const KIND_LABEL: Record<IntervalStep['kind'], string> = {
  warmup: 'Einlaufen',
  work: 'Intervall',
  rest: 'Pause',
  cooldown: 'Auslaufen',
};

export const KIND_COLOR: Record<IntervalStep['kind'], string> = {
  warmup: '#2563EB',
  work: '#EA580C',
  rest: '#16A34A',
  cooldown: '#2563EB',
};

export function stepAmount(s: IntervalStep) {
  if (s.m) return s.m >= 1000 ? `${(s.m / 1000).toString().replace('.', ',')} km` : `${s.m} m`;
  const sec = s.s ?? 0;
  return sec % 60 === 0 ? `${sec / 60} min` : sec > 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min` : `${sec} s`;
}

function spokenAmount(s: IntervalStep) {
  if (s.m) return s.m >= 1000 ? `${(s.m / 1000).toString().replace('.', ',')} Kilometer` : `${s.m} Meter`;
  const sec = s.s ?? 0;
  if (sec % 60 === 0) return sec === 60 ? '1 Minute' : `${sec / 60} Minuten`;
  return `${sec} Sekunden`;
}

/** Nummer des Intervalls (nur Belastungen gezählt) und Gesamtzahl */
export function workNumber(steps: IntervalStep[], idx: number) {
  const total = steps.filter((s) => s.kind === 'work').length;
  const n = steps.slice(0, idx + 1).filter((s) => s.kind === 'work').length;
  return { n, total };
}

/** Ansage beim Beginn eines Abschnitts */
export function announceStep(steps: IntervalStep[], idx: number, prev?: { seconds: number; meters: number }) {
  const s = steps[idx];
  let msg = '';
  if (prev && steps[idx - 1]?.kind === 'work' && prev.meters > 50) {
    msg += `Geschafft. Tempo ${spokenPace((prev.seconds / prev.meters) * 1000)}. `;
  }
  if (!s) return msg + 'Intervalltraining geschafft. Du kannst jetzt beenden oder locker weiterlaufen.';
  if (s.kind === 'work') {
    const { n, total } = workNumber(steps, idx);
    return msg + `Intervall ${n} von ${total}. ${spokenAmount(s)}. Los!`;
  }
  if (s.kind === 'rest') return msg + `Pause. ${spokenAmount(s)} locker traben oder gehen.`;
  if (s.kind === 'warmup') return msg + `Einlaufen. ${spokenAmount(s)} ganz locker.`;
  return msg + `Auslaufen. ${spokenAmount(s)} locker.`;
}

function spokenPace(secPerKm: number) {
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m} Minuten ${s} pro Kilometer`;
}

export function programSummary(steps: IntervalStep[]) {
  const work = steps.filter((s) => s.kind === 'work');
  return `${work.length} Intervalle`;
}

export function lapPace(seconds: number, meters: number) {
  return meters > 0 ? formatPace((seconds / meters) * 1000) : '–';
}
