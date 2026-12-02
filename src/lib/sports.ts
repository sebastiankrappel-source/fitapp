import type { ComponentProps } from 'react';
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import type { SportType } from './store';

export type SportInfo = {
  label: string;
  /** Icon-Name aus MaterialCommunityIcons */
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: string;
  /** Outdoor: Strecke per GPS aufzeichnen */
  gps: boolean;
  /** Sätze und Gewichte eintragen */
  sets: boolean;
  /** Tempo in min/km anzeigen (sonst km/h) */
  pace: boolean;
  /** Kalorienverbrauch (MET-Wert) */
  met: number;
};

const s = (label: string, icon: SportInfo['icon'], color: string, gps: boolean, pace: boolean, met: number): SportInfo => ({
  label, icon, color, gps, sets: false, pace, met,
});

export const SPORTS: Record<SportType, SportInfo> = {
  run: s('Laufen', 'run', '#F97316', true, true, 9.8),
  ride: s('Radfahren', 'bike', '#0EA5E9', true, false, 7.5),
  strength: { label: 'Krafttraining', icon: 'dumbbell', color: '#4F46E5', gps: false, sets: true, pace: false, met: 5 },
  walk: s('Gehen', 'walk', '#14B8A6', true, true, 3.5),
  hike: s('Wandern', 'hiking', '#65A30D', true, true, 6),
  mtb: s('Mountainbike', 'bike-fast', '#0284C7', true, false, 8.5),
  swim: s('Schwimmen', 'swim', '#0891B2', false, false, 7),
  rowing: s('Rudergerät', 'rowing', '#7C3AED', false, false, 7),
  elliptical: s('Crosstrainer', 'run-fast', '#DB2777', false, false, 5),
  spinning: s('Spinning', 'bike', '#EA580C', false, false, 8.5),
  yoga: s('Yoga', 'yoga', '#A855F7', false, false, 2.5),
  hiit: s('HIIT', 'lightning-bolt', '#E11D48', false, false, 8),
  other: s('Sonstiges', 'heart-pulse', '#64748B', false, false, 6),
};

/** Ausdauer-Hauptsportarten (große Kacheln) */
export const MAIN_CARDIO: SportType[] = ['run', 'ride'];
/** Weitere Sportarten */
export const MORE_SPORTS: SportType[] = ['walk', 'hike', 'mtb', 'swim', 'rowing', 'elliptical', 'spinning', 'yoga', 'hiit', 'other'];
/** Alle Sportarten (z. B. Filter im Verlauf) */
export const SPORT_ORDER: SportType[] = ['run', 'ride', 'strength', ...MORE_SPORTS];
