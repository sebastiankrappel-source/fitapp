import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { bestEfforts, cumulativeDistance, downsample, elevation, gradeAdjusted, Point, speedSeries, ZONES } from '@/lib/analysis';
import { routeHistory } from '@/lib/fitness';
import { shoeKm } from '@/lib/shoes';
import { dateKey, fmt, formatDuration, formatKm, formatPace, formatShort } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { useSensors } from '@/lib/sensors';
import { Profile, useStore, Workout } from '@/lib/store';
import { fetchDem, fetchWeather, weatherLabel } from '@/lib/weather';
import { MapTrack } from './MapTrack';
import { LineChart } from './charts';
import { Button, Card, colors, SectionTitle, styles } from './ui';

/** Schnellste Zeiten über 400 m bis Marathon – mit Pokal, wenn es eine neue Bestzeit ist. */
export function BestEffortsCard({ w, all }: { w: Workout; all: Workout[] }) {
  const efforts = useMemo(() => bestEfforts(w.track), [w.track]);
  const before = useMemo(() => {
    const prev: Record<number, number> = {};
    all
      .filter((x) => x.finishedAt && x.type === w.type && x.id !== w.id && x.startedAt < w.startedAt && x.track.length > 1)
      .forEach((x) => bestEfforts(x.track).forEach((e) => (prev[e.m] = Math.min(prev[e.m] ?? Infinity, e.seconds))));
    return prev;
  }, [all, w.id, w.type, w.startedAt]);
  if (!efforts.length) return null;

  return (
    <>
      <SectionTitle>Bestzeiten in diesem Training</SectionTitle>
      <Card style={{ gap: 8 }}>
        {efforts.map((e) => {
          const old = before[e.m];
          const pr = old === undefined || e.seconds < old;
          return (
            <View key={e.m} style={styles.row}>
              <Text style={[styles.text, { width: 110, fontWeight: '600' }]}>{e.label}</Text>
              <Text style={[styles.text, { flex: 1, fontVariant: ['tabular-nums'] }]}>
                {formatDuration(Math.round(e.seconds))}
                <Text style={styles.muted}>  {formatPace((e.seconds / e.m) * 1000)} /km</Text>
              </Text>
              {pr ? (
                <Text style={{ fontWeight: '700', color: colors.warn }}>🏆 {old === undefined ? 'Erste' : 'Bestzeit'}</Text>
              ) : (
                <Text style={[styles.muted, { fontSize: 12 }]}>Best: {formatDuration(Math.round(old))}</Text>
              )}
            </View>
          );
        })}
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Schnellster Abschnitt der jeweiligen Länge innerhalb dieses Trainings, verglichen mit allen früheren.
        </Text>
      </Card>
    </>
  );
}

/** Höhe: Anstieg, Abstieg und steigungsbereinigtes Tempo. */
export function ElevationCard({ w }: { w: Workout }) {
  const el = useMemo(() => elevation(w.track, w.dem), [w.track, w.dem]);
  const gap = useMemo(() => (el && SPORTS[w.type].pace ? gradeAdjusted(w.track, el.series) : null), [el, w.track, w.type]);
  if (!el) return null;
  const secs = w.track.length ? w.track[w.track.length - 1].t - w.track[0].t : 0;
  const dist = cumulativeDistance(w.track).slice(-1)[0] ?? 0;
  const gapPace = gap && dist > 0 ? (secs / (dist * gap.ratio)) * 1000 : null;
  return (
    <>
      <SectionTitle>Höhe</SectionTitle>
      <Card>
        <View style={[styles.row, { justifyContent: 'space-around' }]}>
          <Mini icon="trending-up" value={`${el.up} m`} label="Anstieg" />
          <Mini icon="trending-down" value={`${el.down} m`} label="Abstieg" />
          <Mini icon="analytics-outline" value={`${el.min}–${el.max} m`} label="Höhe" />
        </View>
        {gapPace !== null && (
          <View style={{ gap: 2 }}>
            <Text style={styles.text}>
              Steigungsbereinigtes Tempo: <Text style={{ fontWeight: '700' }}>{formatPace(gapPace)} /km</Text>
            </Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>
              So schnell wärst du bei gleicher Anstrengung auf flacher Strecke gelaufen. Damit lassen sich Hügelläufe mit flachen vergleichen.
            </Text>
          </View>
        )}
        {gap && (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden' }}>
              <View style={{ flex: gap.share.up, backgroundColor: colors.danger }} />
              <View style={{ flex: gap.share.flat, backgroundColor: colors.border }} />
              <View style={{ flex: gap.share.down, backgroundColor: colors.success }} />
            </View>
            <Text style={[styles.muted, { fontSize: 12 }]}>
              {Math.round(gap.share.up * 100)} % bergauf · {Math.round(gap.share.flat * 100)} % flach · {Math.round(gap.share.down * 100)} % bergab (ab 3 % Steigung)
            </Text>
            {gap.steepest && (
              <Text style={styles.text}>
                Steilstes Stück: <Text style={{ fontWeight: '700' }}>{fmt(Math.round(gap.steepest.grade * 1000) / 10)} %</Text> über 200 m bei km {fmt(Math.round(gap.steepest.km * 10) / 10)}
              </Text>
            )}
          </View>
        )}
        <Text style={[styles.muted, { fontSize: 12 }]}>
          {el.fromDem ? 'Höhe aus einem Geländemodell (Open-Meteo).' : 'Höhe aus dem GPS des Handys, geglättet. Kann um einige Meter abweichen.'}
        </Text>
      </Card>
    </>
  );
}

