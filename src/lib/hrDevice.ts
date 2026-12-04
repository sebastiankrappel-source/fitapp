// Pulsgurt-Verbindung in der installierten iPhone-App (Bluetooth, Standard „Heart Rate Service“).
// Funktioniert mit Amazfit Helio Strap, Garmin („Herzfrequenz übertragen“), Polar, Wahoo usw.
// Die Verbindung bleibt auch bei gesperrtem Bildschirm bestehen. Die Browser-Version steht in hrDevice.web.ts.

import { BleManager, Device, State, Subscription } from 'react-native-ble-plx';

export type HrConnection = { name: string; disconnect: () => void };
export type HrHandlers = {
  onBpm: (bpm: number) => void;
  /** Abstände zwischen Herzschlägen in ms (für HRV), wenn der Gurt sie sendet */
  onRr?: (rr: number[]) => void;
  onDisconnect: () => void;
};

const HR_SERVICE = '0000180d-0000-1000-8000-00805f9b34fb';
const HR_MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb';

let manager: BleManager | null = null;
const ble = () => (manager ??= new BleManager());

export function hrSupport(): { ok: boolean; reason?: string } {
  return { ok: true };
}

/** Pulswert aus der Bluetooth-Nachricht lesen (8 oder 16 Bit, je nach Flag). */
function parseHeartRate(b64: string) {
  const raw = atob(b64);
  const b = (i: number) => raw.charCodeAt(i);
  const flags = b(0);
  const wide = flags & 0x01;
  const bpm = wide ? b(1) | (b(2) << 8) : b(1);
  let off = wide ? 3 : 2;
  if (flags & 0x08) off += 2;
  const rr: number[] = [];
  if (flags & 0x10) for (; off + 1 < raw.length; off += 2) rr.push(Math.round((((b(off) | (b(off + 1) << 8)) / 1024) * 1000)));
  return { bpm, rr };
}

/** Wartet, bis Bluetooth eingeschaltet ist (höchstens 5 s). */
async function bluetoothOn() {
  const m = ble();
  if ((await m.state()) === State.PoweredOn) return;
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => {
      sub.remove();
      reject(new Error('Bluetooth ist aus oder nicht erlaubt. Bitte im Kontrollzentrum einschalten und unter Einstellungen → FitApp → Bluetooth erlauben.'));
    }, 5000);
    const sub = m.onStateChange((s) => {
      if (s === State.PoweredOn) {
        clearTimeout(t);
        sub.remove();
        resolve();
      }
    }, true);
  });
}

/** Sucht 12 Sekunden nach einem Gerät, das Puls sendet, und nimmt das mit dem stärksten Signal. */
function findStrap(): Promise<Device> {
  const m = ble();
  return new Promise((resolve, reject) => {
    const found: Device[] = [];
    const finish = () => {
      m.stopDeviceScan();
      clearTimeout(t);
      const best = found.sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999))[0];
      if (best) resolve(best);
      else reject(new Error('Kein Pulsgurt gefunden. Gurt anlegen (Haut leicht anfeuchten) bzw. an der Uhr „Herzfrequenz übertragen“ starten und nochmal versuchen.'));
    };
    const t = setTimeout(finish, 12000);
    m.startDeviceScan([HR_SERVICE], null, (err, d) => {
      if (err) {
        clearTimeout(t);
        m.stopDeviceScan();
        reject(new Error(`Bluetooth-Fehler: ${err.message}`));
        return;
      }
      if (d && !found.some((x) => x.id === d.id)) {
        found.push(d);
        // Erstes Gerät gefunden: noch kurz warten, ob ein näheres dazukommt
        setTimeout(finish, 1500);
      }
    });
  });
}

export async function connectHeartRate({ onBpm, onRr, onDisconnect }: HrHandlers): Promise<HrConnection> {
  await bluetoothOn();
  const m = ble();
  const found = await findStrap();
  let stoppedByUser = false;
  let monitor: Subscription | null = null;

  const setup = async () => {
    const d = await m.connectToDevice(found.id, { autoConnect: false });
    await d.discoverAllServicesAndCharacteristics();
    monitor?.remove();
    monitor = d.monitorCharacteristicForService(HR_SERVICE, HR_MEASUREMENT, (err, c) => {
      if (err || !c?.value) return;
      const { bpm, rr } = parseHeartRate(c.value);
      if (bpm > 0) onBpm(bpm);
      if (rr.length && onRr) onRr(rr);
    });
  };

  await setup();

  const discSub = m.onDeviceDisconnected(found.id, async () => {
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
    discSub.remove();
    onDisconnect();
  });

  return {
    name: found.localName || found.name || 'Pulsgurt',
    disconnect: () => {
      stoppedByUser = true;
      monitor?.remove();
      discSub.remove();
      m.cancelDeviceConnection(found.id).catch(() => {});
    },
  };
}
