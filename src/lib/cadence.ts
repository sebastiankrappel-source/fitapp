// Schrittfrequenz in der installierten iPhone-App über den Schrittzähler des iPhones.
// Die Browser-Version steht in cadence.web.ts.
import { Pedometer } from 'expo-sensors';

export async function requestMotionPermission() {
  try {
    return (await Pedometer.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export function watchCadence(onSpm: (spm: number) => void, demo = false): () => void {
  if (demo) {
    const id = setInterval(() => onSpm(Math.round(164 + Math.random() * 8)), 5000);
    return () => clearInterval(id);
  }
  // Zählerstand mit Zeit merken, Frequenz über die letzten 15 Sekunden
  const hist: { at: number; steps: number }[] = [];
  let sub: { remove: () => void } | null = null;
  try {
    sub = Pedometer.watchStepCount((r) => hist.push({ at: Date.now(), steps: r.steps }));
  } catch {
    return () => {};
  }
  const id = setInterval(() => {
    const now = Date.now();
    while (hist.length > 2 && now - hist[0].at > 15000) hist.shift();
    if (hist.length < 2) return;
    const a = hist[0];
    const b = hist[hist.length - 1];
    const min = (b.at - a.at) / 60000;
    if (min > 0.08 && b.steps > a.steps) onSpm(Math.round((b.steps - a.steps) / min));
  }, 5000);
  return () => {
    sub?.remove();
    clearInterval(id);
  };
}
