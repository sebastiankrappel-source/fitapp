// Pulsgurt-Verbindung im Browser (Web Bluetooth – Microsoft Edge oder Google Chrome).
// Nutzt den Bluetooth-Standard "Heart Rate Service", den z. B. Polar, Garmin (Puls übertragen),
// Amazfit Helio Strap, Wahoo usw. unterstützen.

import type { HrConnection, HrHandlers } from './hrDevice';

export type { HrConnection, HrHandlers };

/* Minimale Typen für Web Bluetooth (sind nicht in TypeScript enthalten) */
type Characteristic = EventTarget & { value?: DataView; startNotifications(): Promise<unknown> };
type BtDevice = EventTarget & {
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{
      getPrimaryService(s: string): Promise<{ getCharacteristic(c: string): Promise<Characteristic> }>;
    }>;
    disconnect(): void;
  };
};
type Bluetooth = { requestDevice(o: object): Promise<BtDevice> };

function bluetooth(): Bluetooth | undefined {
  return typeof navigator !== 'undefined' ? (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth : undefined;
}

export function hrSupport(): { ok: boolean; reason?: string } {
  if (!bluetooth()) {
    return {
      ok: false,
      reason: 'Dieser Browser kann kein Bluetooth. Öffne die App in Microsoft Edge oder Google Chrome.',
    };
  }
  return { ok: true };
}

/** Pulswert aus der Bluetooth-Nachricht lesen (8 oder 16 Bit, je nach Flag). */
function parseHeartRate(view: DataView) {
  const flags = view.getUint8(0);
  return flags & 0x01 ? view.getUint16(1, true) : view.getUint8(1);
}

export async function connectHeartRate({ onBpm, onDisconnect }: HrHandlers): Promise<HrConnection> {
  const bt = bluetooth();
  if (!bt) throw new Error(hrSupport().reason);

  // Öffnet das Auswahlfenster des Browsers mit allen Geräten, die Puls senden
  const device = await bt.requestDevice({ filters: [{ services: ['heart_rate'] }] });
  let stoppedByUser = false;

  const listener = (e: Event) => {
    const value = (e.target as Characteristic).value;
    if (value) {
      const bpm = parseHeartRate(value);
      if (bpm > 0) onBpm(bpm);
    }
  };

  const setup = async () => {
    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService('heart_rate');
    const characteristic = await service.getCharacteristic('heart_rate_measurement');
    characteristic.addEventListener('characteristicvaluechanged', listener);
    await characteristic.startNotifications();
  };

  device.addEventListener('gattserverdisconnected', async () => {
    if (stoppedByUser) return;
    // Automatisch neu verbinden, z. B. wenn der Gurt kurz außer Reichweite war
    for (let attempt = 1; attempt <= 5; attempt++) {
      await new Promise((r) => setTimeout(r, attempt * 1000));
      if (stoppedByUser) return;
      try {
        await setup();
        return;
      } catch {
        // nächster Versuch
      }
    }
    onDisconnect();
  });

  await setup();

  return {
    name: device.name || 'Pulsgurt',
    disconnect: () => {
      stoppedByUser = true;
      if (device.gatt?.connected) device.gatt.disconnect();
    },
  };
}
