import { createContext, ReactNode, RefObject, useCallback, useContext, useRef, useState } from 'react';

import { connectHeartRate, HrConnection, hrSupport } from './hrDevice';

type HrStatus = 'disconnected' | 'connecting' | 'connected';

type Sensors = {
  status: HrStatus;
  deviceName?: string;
  bpm: number | null;
  error?: string;
  support: { ok: boolean; reason?: string };
  /** Testmodus: simulierter Puls und simuliertes GPS */
  demo: boolean;
  setDemo: (on: boolean) => void;
  connect: () => Promise<void>;
  disconnect: () => void;
  /** Letzter Pulswert mit Zeitpunkt (für die Aufzeichnung) */
  latest: RefObject<{ bpm: number; at: number } | null>;
  /** Herzschlag-Abstände (ms) abonnieren, z. B. für die Erholungsmessung. Gibt eine Abmelde-Funktion zurück. */
  onRr: (fn: (rr: number[]) => void) => () => void;
};

const SensorContext = createContext<Sensors | null>(null);

function startDemoHr(onBpm: (bpm: number) => void, onRr: (rr: number[]) => void, resting: boolean): HrConnection {
  let value = resting ? 58 : 75;
  let t = 0;
  const id = setInterval(() => {
    t++;
    const target = resting ? 56 + 3 * Math.sin(t / 20) : 128 + 32 * Math.sin(t / 80) + Math.min(15, t / 60);
    value += (target - value) * 0.08 + (Math.random() - 0.5) * 3;
    onBpm(Math.round(value));
    // ungefähr ein Herzschlag-Abstand pro Sekunde, mit natürlicher Schwankung
    const base = 60000 / value;
    onRr([Math.round(base + (Math.random() - 0.5) * (resting ? 120 : 30))]);
  }, 1000);
  return { name: 'Test-Pulsgurt', disconnect: () => clearInterval(id) };
}

export function SensorProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<HrStatus>('disconnected');
  const [deviceName, setDeviceName] = useState<string>();
  const [bpm, setBpm] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [demo, setDemoState] = useState(false);
  const latest = useRef<{ bpm: number; at: number } | null>(null);
  const connection = useRef<HrConnection | null>(null);
  const rrListeners = useRef(new Set<(rr: number[]) => void>());
  const emitRr = useCallback((rr: number[]) => rrListeners.current.forEach((fn) => fn(rr)), []);
  const onRr = useCallback((fn: (rr: number[]) => void) => {
    rrListeners.current.add(fn);
    return () => {
      rrListeners.current.delete(fn);
    };
  }, []);

  const onBpm = useCallback((value: number) => {
    latest.current = { bpm: value, at: Date.now() };
    setBpm(value);
  }, []);

  const reset = () => {
    connection.current = null;
    latest.current = null;
    setStatus('disconnected');
    setBpm(null);
  };

  const disconnect = useCallback(() => {
    connection.current?.disconnect();
    reset();
  }, []);

  const connect = async () => {
    setError(undefined);
    if (demo) {
      // Auf der Erholungs-Seite simuliert der Testmodus einen Ruhepuls
      const resting = typeof location !== 'undefined' && location.pathname.includes('recovery');
      connection.current = startDemoHr(onBpm, emitRr, resting);
      setDeviceName(connection.current.name);
      setStatus('connected');
      return;
    }
    setStatus('connecting');
    try {
      connection.current = await connectHeartRate({
        onBpm,
        onRr: emitRr,
        onDisconnect: () => {
          reset();
          setError('Verbindung zum Pulsgurt verloren. Bitte neu verbinden.');
        },
      });
      setDeviceName(connection.current.name);
      setStatus('connected');
    } catch (e) {
      reset();
      const msg = e instanceof Error ? e.message : String(e);
      // Abbrechen im Auswahlfenster ist kein Fehler
      if (!/cancel|abgebrochen/i.test(msg)) setError(msg);
    }
  };

  const setDemo = (on: boolean) => {
    disconnect();
    setError(undefined);
    setDemoState(on);
  };

  return (
    <SensorContext.Provider
      value={{
        status,
        deviceName,
        bpm,
        error,
        support: demo ? { ok: true } : hrSupport(),
        demo,
        setDemo,
        connect,
        disconnect,
        latest,
        onRr,
      }}
    >
      {children}
    </SensorContext.Provider>
  );
}

export function useSensors() {
  const s = useContext(SensorContext);
  if (!s) throw new Error('useSensors muss innerhalb von <SensorProvider> verwendet werden');
  return s;
}
