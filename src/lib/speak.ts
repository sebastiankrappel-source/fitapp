import { Platform } from 'react-native';

/** Ansage auf Deutsch über die Sprachausgabe des Geräts (läuft auch über Kopfhörer). */
export function speak(text: string) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  u.rate = 1.05;
  window.speechSynthesis.speak(u);
}

/** 345 s → „5 Minuten 45“ (für die Sprachausgabe) */
export function spokenDuration(sec: number) {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h} Stunde${h > 1 ? 'n' : ''} ${m} Minuten`;
  if (!m) return `${r} Sekunden`;
  const mw = m === 1 ? 'Minute' : 'Minuten';
  return r ? `${m} ${mw} ${r}` : `${m} ${mw}`;
}

/** 330 s/km → „5 Minuten 30“ (Tempo, für die Sprachausgabe) */
export function spokenPace(secPerKm: number) {
  if (!isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '';
  const s = Math.round(secPerKm);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} Minuten ${r}` : `${m} Minuten`;
}

/** 2500 m → „2,5 Kilometer“ */
export function spokenKm(m: number) {
  const km = Math.round(m / 100) / 10;
  return `${String(km).replace('.', ',')} Kilometer`;
}
