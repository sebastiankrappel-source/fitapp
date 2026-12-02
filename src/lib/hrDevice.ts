// Pulsgurt-Verbindung auf dem Handy.
// Die Browser-Version steht in hrDevice.web.ts. Auf iPhone/Android braucht Bluetooth
// eine installierte App (Entwicklungs-Build) – das wird im nächsten Schritt ergänzt.

export type HrConnection = { name: string; disconnect: () => void };
export type HrHandlers = {
  onBpm: (bpm: number) => void;
  /** Abstände zwischen Herzschlägen in ms (für HRV), wenn der Gurt sie sendet */
  onRr?: (rr: number[]) => void;
  onDisconnect: () => void;
};

const REASON =
  'Auf dem Handy funktioniert der Pulsgurt erst in der installierten FitApp. Bis dahin: am PC in Edge/Chrome verbinden.';

export function hrSupport(): { ok: boolean; reason?: string } {
  return { ok: false, reason: REASON };
}

export async function connectHeartRate(_handlers: HrHandlers): Promise<HrConnection> {
  throw new Error(REASON);
}
