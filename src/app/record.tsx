import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { ask } from '@/components/feedback';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { RestTimer } from '@/components/RestTimer';
import { RunLive } from '@/components/RunLive';
import { SensorCard } from '@/components/SensorCard';
import { StrengthEditor } from '@/components/StrengthEditor';
import { Button, Chip, colors, confirmAction, EmptyState, Screen, StatTile, styles } from '@/components/ui';
import { effectiveProfile, ZONES, zoneIndex, zoneStarts } from '@/lib/analysis';
import { fmt, formatDuration, formatKm, formatPace } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { useSensors } from '@/lib/sensors';
import { SPORTS } from '@/lib/sports';
import { useStore } from '@/lib/store';

export default function RecordScreen() {
  const rec = useRecorder();
  const sensors = useSensors();
  const { data, update } = useStore();
  const w = rec.active;
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);

  // Bildschirm während des Trainings nicht ausschalten
  useEffect(() => {
    activateKeepAwakeAsync('training').catch(() => {});
    return () => {
      deactivateKeepAwake('training').catch(() => {});
    };
  }, []);

  if (!w) {
    return (
      <Screen>
        <EmptyState icon="stopwatch-outline" text="Gerade läuft kein Training." />
        <Button title="Zurück" onPress={() => router.back()} />
      </Screen>
    );
  }

  const sport = SPORTS[w.type];
  const paused = !!w.pausedAt;
  const starts = zoneStarts(effectiveProfile(data));
  const bpm = sensors.status === 'connected' ? sensors.bpm : null;
  const zone = bpm ? ZONES[zoneIndex(bpm, starts)] : null;
  const avgSpeed = rec.elapsed > 0 ? rec.distance / rec.elapsed : 0;

  const finish = () => {
    // Sehr kurze Trainings nicht aus Versehen speichern (wie bei Apple)
    if (rec.elapsed < 60) {
      void ask({ title: 'Sehr kurzes Training', message: 'Das Training ist kürzer als eine Minute. Möchtest du es verwerfen?', ok: 'Verwerfen', cancel: 'Trotzdem speichern', destructive: true }).then((drop) => {
        if (drop) {
          rec.discard();
          router.back();
        } else {
          const id = rec.finish();
          if (id) router.replace(`/workout/${id}?neu=1`);
        }
      });
      return;
    }
    confirmAction('Training beenden?', 'Das Training wird gespeichert und ausgewertet.', 'Beenden', () => {
      const id = rec.finish();
      if (id) router.replace(`/workout/${id}?neu=1`);
    });
  };

  const discard = () =>
    confirmAction(
      'Training verwerfen?',
      'Alle Daten dieses Trainings werden gelöscht.',
      'Verwerfen',
      () => {
        rec.discard();
        router.back();
      },
      true,
    );

  return (
    <>
      <Stack.Screen options={{ title: w.name }} />
      {sport.gps ? (
        <RunLive w={w} onDiscard={discard} />
      ) : (
      <Screen>
        {/* Großer Timer */}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text style={[styles.muted, { color: paused ? colors.danger : colors.muted }]}>
            {paused ? 'PAUSIERT' : 'Trainingszeit'}
          </Text>
          <Text style={{ fontSize: 64, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] }}>
            {formatDuration(rec.elapsed)}
          </Text>
        </View>

        <View style={styles.tileGrid}>
          <StatTile label={zone ? `${zone.name} · ${zone.label}` : 'Puls'} value={bpm ? String(bpm) : '–'} unit="bpm" color={zone?.color ?? colors.text} />
          {sport.gps && (
            <>
              <StatTile label="Distanz" value={formatKm(rec.distance)} unit="km" />
              {SPORTS[w.type].pace ? (
                <StatTile
                  label={`Tempo · Ø ${formatPace(1000 / avgSpeed)}`}
                  value={rec.speed > 0 ? formatPace(1000 / rec.speed) : '–'}
                  unit="/km"
                />
              ) : (
                <StatTile label={`Tempo · Ø ${fmt(avgSpeed * 3.6)}`} value={fmt(rec.speed * 3.6)} unit="km/h" />
              )}
            </>
          )}
        </View>

        {zone && (
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {ZONES.map((z, i) => (
              <View
                key={z.name}
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: z.color,
                  opacity: ZONES[zoneIndex(bpm!, starts)] === z ? 1 : 0.2,
                }}
                accessibilityLabel={`Zone ${i + 1}`}
              />
            ))}
          </View>
        )}

        {sport.gps && rec.gps !== 'ok' && rec.gps !== 'off' && !paused && (
          <Text style={[styles.muted, { textAlign: 'center', color: rec.gps === 'searching' ? colors.muted : colors.danger }]}>
            {rec.gps === 'searching' ? 'GPS wird gesucht …' : rec.gps}
          </Text>
        )}

        <View style={styles.row}>
          {paused ? (
            <Button title="Weiter" icon="play" onPress={rec.resume} style={{ flex: 1 }} />
          ) : (
            <Button title="Pause" icon="pause" variant="secondary" onPress={rec.pause} style={{ flex: 1 }} />
          )}
          <Button title="Beenden" icon="stop" onPress={finish} style={{ flex: 1, backgroundColor: colors.danger }} />
        </View>

        {sensors.status !== 'connected' && <SensorCard compact />}

        {sport.sets && (
          <>
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              <Text style={styles.muted}>Pause nach jedem Satz:</Text>
              {[0, 60, 90, 120, 180].map((sec) => (
                <Chip
                  key={sec}
                  label={sec ? `${sec / 60} min`.replace('.', ',') : 'aus'}
                  active={data.restSec === sec}
                  onPress={() => update((d) => ({ ...d, restSec: sec }))}
                />
              ))}
            </View>
            <StrengthEditor
              workout={w}
              onSetDone={() => data.restSec > 0 && setRestEndsAt(Date.now() + data.restSec * 1000)}
            />
          </>
        )}

        <Button title="Training verwerfen" icon="trash-outline" variant="ghost" small onPress={discard} />
        {restEndsAt && <View style={{ height: 90 }} />}
      </Screen>
      )}
      <RestTimer endsAt={restEndsAt} onChange={setRestEndsAt} />
    </>
  );
}
