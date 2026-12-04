import { AnnounceSay, RunSettings } from './store';
import { spokenDuration, spokenKm, spokenPace } from './speak';

export const ANNOUNCE_SAY_DEFAULT: AnnounceSay = { time: true, split: true, avg: true, hr: true, route: true, pause: true };

export const ANNOUNCE_EVERY: { key: string; label: string }[] = [
  { key: 'km:0.5', label: '0,5 km' },
  { key: 'km:1', label: '1 km' },
  { key: 'km:2', label: '2 km' },
  { key: 'km:5', label: '5 km' },
  { key: 'min:5', label: '5 min' },
  { key: 'min:10', label: '10 min' },
];

export const ANNOUNCE_SAY_LABELS: { key: keyof AnnounceSay; label: string }[] = [
  { key: 'time', label: 'Zeit' },
  { key: 'split', label: 'Tempo letzter Abschnitt' },
  { key: 'avg', label: 'Durchschnitt' },
  { key: 'hr', label: 'Puls' },
  { key: 'route', label: 'Rest der Route' },
  { key: 'pause', label: 'Pause und Weiter' },
];

export function announceEvery(set: RunSettings): { unit: 'km' | 'min'; step: number } {
  const [u, v] = (set.announceEvery ?? 'km:1').split(':');
  const step = Number(v) > 0 ? Number(v) : 1;
  return { unit: u === 'min' ? 'min' : 'km', step };
}

export function announceSay(set: RunSettings): AnnounceSay {
  return { ...ANNOUNCE_SAY_DEFAULT, ...set.announceSay };
}

export function everyLabel(set: RunSettings) {
  return ANNOUNCE_EVERY.find((e) => e.key === (set.announceEvery ?? 'km:1'))?.label ?? '1 km';
}

/** Text einer Zwischen-Ansage. pace = Lauf (min/km), sonst Rad (km/h). */
export function announceText(o: {
  say: AnnounceSay;
  pace: boolean;
  dist: number; // m gesamt
  seconds: number; // aktive Sekunden gesamt
  segDist: number; // m im letzten Abschnitt
  segSec: number; // s im letzten Abschnitt
  bpm?: number;
  routeLeft?: number; // m bis zum Routenende
}) {
  const { say } = o;
  const parts: string[] = [`${spokenKm(o.dist)}.`];
  if (say.time) parts.push(`Zeit ${spokenDuration(o.seconds)}.`);
  const tempo = (m: number, s: number) =>
    o.pace ? spokenPace(s / (m / 1000)) : m > 0 && s > 0 ? `${String(Math.round((m / s) * 36) / 10).replace('.', ',')} Kilometer pro Stunde` : '';
  if (say.split && o.segDist > 50) {
    const t = tempo(o.segDist, o.segSec);
    if (t) parts.push(`${o.pace ? 'Tempo' : 'Geschwindigkeit'} zuletzt ${t}.`);
  }
  if (say.avg && o.dist > 50) {
    const t = tempo(o.dist, o.seconds);
    if (t) parts.push(`Schnitt ${t}.`);
  }
  if (say.hr && o.bpm) parts.push(`Puls ${o.bpm}.`);
  if (say.route && o.routeLeft !== undefined) {
    parts.push(o.routeLeft < 150 ? 'Gleich am Ziel der Route.' : `Noch ${spokenKm(o.routeLeft)} bis zum Ziel.`);
  }
  return parts.join(' ');
}
