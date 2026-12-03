import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { ChosenProgram, IntervalPicker } from '@/components/Intervals';
import { MapTrack } from '@/components/MapTrack';
import { RunSettingsCard } from '@/components/RunLive';
import { SensorCard } from '@/components/SensorCard';
import { SportIcon } from '@/components/SportIcon';
import { Button, Card, Chip, colors, confirmAction, EmptyState, Screen, styles } from '@/components/ui';
import { gpsLabel, useGpsPreview } from '@/lib/gpsPreview';
import { useRecorder } from '@/lib/recorder';
import { useSensors } from '@/lib/sensors';
import { SPORTS } from '@/lib/sports';
import { requestMotionPermission } from '@/lib/cadence';
import { PRESETS } from '@/lib/intervals';
import { SportType, useStore } from '@/lib/store';
import { toLL } from '@/lib/geo';
import { fmt } from '@/lib/format';

/** Vorbereitung vor dem Start: GPS abwarten, Pulsgurt verbinden, Einstellungen – dann selbst starten. */
export default function StartScreen() {
  const { type, iv, note, route } = useLocalSearchParams<{ type: SportType; iv?: string; note?: string; route?: string }>();
  const { data } = useStore();
  const preset = PRESETS.find((p) => p.id === iv);
  const [program, setProgram] = useState<ChosenProgram>(preset ? { name: preset.name, steps: preset.steps } : null);
  const shoes = data.shoes.filter((x) => !x.retired);
  const [shoeId, setShoeId] = useState<string | undefined>(data.defaultShoe);
  const [routeId, setRouteId] = useState<string | undefined>(route);
  const chosen = data.routes.find((r) => r.id === routeId);
  const sport = SPORTS[type as SportType];
  const rec = useRecorder();
  const sensors = useSensors();
  const gps = useGpsPreview(!!sport?.gps && !rec.active, sensors.demo);

  if (!sport) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" text="Diese Sportart gibt es nicht." />
      </Screen>
    );
  }

  const label = gpsLabel(gps.state, gps.fix?.acc);
  const toneColor = label.tone === 'ok' ? colors.success : label.tone === 'warn' ? colors.muted : colors.danger;

  const go = () => rec.start(type as SportType, undefined, { replace: true, interval: program ?? undefined, shoeId, routeId });
  const start = () => {
    // iPhone fragt beim ersten Mal nach dem Bewegungssensor (für die Schrittfrequenz)
    if (sport.pace) void requestMotionPermission();
    if (rec.active) return router.replace('/record');
    if (sport.gps && gps.state !== 'ok' && !sensors.demo) {
      confirmAction(
        'GPS noch nicht bereit',
        'Ohne gutes GPS-Signal fehlen am Anfang Strecke und Tempo. Trotzdem starten?',
        'Starten',
        go,
      );
    } else go();
  };

  return (
    <>
      <Stack.Screen options={{ title: sport.label }} />
      <Screen>
        {sport.gps && (
          <>
            <MapTrack track={[]} here={gps.fix ?? undefined} height={260} color={sport.color} live plan={chosen?.points.map(toLL)} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: toneColor }}>● {label.text}</Text>
          </>
        )}
        {!sport.gps && (
          <View style={[styles.row, { gap: 12 }]}>
            <SportIcon type={type as SportType} size={28} />
            <Text style={[styles.muted, { flex: 1 }]}>Indoor: Es werden Zeit und Puls aufgezeichnet.</Text>
          </View>
        )}

        {note ? (
          <Card>
            <Text style={styles.h2}>Heute laut Plan</Text>
            <Text style={styles.text}>{note}</Text>
          </Card>
        ) : null}
        <SensorCard compact />
        <Button title={rec.active ? 'Zum laufenden Training' : 'Start'} icon="play" onPress={start} style={{ paddingVertical: 18 }} />
        {sport.gps && sport.pace && <IntervalPicker value={program} onChange={setProgram} />}
        {sport.gps && sport.pace && shoes.length > 0 && (
          <Card>
            <Text style={styles.h2}>Schuh</Text>
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              {shoes.map((x) => (
                <Chip key={x.id} label={x.name} active={shoeId === x.id} onPress={() => setShoeId(shoeId === x.id ? undefined : x.id)} />
              ))}
            </View>
          </Card>
        )}
        {sport.gps && data.routes.length > 0 && (
          <Card>
            <Text style={styles.h2}>Route folgen</Text>
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              {data.routes.map((r) => (
                <Chip key={r.id} label={`${r.name} · ${fmt(Math.round(r.dist / 100) / 10)} km`} active={routeId === r.id} onPress={() => setRouteId(routeId === r.id ? undefined : r.id)} />
              ))}
            </View>
            {chosen && <Text style={[styles.muted, { fontSize: 12 }]}>Die Route ist auf der Karte gestrichelt. Weichst du mehr als 50 m ab, sagt die App Bescheid.</Text>}
          </Card>
        )}
        {sport.gps && <RunSettingsCard />}
      </Screen>
    </>
  );
}
