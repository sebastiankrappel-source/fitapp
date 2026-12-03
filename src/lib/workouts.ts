import { useMemo } from 'react';

import { LIBRARY } from './exerciseLibrary';
import { SPORTS } from './sports';
import { newId, Plan, SportType, Workout, WorkoutSet } from './store';

/** Standardliste = alle Übungen aus der Bibliothek. */
export const COMMON_EXERCISES = LIBRARY.map((e) => e.name);

/** Alle bekannten Übungsnamen (Standardliste + eigene aus Plänen und Trainings). */
export function allExerciseNames(workouts: Workout[], plans: Plan[]) {
  const names = new Set(COMMON_EXERCISES);
  plans.forEach((p) => p.exercises.forEach((e) => names.add(e.name)));
  workouts.forEach((w) => w.exercises.forEach((e) => names.add(e.name)));
  return [...names];
}

/** Gezählt werden alle Arbeitssätze mit eingetragenen Wiederholungen (keine Aufwärmsätze). */
export function countedSets(sets: WorkoutSet[]) {
  return sets.filter((s) => s.reps > 0 && !s.warmup);
}

/** Aufwärmgewicht: etwa die Hälfte, auf 2,5 kg gerundet. */
export function warmupWeight(weight: number) {
  return Math.round((weight * 0.5) / 2.5) * 2.5;
}

/** Trainingsvolumen = Summe aus Gewicht × Wiederholungen. */
export function workoutVolume(w: Workout) {
  return w.exercises.reduce(
    (sum, e) => sum + countedSets(e.sets).reduce((s, set) => s + set.weight * set.reps, 0),
    0,
  );
}

/**
 * Wie finishedWorkouts, aber bleibt dasselbe Objekt, solange sich an den abgeschlossenen Trainings nichts Wesentliches
 * ändert. So rechnen die Statistiken nicht während einer laufenden Aufzeichnung alle 5 Sekunden alles neu.
 */
export function useFinishedWorkouts(workouts: Workout[]) {
  const key = workouts
    .filter((w) => w.finishedAt)
    .map((w) => `${w.id}:${w.finishedAt}:${w.dem ? 1 : 0}:${w.shoeId ?? ''}:${w.type}:${w.hr.length}:${w.track.length}`)
    .join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => finishedWorkouts(workouts), [key]);
}

