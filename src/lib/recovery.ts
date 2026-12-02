// Erholungsmessung am Morgen: Ruhepuls und Herzfrequenzvariabilität (HRV) aus den Herzschlag-Abständen.
import { RecoveryEntry } from './store';

/** Fehlerhafte Herzschläge entfernen (zu kurz, zu lang oder Sprung über 20 %) */
export function cleanRr(rr: number[]) {
  const out: number[] = [];
  for (const r of rr) {
    if (r < 300 || r > 2000) continue;
    const prev = out[out.length - 1];
    if (prev && Math.abs(r - prev) / prev > 0.2) continue;
    out.push(r);
  }
  return out;
}

/** RMSSD: übliches Maß für die HRV (ms). Höher = entspannter, besser erholt. */
export function rmssd(rr: number[]) {
  if (rr.length < 20) return null;
  let sum = 0;
  for (let i = 1; i < rr.length; i++) sum += (rr[i] - rr[i - 1]) ** 2;
  return Math.sqrt(sum / (rr.length - 1));
}

export function restingHr(rr: number[]) {
  if (!rr.length) return null;
  const mean = rr.reduce((a, b) => a + b, 0) / rr.length;
  return Math.round(60000 / mean);
}

const MIN_BASELINE = 3;

/**
 * Erholung 0–100 im Vergleich zu deinen eigenen letzten Messungen (bis 30):
 * höhere HRV und niedrigerer Ruhepuls als sonst = gut erholt.
 */
export function recoveryScore(hrv: number, rhr: number, sleep: 1 | 2 | 3 | undefined, history: RecoveryEntry[]) {
  const base = history.slice(-30);
  if (base.length < MIN_BASELINE) return null;
  const ln = base.map((e) => Math.log(e.hrv));
  const mean = ln.reduce((a, b) => a + b, 0) / ln.length;
  const sd = Math.max(0.08, Math.sqrt(ln.reduce((a, b) => a + (b - mean) ** 2, 0) / ln.length));
  const rhrMean = base.reduce((a, e) => a + e.rhr, 0) / base.length;
  const zHrv = (Math.log(hrv) - mean) / sd;
  const dRhr = rhr - rhrMean;
  let score = 60 + zHrv * 18 - dRhr * 3;
  if (sleep === 1) score -= 10;
  if (sleep === 3) score += 5;
  return Math.max(1, Math.min(99, Math.round(score)));
}

export function baselineCount(history: RecoveryEntry[]) {
  return { have: Math.min(history.length, MIN_BASELINE), need: MIN_BASELINE };
}

export function recoveryLabel(score: number | null) {
  if (score === null) return { text: 'Kalibrierung', color: '#6B7280', tip: 'Die ersten Messungen dienen als deine Vergleichswerte.' };
  if (score >= 67) return { text: 'Gut erholt', color: '#16A34A', tip: 'Dein Körper ist bereit. Ein hartes Training oder Intervalle passen heute gut.' };
  if (score >= 34) return { text: 'Mittel erholt', color: '#D97706', tip: 'Normales Training ist okay. Bei sehr harten Einheiten lieber etwas Tempo rausnehmen.' };
  return { text: 'Wenig erholt', color: '#DC2626', tip: 'Heute lieber locker: Spaziergang, lockerer Lauf in Zone 1–2, Mobility oder Pause.' };
}
