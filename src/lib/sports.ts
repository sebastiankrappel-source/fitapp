import type { ComponentProps } from 'react';
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import type { SportType } from './store';

export type SportCategory = 'draussen' | 'wasser' | 'fitness' | 'ball';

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
  /** Kalorienverbrauch (MET-Wert, Compendium of Physical Activities, gerundet) */
  met: number;
  cat: SportCategory;
};

const s = (label: string, icon: SportInfo['icon'], color: string, gps: boolean, pace: boolean, met: number, cat: SportCategory): SportInfo => ({
  label, icon, color, gps, sets: false, pace, met, cat,
});

export const SPORTS: Record<SportType, SportInfo> = {
  run: s('Laufen', 'run', '#F97316', true, true, 9.8, 'draussen'),
  ride: s('Radfahren', 'bike', '#0EA5E9', true, false, 7.5, 'draussen'),
  strength: { label: 'Krafttraining', icon: 'dumbbell', color: '#4F46E5', gps: false, sets: true, pace: false, met: 5, cat: 'fitness' },
  // Draußen mit GPS
  trailrun: s('Trailrunning', 'image-filter-hdr', '#C2410C', true, true, 10, 'draussen'),
  walk: s('Gehen', 'walk', '#14B8A6', true, true, 3.5, 'draussen'),
  nordicwalk: s('Nordic Walking', 'walk', '#0D9488', true, true, 4.8, 'draussen'),
  hike: s('Wandern', 'hiking', '#65A30D', true, true, 6, 'draussen'),
  roadbike: s('Rennrad', 'bike-fast', '#0369A1', true, false, 10, 'draussen'),
  mtb: s('Mountainbike', 'bike-fast', '#0284C7', true, false, 8.5, 'draussen'),
  inline: s('Inlineskaten', 'rollerblade', '#9333EA', true, false, 7.5, 'draussen'),
  golf: s('Golf', 'golf', '#16A34A', true, true, 4.8, 'draussen'),
  horse: s('Reiten', 'horse-human', '#92400E', true, false, 5.5, 'draussen'),
  // Wasser und Schnee
  swim: s('Schwimmen (Halle)', 'swim', '#0891B2', false, false, 7, 'wasser'),
  openwater: s('Freiwasser', 'swim', '#0E7490', true, false, 8, 'wasser'),
  sup: s('Stand-up-Paddling', 'surfing', '#06B6D4', true, false, 6, 'wasser'),
  kayak: s('Kajak & Kanu', 'kayaking', '#0284C7', true, false, 5, 'wasser'),
  xcski: s('Skilanglauf', 'ski-cross-country', '#2563EB', true, false, 9, 'wasser'),
  ski: s('Ski alpin', 'ski', '#1D4ED8', true, false, 5.3, 'wasser'),
  snowboard: s('Snowboard', 'snowboard', '#4338CA', true, false, 5.3, 'wasser'),
  // Fitness und Studio
  treadmill: s('Laufband', 'run-fast', '#EA580C', false, true, 9, 'fitness'),
  spinning: s('Spinning / Indoor-Rad', 'bike', '#EA580C', false, false, 8.5, 'fitness'),
  rowing: s('Rudergerät', 'rowing', '#7C3AED', false, false, 7, 'fitness'),
  elliptical: s('Crosstrainer', 'run-fast', '#DB2777', false, false, 5, 'fitness'),
  stairs: s('Treppensteiger', 'stairs-up', '#BE185D', false, false, 9, 'fitness'),
  hiit: s('HIIT', 'lightning-bolt', '#E11D48', false, false, 8, 'fitness'),
  functional: s('Functional / CrossFit', 'weight-lifter', '#B91C1C', false, false, 8, 'fitness'),
  circuit: s('Zirkeltraining', 'arm-flex', '#DC2626', false, false, 7, 'fitness'),
  jumprope: s('Seilspringen', 'jump-rope', '#F43F5E', false, false, 11, 'fitness'),
  yoga: s('Yoga', 'yoga', '#A855F7', false, false, 2.5, 'fitness'),
  pilates: s('Pilates', 'human-handsup', '#C026D3', false, false, 3, 'fitness'),
  mobility: s('Dehnen & Mobility', 'human', '#8B5CF6', false, false, 2.3, 'fitness'),
  dance: s('Tanzen', 'dance-ballroom', '#EC4899', false, false, 5.5, 'fitness'),
  climbing: s('Klettern & Bouldern', 'carabiner', '#78716C', false, false, 7.5, 'fitness'),
  // Ball- und Kampfsport
  tennis: s('Tennis', 'tennis', '#84CC16', false, false, 7.3, 'ball'),
  badminton: s('Badminton', 'badminton', '#22C55E', false, false, 5.5, 'ball'),
  squash: s('Squash', 'tennis', '#15803D', false, false, 7.3, 'ball'),
  tabletennis: s('Tischtennis', 'table-tennis', '#10B981', false, false, 4, 'ball'),
  soccer: s('Fußball', 'soccer', '#16A34A', false, false, 7, 'ball'),
  basketball: s('Basketball', 'basketball', '#EA580C', false, false, 6.5, 'ball'),
  volleyball: s('Volleyball', 'volleyball', '#F59E0B', false, false, 4, 'ball'),
  handball: s('Handball', 'handball', '#D97706', false, false, 8, 'ball'),
  boxing: s('Boxen', 'boxing-glove', '#B91C1C', false, false, 7.8, 'ball'),
  martial: s('Kampfsport', 'karate', '#7F1D1D', false, false, 10, 'ball'),
  other: s('Sonstiges', 'heart-pulse', '#64748B', false, false, 6, 'fitness'),
};

/** Ausdauer-Hauptsportarten (große Kacheln) */
export const MAIN_CARDIO: SportType[] = ['run', 'ride'];

export const CATEGORIES: { key: SportCategory; label: string }[] = [
  { key: 'draussen', label: 'Draußen' },
  { key: 'wasser', label: 'Wasser & Schnee' },
  { key: 'fitness', label: 'Fitness & Studio' },
  { key: 'ball', label: 'Ball- & Kampfsport' },
];

/** Weitere Sportarten (alles außer Laufen, Radfahren, Krafttraining) */
export const MORE_SPORTS = (Object.keys(SPORTS) as SportType[]).filter((t) => !['run', 'ride', 'strength'].includes(t));
/** Alle Sportarten (z. B. Filter im Verlauf) */
export const SPORT_ORDER: SportType[] = ['run', 'ride', 'strength', ...MORE_SPORTS];