export function finishedWorkouts(workouts: Workout[]) {
  return workouts
    .filter((w) => w.finishedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** Sätze der Übung aus dem letzten abgeschlossenen Training (oder null). */
export function lastSetsFor(workouts: Workout[], name: string, excludeId?: string) {
  for (const w of finishedWorkouts(workouts)) {
    if (w.id === excludeId) continue;
    const ex = w.exercises.find((e) => e.name === name);
    const sets = ex ? countedSets(ex.sets) : [];
    if (sets.length) return sets;
  }
  return null;
}

/** Neues Training anlegen – leer oder aus einem Plan (mit Gewichten vom letzten Mal). */
export function createWorkout(workouts: Workout[], type: SportType, plan?: Plan): Workout {
  return {
    id: newId(),
    type,
    name: plan?.name ?? SPORTS[type].label,
    startedAt: new Date().toISOString(),
    pausedMs: 0,
    hr: [],
    track: [],
    exercises: (plan?.exercises ?? []).map((pe) => {
      const last = lastSetsFor(workouts, pe.name);
      const weight = last ? Math.max(...last.map((s) => s.weight)) : pe.weight;
      const warmups: WorkoutSet[] = Array.from({ length: pe.warmup ?? 0 }, () => ({
        id: newId(),
        reps: Math.max(pe.reps, 10),
        weight: warmupWeight(weight),
        done: false,
        warmup: true,
      }));
      return {
        id: newId(),
        name: pe.name,
        linkNext: pe.linkNext,
        sets: [
          ...warmups,
          ...Array.from({ length: Math.max(1, pe.sets) }, () => ({
            id: newId(),
            reps: pe.reps,
            weight,
            done: false,
          })),
        ],
      };
    }),
  };
}

/** Geschätztes Maximalgewicht für 1 Wiederholung (Epley-Formel). */
export function oneRepMax(weight: number, reps: number) {
  if (weight <= 0 || reps <= 0) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

export type ExerciseSession = {
  workoutId: string;
  date: string; // ISO
  sets: WorkoutSet[];
  topWeight: number;
  best1rm: number;
  volume: number;
};

/** Alle abgeschlossenen Trainings mit dieser Übung, neueste zuerst. */
export function exerciseHistory(workouts: Workout[], name: string): ExerciseSession[] {
  return finishedWorkouts(workouts).flatMap((w) => {
    const sets = countedSets(w.exercises.find((e) => e.name === name)?.sets ?? []);
    if (!sets.length) return [];
    return [
      {
        workoutId: w.id,
        date: w.startedAt,
        sets,
        topWeight: Math.max(...sets.map((s) => s.weight)),
        best1rm: Math.max(...sets.map((s) => oneRepMax(s.weight, s.reps))),
        volume: sets.reduce((sum, s) => sum + s.weight * s.reps, 0),
      },
    ];
  });
}

/** Bisherige Bestwerte (ohne das aktuelle Training). */
export function personalBests(workouts: Workout[], name: string, excludeId?: string) {
  const h = exerciseHistory(workouts, name).filter((s) => s.workoutId !== excludeId);
  return {
    topWeight: Math.max(0, ...h.map((s) => s.topWeight)),
    best1rm: Math.max(0, ...h.map((s) => s.best1rm)),
    maxReps: Math.max(0, ...h.flatMap((s) => s.sets.map((x) => x.reps))),
  };
}

/** Steigerungs-Tipp: Letztes Mal alle Sätze mit gleichem Gewicht und mind. den geplanten Wdh. geschafft. */
export function shouldIncrease(last: WorkoutSet[] | null, current: WorkoutSet[]) {
  if (!last || !current.length) return false;
  const weight = last[0].weight;
  const targetReps = Math.max(...current.map((s) => s.reps));
  const sameWeight = last.every((s) => s.weight === weight) && current.every((s) => s.weight === weight);
  return weight > 0 && sameWeight && last.length >= current.length && last.every((s) => s.reps >= targetReps);
}

/**
 * Steigerungsvorschlag aus dem letzten Mal (doppelte Progression + Anstrengung):
 * alle Sätze geschafft und nicht zu schwer (RPE ≤ 8 oder keine Angabe) → mehr Gewicht.
 * Sehr schwer (RPE ≥ 9,5) → Gewicht halten.
 */
export function progressionTip(name: string, last: WorkoutSet[] | null, current: WorkoutSet[]): { text: string; add: number } | null {
  if (!last?.length || !current.length || current.some((s) => s.done)) return null;
  const work = last.filter((s) => !s.warmup);
  if (!work.length) return null;
  const rpes = work.map((s) => s.rpe).filter((r): r is number => !!r);
  const avgRpe = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;
  const lower = /kniebeuge|kreuzheben|beinpresse|hip thrust|squat|deadlift/i.test(name);
  const step = lower ? 5 : 2.5;
  if (avgRpe !== null && avgRpe >= 9.5) return { text: `Letztes Mal war es sehr schwer (Anstrengung ${fmtR(avgRpe)}). Bleib heute beim Gewicht.`, add: 0 };
  if (shouldIncrease(last, current) && (avgRpe === null || avgRpe <= 8.5))
    return { text: `Letztes Mal alle Sätze geschafft${avgRpe !== null ? ` mit Anstrengung ${fmtR(avgRpe)}` : ''}. Probier heute +${String(step).replace('.', ',')} kg!`, add: step };
  if (work.every((s) => s.reps >= 12) && work[0].weight > 0) return { text: `Schon 12 Wiederholungen oder mehr. Zeit für +${String(step).replace('.', ',')} kg und dafür weniger Wiederholungen.`, add: step };
  return null;
}
const fmtR = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
