// Aufzeichnung des laufenden Trainings: Zeit, Puls (1× pro Sekunde) und GPS-Strecke.
// Die Messwerte werden gesammelt und alle 5 Sekunden im Speicher abgelegt,
// damit nichts verloren geht, wenn die App zwischendurch geschlossen wird.

import { router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { activeSeconds, effectiveProfile, maxHrOf, recentSpeed, trackDistance, zoneIndex } from './analysis';
import { watchDemoLocation, watchLocation } from './location';
import { useSensors } from './sensors';
import { speak, spokenDuration } from './speak';
import { SPORTS } from './sports';
import { HrSample, Plan, SportType, TrackPoint, useStore, Workout } from './store';
import { createWorkout } from './workouts';

/** 'off' = kein GPS, 'searching' = wartet auf Signal, 'ok' = läuft, sonst Fehlermeldung */
export type GpsState = 'off' | 'searching' | 'ok' | string;

type Recorder = {
  active?: Workout;
  elapsed: number;
  distance: number;
  speed: number;
  gps: GpsState;
  /** Genauigkeit des letzten GPS-Punkts in Metern */
  gpsAcc: number | null;
  start: (type: SportType, plan?: Plan, opts?: { replace?: boolean }) => void;
  pause: () => void;
  resume: () => void;
  finish: () => string | undefined;
  discard: () => void;
};

const RecorderContext = createContext<Recorder | null>(null);

export function RecorderProvider({ children }: { children: ReactNode }) {
  const { data, update } = useStore();
  const sensors = useSensors();
  const active = data.workouts.find((w) => !w.finishedAt);

  const activeRef = useRef(active);
  activeRef.current = active;
  const dataRef = useRef(data);
  dataRef.current = data;

  // Für Auto-Pause und Ansagen
  const segRef = useRef(0);
  const lastFixAt = useRef(0);
  const probe = useRef<{ at: number; lat: number; lon: number }[]>([]);
  const lastKm = useRef(0);
  const lastKmAt = useRef(0);
  const zoneSince = useRef<{ dir: 0 | 1 | -1; since: number }>({ dir: 0, since: 0 });
  const lastZoneAlert = useRef(0);
  const hrBuffer = useRef<HrSample[]>([]);
  const trackBuffer = useRef<TrackPoint[]>([]);

  const [elapsed, setElapsed] = useState(0);
  const [distance, setDistance] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [gps, setGps] = useState<GpsState>('off');
  const [gpsAcc, setGpsAcc] = useState<number | null>(null);

  const changeActive = useCallback(
    (fn: (w: Workout) => Workout) => {
      const id = activeRef.current?.id;
      if (id) update((d) => ({ ...d, workouts: d.workouts.map((w) => (w.id === id ? fn(w) : w)) }));
    },
    [update],
  );

  /** Gesammelte Messwerte in den Speicher schreiben. */
  const flush = useCallback(() => {
    const hr = hrBuffer.current;
    const track = trackBuffer.current;
    if (!hr.length && !track.length) return;
    hrBuffer.current = [];
    trackBuffer.current = [];
    changeActive((w) => ({ ...w, hr: [...w.hr, ...hr], track: [...w.track, ...track] }));
  }, [changeActive]);

  // Jede Sekunde: Zeit aktualisieren, Puls speichern, alle 5 s sichern
  const activeId = active?.id;
  useEffect(() => {
    if (!activeId) return;
    let tick = 0;
    const id = setInterval(() => {
      const w = activeRef.current;
      if (!w) return;
      const seconds = activeSeconds(w);
      setElapsed(seconds);
      if (!w.pausedAt) {
        const last = sensors.latest.current;
        if (last && Date.now() - last.at < 5000) hrBuffer.current.push({ t: Math.round(seconds), bpm: last.bpm });
      }
      const fullTrack = [...w.track, ...trackBuffer.current];
      const dist = trackDistance(fullTrack);
      setDistance(dist);
      setSpeed(w.pausedAt ? 0 : recentSpeed(fullTrack));
      if (!w.pausedAt && SPORTS[w.type].gps) coach(w, fullTrack, dist, seconds);
      if (++tick % 5 === 0) flush();
    }, 1000);
    return () => clearInterval(id);
  }, [activeId, flush, sensors.latest]);

  /** Auto-Pause, Kilometer-Ansage und Pulszonen-Warnung (jede Sekunde während der Bewegung). */
  const coach = (w: Workout, track: TrackPoint[], dist: number, seconds: number) => {
    const set = dataRef.current.runSettings;
    const now = Date.now();

    // Auto-Pause: GPS ist frisch, aber du bewegst dich seit 10 s kaum noch
    const segPts = track.filter((p) => p.seg === segRef.current);
    if (
      set.autoPause && segPts.length > 1 && now - lastFixAt.current < 5000 &&
      segPts[segPts.length - 1].t - segPts[0].t >= 15 && recentSpeed(segPts, 10) < 0.7
    ) {
      flush();
      probe.current = [];
      changeActive((x) => (x.pausedAt ? x : { ...x, pausedAt: new Date().toISOString(), autoPaused: true }));
      speak('Automatische Pause');
      return;
    }

    // Ansage bei jedem vollen Kilometer
    const km = Math.floor(dist / 1000);
    if (km > lastKm.current) {
      const split = seconds - lastKmAt.current;
      lastKm.current = km;
      lastKmAt.current = seconds;
      if (set.kmAnnounce) {
        const bpm = sensors.latest.current && now - sensors.latest.current.at < 5000 ? sensors.latest.current.bpm : 0;
        speak(
          `${km} Kilometer. Zeit ${spokenDuration(seconds)}. Letzter Kilometer ${spokenDuration(split)}.` +
            (bpm ? ` Puls ${bpm}.` : ''),
        );
      }
    }

    // Pulszone: 30 s darüber oder 60 s darunter → Hinweis (höchstens alle 90 s)
    const last = sensors.latest.current;
    if (set.zoneAlert && last && now - last.at < 5000) {
      const zone = zoneIndex(last.bpm, maxHrOf(effectiveProfile(dataRef.current)));
      const dir: 0 | 1 | -1 = zone > set.targetZone ? 1 : zone < set.targetZone ? -1 : 0;
      if (dir !== zoneSince.current.dir) zoneSince.current = { dir, since: now };
      const held = now - zoneSince.current.since;
      const warm = seconds > 180; // die ersten 3 Minuten zum Einlaufen
      if (dir !== 0 && now - lastZoneAlert.current > 90000 && ((dir === 1 && held > 30000) || (dir === -1 && warm && held > 60000))) {
        lastZoneAlert.current = now;
        speak(
          dir === 1
            ? `Puls ${last.bpm}, Zone ${zone + 1}. Etwas langsamer.`
            : `Puls ${last.bpm}, Zone ${zone + 1}. Du darfst etwas schneller.`,
        );
      }
    }
  };

  /** Während der Auto-Pause: Geht es wieder los? (über 1,5 m/s in den letzten Sekunden) */
  const checkAutoResume = (f: { lat: number; lon: number }) => {
    const now = Date.now();
    probe.current = [...probe.current.filter((p) => now - p.at < 8000), { at: now, ...f }];
    const p = probe.current;
    if (p.length < 3) return;
    let d = 0;
    for (let i = 1; i < p.length; i++) d += haversineM(p[i - 1], p[i]);
    const dt = (p[p.length - 1].at - p[0].at) / 1000;
    if (dt >= 3 && d / dt > 1.5) {
      probe.current = [];
      segRef.current += 1;
      changeActive((w) =>
        w.pausedAt && w.autoPaused
          ? { ...w, pausedMs: w.pausedMs + Date.now() - Date.parse(w.pausedAt), pausedAt: undefined, autoPaused: undefined }
          : w,
      );
      speak('Weiter gehts');
    }
  };

  // GPS bei Lauf/Rad. Bei Auto-Pause läuft es weiter, damit die App merkt, wenn du wieder losläufst.
  const useGps = active ? SPORTS[active.type].gps : false;
  const gpsOn = !active?.pausedAt || !!active?.autoPaused;
  useEffect(() => {
    if (!activeId || !useGps || !gpsOn) {
      setGps(useGps ? 'searching' : 'off');
      return;
    }
    // Jede Aufnahme nach einer Pause bekommt einen neuen Abschnitt (keine Linie über die Pause)
    const known = [...(activeRef.current?.track ?? []), ...trackBuffer.current];
    segRef.current = known.length ? known[known.length - 1].seg + 1 : 0;
    setGps('searching');

    const onFix = (f: { lat: number; lon: number; alt?: number; acc?: number }) => {
      const w = activeRef.current;
      if (!w) return;
      setGpsAcc(f.acc ?? null);
      if (f.acc !== undefined && f.acc > 40) {
        setGps('weak'); // zu ungenau zum Aufzeichnen
        return;
      }
      lastFixAt.current = Date.now();
      setGps('ok');
      if (w.pausedAt) {
        if (w.autoPaused) checkAutoResume(f);
        return;
      }
      trackBuffer.current.push({ t: Math.round(activeSeconds(w) * 10) / 10, lat: f.lat, lon: f.lon, alt: f.alt, seg: segRef.current });
    };

    let stop = () => {};
    let cancelled = false;
    if (sensors.demo) {
      stop = watchDemoLocation(onFix, activeRef.current?.type === 'ride' ? 7.5 : 3.1);
    } else {
      watchLocation(onFix, setGps).then((s) => {
        if (cancelled) s();
        else stop = s;
      });
    }
    return () => {
      cancelled = true;
      stop();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, useGps, gpsOn, sensors.demo]);

  const start = (type: SportType, plan?: Plan, opts?: { replace?: boolean }) => {
    if (activeRef.current) {
      router.push('/record');
      return;
    }
    const w = createWorkout(data.workouts, type, plan);
    if (sensors.status === 'connected') w.hrDevice = sensors.deviceName;
    hrBuffer.current = [];
    trackBuffer.current = [];
    setElapsed(0);
    setDistance(0);
    setSpeed(0);
    lastKm.current = 0;
    lastKmAt.current = 0;
    zoneSince.current = { dir: 0, since: Date.now() };
    lastZoneAlert.current = 0;
    update((d) => ({ ...d, workouts: [...d.workouts, w] }));
    if (opts?.replace) router.replace('/record');
    else router.push('/record');
  };

  const pause = () => {
    flush();
    changeActive((w) => (w.pausedAt ? { ...w, autoPaused: undefined } : { ...w, pausedAt: new Date().toISOString() }));
  };

  const resume = () =>
    changeActive((w) =>
      w.pausedAt ? { ...w, pausedMs: w.pausedMs + Date.now() - Date.parse(w.pausedAt), pausedAt: undefined, autoPaused: undefined } : w,
    );

  const finish = () => {
    const id = activeRef.current?.id;
    flush();
    const now = Date.now();
    changeActive((w) => ({
      ...w,
      pausedMs: w.pausedAt ? w.pausedMs + now - Date.parse(w.pausedAt) : w.pausedMs,
      pausedAt: undefined,
      autoPaused: undefined,
      finishedAt: new Date(now).toISOString(),
      hrDevice: w.hrDevice ?? (w.hr.length && sensors.status === 'connected' ? sensors.deviceName : undefined),
    }));
    return id;
  };

  const discard = () => {
    const id = activeRef.current?.id;
    hrBuffer.current = [];
    trackBuffer.current = [];
    update((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
  };

  return (
    <RecorderContext.Provider value={{ active, elapsed, distance, speed, gps, gpsAcc, start, pause, resume, finish, discard }}>
      {children}
    </RecorderContext.Provider>
  );
}

export function useRecorder() {
  const r = useContext(RecorderContext);
  if (!r) throw new Error('useRecorder muss innerhalb von <RecorderProvider> verwendet werden');
  return r;
}

function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
