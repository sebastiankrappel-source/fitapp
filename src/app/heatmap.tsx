import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { MapTrack } from '@/components/MapTrack';
import { Card, Chip, colors, EmptyState, Screen, styles } from '@/components/ui';
import { haversine, trackDistance } from '@/lib/analysis';
import { fmt } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { useStore } from '@/lib/store';

type Filter = 'lauf' | 'rad' | 'alle';
type Period = 30 | 365 | 0;

/** Karte mit allen Strecken übereinander (Heatmap) */
export default function HeatmapScreen() {
  const { data } = useStore();
  const [filter, setFilter] = useState<Filter>('lauf');
  const [period, setPeriod] = useState<Period>(0);

  const list = useMemo(() => {
    const now = Date.now();
    const all = data.workouts
      .filter((w) => w.finishedAt && SPORTS[w.type].gps && w.track.length > 5)
      .filter((w) => (filter === 'alle' ? true : filter === 'lauf' ? SPORTS[w.type].pace : !SPORTS[w.type].pace))
      .filter((w) => !period || now - Date.parse(w.startedAt) < period * 86400000)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    // Nur die Gegend des letzten Trainings (bis 40 km), sonst wird die Karte bei Urlauben zu klein
    const home = all[0]?.track[0];
    return home ? all.filter((w) => haversine(w.track[0], home) < 40000) : [];
  }, [data.workouts, filter, period]);

  // Entdecker: Karte in Felder von ca. 150 × 150 m teilen und zählen, welche du schon kennst
  const explore = useMemo(() => {
    const cell = (p: { lat: number; lon: number }) => `${Math.floor(p.lat / 0.00135)}:${Math.floor(p.lon / 0.0022)}`;
    const seen = new Set<string>();
    const perRun: { w: (typeof list)[number]; fresh: number; share: number }[] = [];
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    let newThisMonth = 0;
    for (const w of [...list].reverse()) {
      const cells = new Set(w.track.map(cell));
      let fresh = 0;
      cells.forEach((c) => {
        if (!seen.has(c)) {
          fresh++;
          seen.add(c);
        }
      });
      if (Date.parse(w.startedAt) >= monthStart) newThisMonth += fresh;
      perRun.push({ w, fresh, share: cells.size ? fresh / cells.size : 0 });
    }
    const first = perRun.length ? perRun[0].w.id : '';
    const explorer = perRun.filter((x) => x.w.id !== first && x.fresh > 0).sort((a, b) => b.fresh - a.fresh).slice(0, 5);
    return { cells: seen.size, newThisMonth, last: perRun[perRun.length - 1], explorer };
  }, [list]);

  const km = useMemo(() => list.reduce((s, w) => s + trackDistance(w.track), 0) / 1000, [list]);
  const tracks = useMemo(() => list.map((w) => w.track), [list]);
  const color = filter === 'rad' ? SPORTS.ride.color : SPORTS.run.color;

  return (
    <Screen>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Chip label="Laufen" active={filter === 'lauf'} onPress={() => setFilter('lauf')} />
        <Chip label="Rad" active={filter === 'rad'} onPress={() => setFilter('rad')} />
        <Chip label="Alles" active={filter === 'alle'} onPress={() => setFilter('alle')} />
      </View>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Chip label="Immer" active={period === 0} onPress={() => setPeriod(0)} />
        <Chip label="12 Monate" active={period === 365} onPress={() => setPeriod(365)} />
        <Chip label="30 Tage" active={period === 30} onPress={() => setPeriod(30)} />
      </View>
      {list.length === 0 ? (
        <EmptyState icon="map-outline" text="Noch keine Strecken. Nach deinen ersten Läufen siehst du hier alle Wege auf einer Karte." />
      ) : (
        <Card>
          <MapTrack track={[]} others={tracks} color={color} height={460} interactive />
          <Text style={styles.muted}>
            {list.length} Trainings · {fmt(km)} km. Je kräftiger die Farbe, desto öfter warst du dort.
          </Text>
        </Card>
      )}
      {list.length > 0 && (
        <Card>
          <Text style={styles.h2}>Entdecker</Text>
          <Text style={{ fontSize: 30, fontWeight: '800', color: colors.text }}>
            {fmt(Math.round(explore.cells * 0.0225 * 10) / 10)} km² <Text style={[styles.muted, { fontSize: 14 }]}>erkundet</Text>
          </Text>
          <Text style={styles.text}>
            {explore.newThisMonth > 0 ? `Diesen Monat ${fmt(Math.round(explore.newThisMonth * 0.0225 * 100) / 100)} km² neu dazu.` : 'Diesen Monat noch keine neuen Wege. Lauf doch mal eine andere Runde!'}
            {explore.last ? ` Dein letztes Training war zu ${Math.round(explore.last.share * 100)} % auf neuen Wegen.` : ''}
          </Text>
          {explore.explorer.length > 0 && (
            <>
              <Text style={[styles.muted, { marginTop: 6 }]}>Trainings mit den meisten neuen Wegen</Text>
              {explore.explorer.map((x) => (
                <Pressable key={x.w.id} onPress={() => router.push(`/workout/${x.w.id}`)} style={styles.row}>
                  <Text style={[styles.text, { flex: 1 }]} numberOfLines={1}>🧭 {x.w.name}</Text>
                  <Text style={styles.muted}>{new Date(x.w.startedAt).toLocaleDateString('de-DE')} · {Math.round(x.share * 100)} % neu</Text>
                </Pressable>
              ))}
            </>
          )}
          <Text style={[styles.muted, { fontSize: 12 }]}>Die Karte wird in Felder von etwa 150 × 150 m geteilt. Jedes Feld, durch das du einmal gelaufen oder gefahren bist, zählt als erkundet.</Text>
        </Card>
      )}
    </Screen>
  );
}
