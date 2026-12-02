import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { bestEfforts, elevation } from '@/lib/analysis';
import { fmt, formatDuration, formatPace } from '@/lib/format';
import { useSensors } from '@/lib/sensors';
import { useStore, Workout } from '@/lib/store';
import { fetchWeather, weatherLabel } from '@/lib/weather';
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
                <Text style={{ fontWeight: '700', color: '#B7791F' }}>🏆 {old === undefined ? 'Erste' : 'Bestzeit'}</Text>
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

/** Höhenprofil mit Anstieg und Abstieg. */
export function ElevationCard({ w, color }: { w: Workout; color: string }) {
  const el = useMemo(() => elevation(w.track), [w.track]);
  if (!el) return null;
  const step = Math.max(1, Math.floor(el.series.length / 200));
  const pts = el.series.filter((_, i) => i % step === 0);
  return (
    <>
      <SectionTitle>Höhenprofil</SectionTitle>
      <Card>
        <View style={[styles.row, { justifyContent: 'space-around' }]}>
          <Mini icon="trending-up" value={`${el.up} m`} label="Anstieg" />
          <Mini icon="trending-down" value={`${el.down} m`} label="Abstieg" />
          <Mini icon="analytics-outline" value={`${el.min}–${el.max} m`} label="Höhe" />
        </View>
        {el.max - el.min >= 2 && (
          <LineChart points={pts} color={color} height={130} formatX={(v) => `${fmt(v)} km`} formatY={(v) => `${Math.round(v)}`} />
        )}
        <Text style={[styles.muted, { fontSize: 12 }]}>Aus dem GPS des Handys, geglättet. Kann um einige Meter abweichen.</Text>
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
    if (w.weather || tried.current || !w.track.length) return;
    tried.current = true;
    fetchWeather(w)
      .then((weather) => {
        if (weather) update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, weather } : x)) }));
      })
      .catch(() => {});
  }, [w, update]);
  if (!w.weather) return null;
  const { temp, hum, wind, code } = w.weather;
  const l = weatherLabel(code);
  return (
    <View style={[styles.row, { gap: 8 }]}>
      <Ionicons name={l.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.muted} />
      <Text style={styles.muted}>
        {l.text} · {temp} °C · {hum} % Luftfeuchte · Wind {wind} km/h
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