/** Tempo, Puls und Höhe übereinander. Antippen oder Ziehen zeigt die Stelle auf der Karte. */
export function RunTimeline({ w, color, maxHr }: { w: Workout; color: string; maxHr: number }) {
  const pace = SPORTS[w.type].pace;
  const [cursor, setCursor] = useState<number | null>(null);
  const cum = useMemo(() => cumulativeDistance(w.track), [w.track]);
  const speed = useMemo(() => downsample(speedSeries(w.track)), [w.track]);
  const el = useMemo(() => elevation(w.track, w.dem), [w.track, w.dem]);
  const hrPts = useMemo(() => downsample(w.hr.map((s) => ({ x: s.t, y: s.bpm }))), [w.hr]);
  const cadPts = useMemo(() => downsample((w.cadence ?? []).map((c) => ({ x: c.t, y: c.spm }))), [w.cadence]);
  // Höhe über die Zeit statt über km, damit alle Diagramme dieselbe x-Achse haben
  const elPts = useMemo<Point[]>(() => {
    if (!el) return [];
    const out: Point[] = [];
    let j = 0;
    for (const p of el.series) {
      while (j < cum.length - 1 && cum[j] / 1000 < p.x) j++;
      out.push({ x: w.track[j].t, y: p.y });
    }
    return downsample(out);
  }, [el, cum, w.track]);

  if (w.track.length < 2) return null;
  const idxAt = (t: number) => {
    let lo = 0, hi = w.track.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (w.track[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const i = cursor === null ? null : idxAt(cursor);
  const p = i === null ? null : w.track[i];
  const near = (pts: Point[]) =>
    cursor === null || !pts.length ? null : pts.reduce((b, q) => (Math.abs(q.x - cursor) < Math.abs(b.x - cursor) ? q : b), pts[0]).y;
  const sp = near(speed);
  const bpm = near(hrPts);
  const alt = near(elPts);
  const cad = near(cadPts);
  const fmtT = (t: number) => formatDuration(Math.round(t));
  const xr: [number, number] = [w.track[0].t, w.track[w.track.length - 1].t];
  const paceOk = speed.filter((q) => q.y > 0.5);

  return (
    <>
      <SectionTitle>Verlauf</SectionTitle>
      <Card>
        <MapTrack track={w.track} color={color} height={230} marker={p} />
        <Text style={[styles.text, { fontWeight: '600', fontVariant: ['tabular-nums'] }]}>
          {p
            ? [
                `${formatKm(cum[i as number])} km`,
                fmtT(p.t),
                sp ? (pace ? `${formatPace(1000 / sp)} /km` : `${fmt(sp * 3.6)} km/h`) : null,
                bpm ? `${Math.round(bpm)} bpm` : null,
                alt !== null ? `${Math.round(alt)} m` : null,
                cad ? `${Math.round(cad)} Schritte/min` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Tippe oder ziehe in einem Diagramm, um die Stelle auf der Karte zu sehen.'}
        </Text>
        {(pace ? paceOk : speed).length > 1 && (
          <>
            <Text style={styles.tileLabel}>{pace ? 'Tempo (min/km, oben = schneller)' : 'Geschwindigkeit (km/h)'}</Text>
            <LineChart
              points={pace ? paceOk.map((q) => ({ x: q.x, y: 1000 / q.y })) : speed.map((q) => ({ x: q.x, y: q.y * 3.6 }))}
              invert={pace}
              color={color}
              height={120}
              formatX={fmtT}
              formatY={(v) => (pace ? formatPace(v) : fmt(v))}
              cursorX={cursor} xRange={xr}
              onScrub={setCursor}
            />
          </>
        )}
        {hrPts.length > 1 && (
          <>
            <Text style={styles.tileLabel}>Puls (bpm)</Text>
            <LineChart
              points={hrPts}
              color={colors.danger}
              height={120}
              formatX={fmtT}
              cursorX={cursor} xRange={xr}
              onScrub={setCursor}
              bands={ZONES.map((z, k) => ({ from: z.from * maxHr, to: (ZONES[k + 1]?.from ?? 1.1) * maxHr, color: z.color }))}
            />
          </>
        )}
        {elPts.length > 1 && el && el.max - el.min >= 2 && (
          <>
            <Text style={styles.tileLabel}>Höhe (m)</Text>
            <LineChart points={elPts} color="#6B7280" height={100} formatX={fmtT} cursorX={cursor} xRange={xr} onScrub={setCursor} />
          </>
        )}
        {cadPts.length > 1 && (
          <>
            <Text style={styles.tileLabel}>Schrittfrequenz (Schritte/min)</Text>
            <LineChart points={cadPts} color="#7C3AED" height={100} formatX={fmtT} cursorX={cursor} xRange={xr} onScrub={setCursor} />
          </>
        )}
      </Card>
    </>
  );
}

function Mini({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <Ionicons name={icon} size={18} color={colors.muted} />
      <Text style={[styles.text, { fontWeight: '700', fontSize: 17 }]}>{value}</Text>
      <Text style={[styles.muted, { fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

/** Holt einmalig das Wetter zur Startzeit und speichert es beim Training. */
export function WeatherRow({ w }: { w: Workout }) {
  const { update } = useStore();
  const tried = useRef(false);
  useEffect(() => {
    if ((w.weather && w.dem) || tried.current || !w.track.length) return;
    tried.current = true;
    const save = (patch: Partial<Workout>) =>
      update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) }));
    if (!w.weather) fetchWeather(w).then((weather) => weather && save({ weather })).catch(() => {});
    if (!w.dem) fetchDem(w).then((dem) => dem && save({ dem })).catch(() => {});
  }, [w, update]);
  if (!w.weather) return null;
  const { temp, hum, wind, code } = w.weather;
  const l = weatherLabel(code);
  return (
    <View style={[styles.row, { gap: 8 }]}>
      <Ionicons name={l.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.muted} />
      <Text style={styles.muted}>
        {l.text} · {temp} °C · {hum} % Luftfeuchte · Wind {wind} km/h
        <Text style={{ fontSize: 11 }}> (Wetterdaten: Open-Meteo.com)</Text>
      </Text>
    </View>
  );
}

function recoveryLabel(drop: number) {
  if (drop >= 30) return 'sehr gut';
  if (drop >= 20) return 'gut';
  if (drop >= 12) return 'normal';
  return 'eher langsam – oft bei Müdigkeit, Hitze oder Krankheit';
}

/** Pulserholung: Wie stark fällt der Puls in der ersten Minute nach dem Training? */
export function HrRecoveryCard({ w }: { w: Workout }) {
  const sensors = useSensors();
  const { update } = useStore();
  const [endAt, setEndAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const startBpm = useRef(0);
  const left = endAt === null ? null : Math.max(0, Math.ceil((endAt - Date.now()) / 1000));

  useEffect(() => {
    if (endAt === null) return;
    const id = setInterval(() => {
      if (Date.now() < endAt) return tick((n) => n + 1);
      clearInterval(id);
      const now = sensors.latest.current;
      if (now && Date.now() - now.at < 5000) {
        const drop = Math.max(0, startBpm.current - now.bpm);
        update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, hrRecovery: drop } : x)) }));
      }
      setEndAt(null);
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endAt]);

  if (w.hrRecovery !== undefined) {
    return (
      <Card>
        <Text style={styles.h2}>Pulserholung</Text>
        <Text style={styles.text}>
          Dein Puls ist in der ersten Minute um <Text style={{ fontWeight: '700' }}>{w.hrRecovery} Schläge</Text> gefallen – {recoveryLabel(w.hrRecovery)}.
        </Text>
        <Text style={[styles.muted, { fontSize: 12 }]}>Je schneller der Puls nach der Belastung sinkt, desto besser ist meist die Fitness.</Text>
      </Card>
    );
  }

  const recent = w.finishedAt && Date.now() - Date.parse(w.finishedAt) < 3 * 60000;
  if (!recent || sensors.status !== 'connected' || !w.hr.length) return null;

  const begin = () => {
    // Ausgangswert: Puls am Ende des Trainings (oder jetzt, falls höher)
    const end = w.hr[w.hr.length - 1].bpm;
    startBpm.current = Math.max(end, sensors.bpm ?? 0);
    setEndAt(Date.now() + 60000);
  };

  return (
    <Card>
      <Text style={styles.h2}>Pulserholung messen</Text>
      {left === null ? (
        <>
          <Text style={styles.muted}>Bleib eine Minute ruhig stehen. Gemessen wird, wie stark dein Puls fällt.</Text>
          <Button title="1 Minute messen" icon="heart-outline" onPress={begin} />
        </>
      ) : (
        <Text style={[styles.text, { fontSize: 20, fontWeight: '700', textAlign: 'center' }]}>
          Noch {left} s · {sensors.bpm ?? '–'} bpm
        </Text>
      )}
    </Card>
  );
}

/** Vergleich mit früheren Läufen auf derselben Strecke */
export function RouteCompareCard({ w, all, profile }: { w: Workout; all: Workout[]; profile: Profile }) {
  const hist = useMemo(() => routeHistory(w, all, profile), [w, all, profile]);
  if (hist.length < 2) return null;
  const fastest = Math.min(...hist.map((h) => h.secs / h.dist));
  const pace = SPORTS[w.type].pace;
  return (
    <>
      <SectionTitle>Gleiche Strecke ({hist.length}×)</SectionTitle>
      <Card style={{ gap: 8 }}>
        <View style={styles.row}>
          <Text style={[styles.muted, { flex: 1 }]}>Datum</Text>
          <Text style={[styles.muted, { width: 64, textAlign: 'right' }]}>Zeit</Text>
          <Text style={[styles.muted, { width: 64, textAlign: 'right' }]}>{pace ? '/km' : 'km/h'}</Text>
          <Text style={[styles.muted, { width: 44, textAlign: 'right' }]}>Puls</Text>
        </View>
        {hist.slice(0, 8).map((h) => {
          const me = h.id === w.id;
          const best = h.secs / h.dist === fastest;
          return (
            <Pressable key={h.id} onPress={() => !me && router.push(`/workout/${h.id}`)} style={styles.row}>
              <Text style={[styles.text, { flex: 1, fontWeight: me ? '700' : '400' }]}>
                {me ? 'Heute' : formatShort(dateKey(new Date(h.date)))}
                {best ? ' 🏆' : ''}
              </Text>
              <Text style={[styles.text, { width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{formatDuration(Math.round(h.secs))}</Text>
              <Text style={[styles.text, { width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>
                {pace ? formatPace((h.secs / h.dist) * 1000) : fmt((h.dist / h.secs) * 3.6)}
              </Text>
              <Text style={[styles.text, { width: 44, textAlign: 'right', color: colors.danger }]}>{h.hr ?? '–'}</Text>
            </Pressable>
          );
        })}
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Läufe mit gleichem Start, Ziel und Verlauf. Schneller bei gleichem oder niedrigerem Puls heißt: Du bist fitter geworden.
        </Text>
      </Card>
    </>
  );
}

/** Welcher Schuh? Auswahl in der Auswertung */
export function ShoePicker({ w }: { w: Workout }) {
  const { data, update } = useStore();
  const shoes = data.shoes.filter((s) => !s.retired || s.id === w.shoeId);
  if (!shoes.length) return null;
  const set = (shoeId?: string) => update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, shoeId } : x)) }));
  return (
    <View style={[styles.row, { flexWrap: 'wrap', gap: 6 }]}>
      <Ionicons name="footsteps-outline" size={18} color={colors.muted} />
      {shoes.map((s) => {
        const on = w.shoeId === s.id;
        return (
          <Pressable
            key={s.id}
            onPress={() => set(on ? undefined : s.id)}
            style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent' }}
          >
            <Text style={{ fontSize: 13, color: on ? '#fff' : colors.text }}>
              {s.name} · {fmt(shoeKm(s, data.workouts))} km
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
