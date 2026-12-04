import { badges } from './achievements';
import { bestEfforts } from './analysis';
import { weekStart } from './format';
import { SPORTS } from './sports';
import type { AppData } from './store';

/**
 * Was gibt es nach diesem Training zu feiern? Neue Bestzeit, neues Abzeichen oder erreichtes Wochenziel.
 * Gibt Titel und Untertitel zurück, sonst null.
 */
export function celebrationFor(data: AppData, id: string): { title: string; sub: string } | null {
  const w = data.workouts.find((x) => x.id === id);
  if (!w || !w.finishedAt) return null;
  const done = data.workouts.filter((x) => x.finishedAt);

  // Neues Abzeichen, das genau mit diesem Training erreicht wurde
  const b = badges(done, data.recovery ?? []).find((x) => x.at === w.startedAt);
  if (b) return { title: `${b.icon} ${b.title}`, sub: `Neues Abzeichen: ${b.text}` };

  // Neue Bestzeit über eine Strecke
  if (SPORTS[w.type].pace && w.track.length > 10) {
    const before = done.filter((x) => x.id !== w.id && x.startedAt < w.startedAt && SPORTS[x.type].pace && x.track.length > 10);
    const best: Record<number, number> = {};
    for (const x of before) for (const e of bestEfforts(x.track)) best[e.m] = Math.min(best[e.m] ?? Infinity, e.seconds);
    const pr = bestEfforts(w.track)
      .filter((e) => best[e.m] !== undefined && e.seconds < best[e.m])
      .sort((a, c) => c.m - a.m)[0];
    if (pr) return { title: 'Neue Bestzeit!', sub: `${pr.label} so schnell wie noch nie` };
  }

  // Wochenziel „Trainings“ mit diesem Training erreicht
  const goal = data.weekGoals.workouts;
  if (goal > 0) {
    const monday = weekStart(new Date(w.startedAt));
    const week = done.filter((x) => new Date(x.startedAt) >= monday && new Date(x.startedAt) < new Date(monday.getTime() + 7 * 86400000));
    if (week.length === goal) return { title: 'Wochenziel geschafft!', sub: `${goal} Trainings in dieser Woche` };
  }
  return null;
}
