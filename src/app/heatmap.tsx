import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { MapTrack } from '@/components/MapTrack';
import { Card, Chip, EmptyState, Screen, styles } from '@/components/ui';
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

  const km = list.reduce((s, w) => s + trackDistance(w.track), 0) / 1000;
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
          <MapTrack track={[]} others={list.map((w) => w.track)} color={color} height={460} interactive />
          <Text style={styles.muted}>
            {list.length} Trainings · {fmt(km)} km. Je kräftiger die Farbe, desto öfter warst du dort.
          </Text>
        </Card>
      )}
    </Screen>
  );
}
