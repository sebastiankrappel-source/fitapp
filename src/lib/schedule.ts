// Trainingskalender: eigene geplante Einheiten + Einheiten des Laufplans (verschiebbar).
import { activeSeconds } from './analysis';
import { addDays, dateKey } from './format';
import { planStatus, RUN_PLANS } from './runPlans';
import { SPORTS } from './sports';
import { AppData, PlannedItem, SportType } from './store';

export type CalItem = {
  key: string;
  date: string;
  title: string;
  note?: string;
  source: 'eigen' | 'laufplan';
  kind: PlannedItem['kind'] | 'lauf';
  planId?: string;
  sport?: SportType;
  iv?: string;
  done: boolean;
};

/** Standard-Wochentage für Laufplan-Einheiten (0 = Montag): 3 Läufe → Di, Do, Sa */
const DEFAULT_DAYS: Record<number, number[]> = { 1: [5], 2: [1, 5], 3: [1, 3, 5], 4: [1, 3, 5, 6], 5: [0, 1, 3, 5, 6] };

export function calendarItems(data: AppData, from: string, to: string): CalItem[] {
  const out: CalItem[] = [];
  const done = data.workouts.filter((w) => w.finishedAt);
  const dayW = (d: string) => done.filter((w) => dateKey(new Date(w.startedAt)) === d);
  for (const p of data.schedule) {
    if (p.date < from || p.date > to) continue;
    const ws = dayW(p.date);
    const isDone =
      p.kind === 'kraft' ? ws.some((w) => SPORTS[w.type].sets) : p.kind === 'sport' ? ws.some((w) => w.type === p.sport) : false;
    out.push({ key: p.id, date: p.date, title: p.title, note: p.note, source: 'eigen', kind: p.kind, planId: p.planId, sport: p.sport, done: isDone });
  }
  const rp = data.runPlan && RUN_PLANS.find((x) => x.id === data.runPlan!.id);
  if (rp && data.runPlan) {
    const st = planStatus(rp, data.runPlan.start, data.workouts);
    st.weeks.forEach((wk, wi) =>
      wk.sessions.forEach((s, k) => {
        const id = `${wi}-${k}`;
        const days = DEFAULT_DAYS[wk.sessions.length] ?? DEFAULT_DAYS[3];
        const date = data.runPlanMoves[id] ?? addDays(wk.from, days[k] ?? k * 2);
        if (date < from || date > to) return;
        out.push({ key: `rp-${id}`, date, title: s.title, note: s.note, source: 'laufplan', kind: 'lauf', sport: 'run', iv: s.iv, done: s.done });
      }),
    );
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const plannedToday = (data: AppData) => calendarItems(data, dateKey(), dateKey()).filter((x) => !x.done);

/** Einheit auf einen anderen Tag legen */
export function moveItem(data: AppData, item: CalItem, date: string): AppData {
  if (item.source === 'laufplan') return { ...data, runPlanMoves: { ...data.runPlanMoves, [item.key.slice(3)]: date } };
  return { ...data, schedule: data.schedule.map((p) => (p.id === item.key ? { ...p, date } : p)) };
}

export const minutes = (secs: number) => Math.round(secs / 60);
export { activeSeconds };
