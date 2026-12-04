// Aufzeichnung des laufenden Trainings: Zeit, Puls (1× pro Sekunde) und GPS-Strecke.
// Die Messwerte werden gesammelt und alle 5 Sekunden im Speicher abgelegt,
// damit nichts verloren geht, wenn die App zwischendurch geschlossen wird.

import { distanceToLine, LL, toLL } from './geo';
import { router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { activeSeconds, calories, distanceOf, effectiveProfile, haversine, hrStats, recentSpeed, trackDistance, zoneIndex, zoneStarts } from './analysis';
import { watchCadence } from './cadence';
import { watchDemoLocation, watchLocation } from './location';
import { saveWorkoutToHealth } from './health';
import { endLive, showLive } from './liveActivity';
import { formatDuration, formatKm, formatPace } from './format';
import { useSensors } from './sensors';
import { announceEvery, announceSay, announceText } from './announce';
import { speak } from './speak';
import { SPORTS } from './sports';
import { announceStep, KIND_LABEL, workNumber } from './intervals';
import { HrSample, IntervalStep, Plan, SportType, TrackPoint, useStore, Workout } from './store';
import { createWorkout } from './workouts';

/** 'off' = kein GPS, 'searching' = wartet auf Signal, 'ok' = läuft, sonst Fehlermeldung */
export type GpsState = 'off' | 'searching' | 'ok' | string;

type Recorder = {
  active?: Workout;
  elapsed: number;
  distance: number;
  speed: number;
  gps: GpsState;
  /** Schrittfrequenz (Schritte pro Minute), null = keine Daten */
  cadence: number | null;
  /** Genauigkeit des letzten GPS-Punkts in Metern */
  gpsAcc: number | null;
  start: (type: SportType, plan?: Plan, opts?: StartOptions) => void;
  /** Aktueller Abschnitt des Intervall-Trainings */
  interval: IntervalLive | null;
  pause: () => void;
  resume: () => void;
  finish: () => string | undefined;
  discard: () => void;
};

export type StartOptions = { replace?: boolean; interval?: { name: string; steps: IntervalStep[] }; shoeId?: string; routeId?: string };
export type IntervalLive = {
  idx: number;
  step: IntervalStep | null;
  label: string;
  /** verbleibende Sekunden oder Meter */
  left: number;
  unit: 's' | 'm';
  next: IntervalStep | null;
  done: boolean;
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
  const lastCad = useRef({ at: 0, spm: 0 });
  const probe = useRef<{ at: number; lat: number; lon: number }[]>([]);
  const lastKm = useRef(0);
  const lastKmAt = useRef(0);
  const lastKmDist = useRef(0);
  const zoneSince = useRef<{ dir: 0 | 1 | -1; since: number }>({ dir: 0, since: 0 });
  const lastZoneAlert = useRef(0);
  const hrBuffer = useRef<HrSample[]>([]);
  const trackBuffer = useRef<TrackPoint[]>([]);
  const cadBuffer = useRef<{ t: number; spm: number }[]>([]);

  const [elapsed, setElapsed] = useState(0);
  const [distance, setDistance] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [gps, setGps] = useState<GpsState>('off');
  const [gpsAcc, setGpsAcc] = useState<number | null>(null);
  const [cadence, setCadence] = useState<number | null>(null);
  const [interval, setInterval_] = useState<IntervalLive | null>(null);
  const routeRef = useRef<LL[] | null>(null);
  const offRoute = useRef({ off: false, count: 0 });
  const ivAnnounced = useRef<{ start: number; warn: number }>({ start: -1, warn: -1 });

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
    const cad = cadBuffer.current;
    if (!hr.length && !track.length && !cad.length) return;
    hrBuffer.current = [];
    trackBuffer.current = [];
    cadBuffer.current = [];
    changeActive((w) => ({
      ...w,
      hr: [...w.hr, ...hr],
      track: [...w.track, ...track],
      ...(cad.length ? { cadence: [...(w.cadence ?? []), ...cad] } : {}),
    }));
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
      // Bildschirm aus / App im Hintergrund: Anzeige nicht neu zeichnen (Ansagen, Puls und GPS laufen weiter)
      const visible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
      if (visible) setElapsed(seconds);
      if (!w.pausedAt) {
        const last = sensors.latest.current;
        if (last && Date.now() - last.at < 5000) hrBuffer.current.push({ t: Math.round(seconds), bpm: last.bpm });
      }
      // Nur das Ende der Strecke neu verarbeiten: die gespeicherte Strecke ist schon ausgerechnet (Zwischenspeicher),
      // dazu kommen die Punkte der letzten Sekunden. Spart Rechenzeit und Akku, an der Genauigkeit ändert sich nichts.
      const buf = trackBuffer.current;
      let dist = trackDistance(w.track);
      for (let i = 0; i < buf.length; i++) {
        const prev = i ? buf[i - 1] : w.track[w.track.length - 1];
        if (prev && prev.seg === buf[i].seg) dist += haversine(prev, buf[i]);
      }
      const fullTrack = buf.length ? [...w.track.slice(-120), ...buf] : w.track.slice(-120);
      if (visible) {
        setDistance(dist);
        setSpeed(w.pausedAt ? 0 : recentSpeed(fullTrack));
      }
      if (!w.pausedAt && SPORTS[w.type].gps) coach(w, fullTrack, dist, seconds);
      if (w.interval) intervalTick(w, dist, seconds);
      if (w.routeId && !routeRef.current) {
        const r0 = dataRef.current.routes.find((r) => r.id === w.routeId);
        if (r0) routeRef.current = r0.points.map(toLL);
      }
      if (!w.pausedAt && routeRef.current && fullTrack.length) {
        const off = distanceToLine(fullTrack[fullTrack.length - 1], routeRef.current) > 50;
        const r = offRoute.current;
        if (off && !r.off && ++r.count >= 3) {
          r.off = true;
          speak('Achtung, du bist von der Route abgekommen.');
        } else if (!off) {
          if (r.off) speak('Wieder auf der Route.');
          r.off = false;
          r.count = 0;
        }
      }
      else setInterval_(null);
      if (++tick % 5 === 0) {
        flush();
        // iPhone-App: Sperrbildschirm (Live-Aktivität) alle 5 s auffrischen
        const sp = w.pausedAt ? 0 : recentSpeed(fullTrack);
        const now = sensors.latest.current;
        const bpm = now && Date.now() - now.at < 5000 ? now.bpm : 0;
        const sport = SPORTS[w.type];
        const pace = sport.gps ? (sport.pace ? `${sp > 0.3 ? formatPace(1000 / sp) : '–'} /km` : `${(sp * 3.6).toFixed(1).replace('.', ',')} km/h`) : '';
        showLive({
          title: [sport.gps ? `${formatKm(dist)} km` : '', formatDuration(seconds)].filter(Boolean).join(' · '),
          subtitle: [sport.label, pace, bpm ? `♥ ${bpm}` : ''].filter(Boolean).join(' · '),
          paused: !!w.pausedAt,
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [activeId, flush, sensors.latest]);

  /** Intervall-Training: Abschnitt prüfen, weiterschalten und ansagen. */
  const intervalTick = (w: Workout, dist: number, seconds: number) => {
    const steps = w.interval!.steps;
    const laps = w.laps ?? [];
    const idx = laps.length;
    const t0 = laps.length ? laps[laps.length - 1].t1 : 0;
    const d0 = laps.length ? laps[laps.length - 1].d1 : 0;
    const step = steps[idx] ?? null;
    if (ivAnnounced.current.start < idx && !w.pausedAt) {
      ivAnnounced.current.start = idx;
      if (idx === 0) speak(announceStep(steps, 0));
    }
    if (!step) {
      setInterval_({ idx, step: null, label: 'Geschafft', left: 0, unit: 's', next: null, done: true });
      return;
    }
    const unit = step.m ? 'm' : 's';
    const left = step.m ? step.m - (dist - d0) : (step.s ?? 0) - (seconds - t0);
    const { n, total } = workNumber(steps, idx);
    const label = step.kind === 'work' ? `${KIND_LABEL.work} ${n} von ${total}` : KIND_LABEL[step.kind];
    setInterval_({ idx, step, label, left: Math.max(0, left), unit, next: steps[idx + 1] ?? null, done: false });
    if (w.pausedAt) return;
    // Vorwarnung: 10 s bzw. 100 m vor Ende
    if (ivAnnounced.current.warn < idx && ((unit === 's' && left <= 10 && (step.s ?? 0) >= 30) || (unit === 'm' && left <= 100 && (step.m ?? 0) >= 400))) {
      ivAnnounced.current.warn = idx;
      speak(unit === 's' ? 'Noch 10 Sekunden' : 'Noch 100 Meter');
    }
    if (left <= 0) {
      const lap = { label, kind: step.kind, t0, t1: seconds, d0, d1: dist };
      changeActive((x) => ((x.laps ?? []).length === idx ? { ...x, laps: [...(x.laps ?? []), lap] } : x));
      ivAnnounced.current.start = idx + 1;
      speak(announceStep(steps, idx + 1, { seconds: seconds - t0, meters: dist - d0 }));
    }
  };

  /** Auto-Pause, Kilometer-Ansage und Pulszonen-Warnung (jede Sekunde während der Bewegung). */
  const coach = (w: Workout, track: TrackPoint[], dist: number, seconds: number) => {
    const set = dataRef.current.runSettings;
    const now = Date.now();
    // Bei Intervallen: keine Auto-Pause in Trabpausen, keine km-/Zonen-Ansagen dazwischen
    const ivStep = w.interval ? w.interval.steps[(w.laps ?? []).length] : undefined;
    const inInterval = !!w.interval && !!ivStep;

    // nur die letzten 30 s des aktuellen Abschnitts ansehen
    const segPts: TrackPoint[] = [];
    for (let i = track.length - 1; i >= 0; i--) {
      const p = track[i];
      if (p.seg !== segRef.current) break;
      if (segPts.length && segPts[0].t - p.t > 0 && track[track.length - 1].t - p.t > 30) break;
      segPts.unshift(p);
    }
    // Stillstand erkennen (z. B. an der Ampel), nach etwa 5 Sekunden:
    // a) GPS meldet weiter Punkte, aber du kommst kaum noch vom Fleck
    // b) das iPhone meldet im Stand keine neuen Punkte mehr, vorher warst du schon langsam,
    //    und der Bewegungssensor zählt keine Schritte (sonst wäre es nur ein GPS-Loch, z. B. im Wald)
    const span = segPts.length > 1 ? segPts[segPts.length - 1].t - segPts[0].t : 0;
    const fresh = now - lastFixAt.current < 4000;
    const stepping = now - lastCad.current.at < 6000 && lastCad.current.spm > 60;
    const v6 = speedOver(segPts, 6);
    const stoodStill = fresh && span >= 8 && v6 !== null && v6 < 0.6;
    const noFixes =
      lastFixAt.current > 0 && now - lastFixAt.current > 7000 && now - lastFixAt.current < 120000 &&
      v6 !== null && v6 < 2.2;
    if (set.autoPause && ivStep?.kind !== 'rest' && !stepping && (stoodStill || noFixes)) {
      flush();
      probe.current = [];
      changeActive((x) => (x.pausedAt ? x : { ...x, pausedAt: new Date().toISOString(), autoPaused: true }));
      speak('Automatische Pause');
      return;
    }

    // Zwischen-Ansage: alle x km oder alle x Minuten (einstellbar)
    const ev = announceEvery(set);
    const mark = ev.unit === 'km' ? Math.floor(dist / (ev.step * 1000)) : Math.floor(seconds / (ev.step * 60));
    if (mark > lastKm.current) {
      const segSec = seconds - lastKmAt.current;
      const segDist = dist - lastKmDist.current;
      lastKm.current = mark;
      lastKmAt.current = seconds;
      lastKmDist.current = dist;
      if (set.kmAnnounce && !inInterval) {
        const bpm = sensors.latest.current && now - sensors.latest.current.at < 5000 ? sensors.latest.current.bpm : 0;
        const route = routeRef.current;
        let routeLeft: number | undefined;
        if (route && route.length > 1) {
          let len = 0;
          for (let i = 1; i < route.length; i++) len += haversineM(route[i - 1], route[i]);
          routeLeft = Math.max(0, len - dist);
        }
        speak(announceText({ say: announceSay(set), pace: SPORTS[w.type].pace, dist, seconds, segDist, segSec, bpm, routeLeft }));
      }
    }

    // Pulszone: 30 s darüber oder 60 s darunter → Hinweis (höchstens alle 90 s)
    const last = sensors.latest.current;
    if (set.zoneAlert && !inInterval && last && now - last.at < 5000) {
      const zone = zoneIndex(last.bpm, zoneStarts(effectiveProfile(dataRef.current)));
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
      watchLocation(onFix, setGps, true).then((s) => {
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

  // Schrittfrequenz bei Laufsportarten (nicht während Pausen)
  const useCad = active ? !!SPORTS[active.type].pace : false;
  const moving = !!active && !active.pausedAt;
  useEffect(() => {
    if (!activeId || !useCad || !moving) {
      setCadence(null);
      return;
    }
    return watchCadence((spm) => {
      const w = activeRef.current;
      if (!w || w.pausedAt) return;
      setCadence(spm);
      lastCad.current = { at: Date.now(), spm };
      cadBuffer.current.push({ t: Math.round(activeSeconds(w)), spm });
    }, sensors.demo);
  }, [activeId, useCad, moving, sensors.demo]);

  const start = (type: SportType, plan?: Plan, opts?: StartOptions) => {
    if (activeRef.current) {
      router.push('/record');
      return;
    }
    const w = createWorkout(data.workouts, type, plan);
    if (sensors.status === 'connected') w.hrDevice = sensors.deviceName;
    if (opts?.interval) w.interval = opts.interval;
    const route = opts?.routeId ? data.routes.find((r) => r.id === opts.routeId) : undefined;
    routeRef.current = route ? route.points.map(toLL) : null;
    offRoute.current = { off: false, count: 0 };
    if (route) w.routeId = route.id;
    if (SPORTS[type].pace && SPORTS[type].gps) w.shoeId = opts?.shoeId ?? data.defaultShoe;
    ivAnnounced.current = { start: -1, warn: -1 };
    setInterval_(null);
    hrBuffer.current = [];
    trackBuffer.current = [];
    cadBuffer.current = [];
    setElapsed(0);
    setDistance(0);
    setSpeed(0);
    lastKm.current = 0;
    lastKmAt.current = 0;
    lastKmDist.current = 0;
    zoneSince.current = { dir: 0, since: Date.now() };
    lastZoneAlert.current = 0;
    update((d) => ({ ...d, workouts: [...d.workouts, w] }));
    if (opts?.replace) router.replace('/record');
    else router.push('/record');
  };

  const sayPause = (text: string) => {
    const w = activeRef.current;
    const set = dataRef.current.runSettings;
    if (w && SPORTS[w.type].gps && set.kmAnnounce && announceSay(set).pause) speak(text);
  };

  const pause = () => {
    flush();
    if (!activeRef.current?.pausedAt) sayPause('Aufnahme pausiert');
    changeActive((w) => (w.pausedAt ? { ...w, autoPaused: undefined } : { ...w, pausedAt: new Date().toISOString() }));
  };

  const resume = () => {
    if (activeRef.current?.pausedAt) sayPause('Aufnahme läuft weiter');
    changeActive((w) =>
      w.pausedAt ? { ...w, pausedMs: w.pausedMs + Date.now() - Date.parse(w.pausedAt), pausedAt: undefined, autoPaused: undefined } : w,
    );
  };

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
    endLive();
    // iPhone-App: fertiges Training auch in Apple Health eintragen (wenn verbunden)
    setTimeout(() => {
      const w = dataRef.current.workouts.find((x) => x.id === id);
      if (w?.finishedAt) saveWorkoutToHealth(w, calories(w, effectiveProfile(dataRef.current), hrStats(w.hr)?.avg), distanceOf(w));
    }, 3000);
    return id;
  };

  const discard = () => {
    const id = activeRef.current?.id;
    endLive();
    hrBuffer.current = [];
    trackBuffer.current = [];
    update((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
  };

  return (
    <RecorderContext.Provider value={{ active, elapsed, distance, speed, gps, gpsAcc, start, pause, resume, finish, discard, interval, cadence }}>
      {children}
    </RecorderContext.Provider>
  );
}

export function useRecorder() {
  const r = useContext(RecorderContext);
  if (!r) throw new Error('useRecorder muss innerhalb von <RecorderProvider> verwendet werden');
  return r;
}

/** Tempo (m/s) über die letzten `sec` Sekunden, null wenn dafür zu wenige Punkte da sind */
function speedOver(pts: TrackPoint[], sec: number): number | null {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  let i = pts.length - 1;
  while (i > 0 && last.t - pts[i - 1].t <= sec + 2) i--;
  const dt = last.t - pts[i].t;
  if (dt < sec - 1) return null;
  let d = 0;
  for (let k = i + 1; k < pts.length; k++) d += haversineM(pts[k - 1], pts[k]);
  return d / dt;
}

function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
