// Schrittfrequenz über den Bewegungssensor des Handys (Schritte pro Minute).
// Jeder Schritt erzeugt einen kurzen Stoß in der Beschleunigung. Diese Spitzen werden gezählt.

type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iPhone: Erlaubnis für den Bewegungssensor. Muss direkt nach einem Tippen aufgerufen werden. */
export async function requestMotionPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return false;
  const req = (DeviceMotionEvent as unknown as MotionPermission).requestPermission;
  if (!req) return true;
  try {
    return (await req.call(DeviceMotionEvent)) === 'granted';
  } catch {
    return false;
  }
}

export function watchCadence(onSpm: (spm: number) => void, demo = false): () => void {
  if (demo) {
    const id = setInterval(() => onSpm(Math.round(164 + Math.random() * 8)), 5000);
    return () => clearInterval(id);
  }
  if (typeof window === 'undefined') return () => {};
  let avg = 9.81;
  let prev = 0;
  let rising = false;
  let lastStep = 0;
  const steps: number[] = [];
  const onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    const mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    avg = avg * 0.95 + mag * 0.05; // gleitender Mittelwert (Schwerkraft)
    const v = mag - avg;
    const now = performance.now();
    if (v > prev) rising = true;
    else if (rising && prev > 1.5 && now - lastStep > 250) {
      // Spitze erkannt
      lastStep = now;
      steps.push(now);
      rising = false;
    } else rising = false;
    prev = v;
  };
  window.addEventListener('devicemotion', onMotion);
  const id = setInterval(() => {
    const now = performance.now();
    while (steps.length && now - steps[0] > 10000) steps.shift();
    if (steps.length >= 10) onSpm(Math.round(steps.length * 6));
  }, 5000);
  return () => {
    window.removeEventListener('devicemotion', onMotion);
    clearInterval(id);
  };
}
