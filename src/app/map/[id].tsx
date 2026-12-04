import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Scrubber } from '@/components/Daily';
import { MapTrack } from '@/components/MapTrack';
import { Button, Chip, colors, EmptyState, Input, Screen, styles } from '@/components/ui';
import { cumulativeDistance, haversine } from '@/lib/analysis';
import { leaderboard, thin, toPair } from '@/lib/geo';
import { fmt, formatDuration, formatKm, formatPace } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { newId, useStore, Workout } from '@/lib/store';

type Mode = 'ansehen' | 'zuschneiden' | 'segment';

/** Große Karte: Wiedergabe mit Live-Werten, eigene Heatmap, Zuschneiden, Segment anlegen */
export default function MapScreen() {
  const { id, mode: m0 } = useLocalSearchParams<{ id: string; mode?: Mode }>();
  const { data, update } = useStore();
  const { height } = useWindowDimensions();
  const w = data.workouts.find((x) => x.id === id);
  const [mode, setMode] = useState<Mode>(m0 ?? 'ansehen');
  const [pos, setPos] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [heat, setHeat] = useState(false);
  const [range, setRange] = useState<[number, number]>([0, 1]);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string>();
  const cum = useMemo(() => (w ? cumulativeDistance(w.track) : []), [w]);
  const others = useMemo(() => {
    if (!heat || !w?.track.length) return [];
    return data.workouts
      .filter((x) => x.id !== w.id && x.finishedAt && SPORTS[x.type].gps && x.track.length > 5 && haversine(x.track[0], w.track[0]) < 30000)
      .slice(-150)
      .map((x) => x.track);
  }, [heat, data.workouts, w]);

  useEffect(() => {
    if (!playing) return;
    const n = w?.track.length ?? 1;
    const id2 = setInterval(() => {
      setPos((p) => {
        const nx = p + (speed * 2) / Math.max(200, n);
        if (nx >= 1) {
          setPlaying(false);
          return 1;
        }
        return nx;
      });
    }, 50);
    return () => clearInterval(id2);
  }, [playing, speed, w?.track.length]);

  if (!w || w.track.length < 2)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Karte' }} />
        <EmptyState icon="map-outline" text={w ? 'Dieses Training hat keine GPS-Strecke.' : 'Dieses Training gibt es nicht mehr.'} />
      </Screen>
    );
  const sport = SPORTS[w.type];
  const n = w.track.length;
  const idx = Math.min(n - 1, Math.round(pos * (n - 1)));
  const p = w.track[idx];
  const hrAt = w.hr.length ? w.hr.reduce((b, s) => (Math.abs(s.t - p.t) < Math.abs(b.t - p.t) ? s : b), w.hr[0]).bpm : null;
  const back = Math.max(0, idx - 10);
  const sp = idx > back ? (cum[idx] - cum[back]) / Math.max(1, p.t - w.track[back].t) : 0;
  const i0 = Math.round(range[0] * (n - 1));
  const i1 = Math.round(range[1] * (n - 1));
  const cut = w.track.slice(i0, i1 + 1);
  const cutDist = (cum[i1] ?? 0) - (cum[i0] ?? 0);

  const crop = () => {
    const t0 = w.track[i0].t, t1 = w.track[i1].t, tEnd = w.track[n - 1].t;
    const fix = (x: Workout): Workout => ({
      ...x,
      startedAt: new Date(Date.parse(x.startedAt) + t0 * 1000).toISOString(),
      finishedAt: x.finishedAt ? new Date(Date.parse(x.finishedAt) - (tEnd - t1) * 1000).toISOString() : x.finishedAt,
      track: x.track.slice(i0, i1 + 1).map((q) => ({ ...q, t: q.t - t0 })),
      hr: x.hr.filter((s) => s.t >= t0 && s.t <= t1).map((s) => ({ ...s, t: s.t - t0 })),
      cadence: x.cadence?.filter((s) => s.t >= t0 && s.t <= t1).map((s) => ({ ...s, t: s.t - t0 })),
      laps: undefined,
      dem: undefined,
    });
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? fix(x) : x)) }));
    setRange([0, 1]);
    setMode('ansehen');
    setMsg('Training zugeschnitten.');
  };

  const saveSegment = () => {
    if (cutDist < 100) return setMsg('Ein Segment sollte mindestens 100 m lang sein.');
    const seg = { id: newId(), name: name.trim() || `Segment ${data.segments.length + 1}`, points: thin(cut, 150).map(toPair), dist: Math.round(cutDist), type: (sport.pace ? 'run' : 'ride') as 'run' | 'ride', created: new Date().toISOString() };
    update((d) => ({ ...d, segments: [...d.segments, seg] }));
    const lb = leaderboard({ ...data, segments: [...data.segments, seg] }, seg);
    setMsg(`Segment „${seg.name}“ gespeichert. Du bist es schon ${lb.length}× gelaufen.`);
    setMode('ansehen');
    setName('');
  };

  const mapH = Math.max(320, height - (mode === 'ansehen' ? 250 : 300));
  return (
    <>
      <Stack.Screen options={{ title: w.name }} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 10, gap: 10 }} contentInsetAdjustmentBehavior="automatic">
        <MapTrack
          track={w.track}
          height={mapH}
          color={sport.color}
          interactive
          progress={mode === 'ansehen' && pos < 1 ? pos : undefined}
          others={others}
          extra={mode !== 'ansehen' ? cut : undefined}
          heatColor={colors.muted}
        />
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          <Chip label="Ansehen" active={mode === 'ansehen'} onPress={() => setMode('ansehen')} />
          <Chip label="Zuschneiden" active={mode === 'zuschneiden'} onPress={() => setMode('zuschneiden')} />
          <Chip label="Segment anlegen" active={mode === 'segment'} onPress={() => setMode('segment')} />
          <Chip label={heat ? 'Meine Wege ✓' : 'Meine Wege'} active={heat} onPress={() => setHeat(!heat)} />
        </View>

        {mode === 'ansehen' && (
          <>
            <View style={[styles.row, { justifyContent: 'space-around' }]}>
              <Live v={`${formatKm(cum[idx])} km`} l="Distanz" />
              <Live v={formatDuration(Math.round(p.t))} l="Zeit" />
              <Live v={sp > 0.3 ? (sport.pace ? formatPace(1000 / sp) : fmt(sp * 3.6)) : '–'} l={sport.pace ? '/km' : 'km/h'} />
              {hrAt !== null && <Live v={String(hrAt)} l="bpm" color={colors.danger} />}
              {p.alt !== undefined && <Live v={`${Math.round(p.alt)}`} l="m Höhe" />}
            </View>
            <View style={[styles.row, { gap: 12 }]}>
              <Pressable
                onPress={() => { if (pos >= 1) setPos(0); setPlaying(!playing); }}
                accessibilityLabel={playing ? 'Pause' : 'Abspielen'}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: sport.color, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name={playing ? 'pause' : 'play'} size={22} color="#fff" />
              </Pressable>
              <View style={{ flex: 1 }}><Scrubber value={pos} onChange={(v) => { setPlaying(false); setPos(v); }} color={sport.color} /></View>
              <Pressable onPress={() => setSpeed(speed === 1 ? 3 : speed === 3 ? 10 : 1)} hitSlop={8}>
                <Text style={{ fontWeight: '800', color: colors.primary }}>{speed}×</Text>
              </Pressable>
            </View>
          </>
        )}

        {mode !== 'ansehen' && (
          <View style={{ gap: 6, backgroundColor: colors.card, borderRadius: 14, padding: 12 }}>
            <Text style={styles.muted}>Start</Text>
            <Scrubber value={range[0]} onChange={(v) => setRange([Math.min(v, range[1] - 0.02), range[1]])} color="#F59E0B" />
            <Text style={styles.muted}>Ende</Text>
            <Scrubber value={range[1]} from={range[0]} onChange={(v) => setRange([range[0], Math.max(v, range[0] + 0.02)])} color="#F59E0B" />
            <Text style={styles.text}>
              Ausgewählt: {formatKm(cutDist)} km · {formatDuration(Math.round(w.track[i1].t - w.track[i0].t))}
            </Text>
            {mode === 'zuschneiden' ? (
              <>
                <Text style={[styles.muted, { fontSize: 12 }]}>Z. B. wenn du vergessen hast, am Ende auf Stopp zu drücken. Alles außerhalb der gelben Strecke wird gelöscht.</Text>
                <Button title="Zuschneiden" icon="cut-outline" onPress={crop} disabled={range[0] === 0 && range[1] === 1} />
              </>
            ) : (
              <>
                <Input value={name} onChangeText={setName} placeholder="Name, z. B. „Anstieg am Waldweg“" />
                <Text style={[styles.muted, { fontSize: 12 }]}>Die App erkennt das Stück künftig in jedem Lauf und führt deine eigene Bestenliste.</Text>
                <Button title="Segment speichern" icon="flag-outline" onPress={saveSegment} />
              </>
            )}
          </View>
        )}
        {msg && <Text style={[styles.text, { color: colors.success, fontWeight: '600' }]}>{msg}</Text>}
        {mode === 'ansehen' && <Button title="Fertig" variant="ghost" small onPress={() => router.back()} />}
      </ScrollView>
    </>
  );
}

function Live({ v, l, color = colors.text }: { v: string; l: string; color?: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color, fontVariant: ['tabular-nums'] }}>{v}</Text>
      <Text style={[styles.muted, { fontSize: 11 }]}>{l}</Text>
    </View>
  );
}
