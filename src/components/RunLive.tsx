import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Switch, Text, useWindowDimensions, View } from 'react-native';
import { toLL } from '@/lib/geo';

import { cumulativeDistance, effectiveProfile, elevation, gradeAdjusted, gradeFactor, liveGrade, maxHrOf, ZONES, zoneIndex } from '@/lib/analysis';
import { fmt, formatDuration, formatKm, formatPace } from '@/lib/format';
import { gpsLabel } from '@/lib/gpsPreview';
import { useRecorder } from '@/lib/recorder';
import { useSensors } from '@/lib/sensors';
import { SPORTS } from '@/lib/sports';
import { RunSettings, useStore, Workout } from '@/lib/store';
import { IntervalBanner } from './Intervals';
import { MapTrack } from './MapTrack';
import { SensorCard } from './SensorCard';
import { Button, Card, Chip, colors, styles } from './ui';

/** Ansicht während Laufen/Radfahren: große Zahlen, Pulszone, Karte, Sperren. */
export function RunLive({ w, onFinish, onDiscard }: { w: Workout; onFinish: () => void; onDiscard: () => void }) {
  const rec = useRecorder();
  const sensors = useSensors();
  const { data } = useStore();
  const [locked, setLocked] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [view, setView] = useState<'karte' | 'zahlen'>('karte');
  const { height } = useWindowDimensions();
  const route = w.routeId ? data.routes.find((r) => r.id === w.routeId) : undefined;
  const planLL = useMemo(() => route?.points.map(toLL), [route]);

  const sport = SPORTS[w.type];
  const paused = !!w.pausedAt;
  const maxHr = maxHrOf(effectiveProfile(data));
  const bpm = sensors.status === 'connected' ? sensors.bpm : null;
  const zi = bpm ? zoneIndex(bpm, maxHr) : -1;
  const zone = zi >= 0 ? ZONES[zi] : null;
  const avgSpeed = rec.elapsed > 0 ? rec.distance / rec.elapsed : 0;
  const set = data.runSettings;

  const speedNow = sport.pace ? (rec.speed > 0 ? formatPace(1000 / rec.speed) : '–') : fmt(rec.speed * 3.6);
  const speedAvg = sport.pace ? formatPace(1000 / avgSpeed) : fmt(avgSpeed * 3.6);
  const unit = sport.pace ? '/km' : 'km/h';

  // Steigung und steigungsbereinigtes Tempo (GAP). Nicht bei jedem GPS-Punkt neu rechnen.
  const n5 = Math.floor(w.track.length / 5);
  const grade = useMemo(() => (sport.gps ? liveGrade(w.track) : null), [n5]); // eslint-disable-line react-hooks/exhaustive-deps
  const n30 = Math.floor(w.track.length / 30);
  const ratio = useMemo(() => {
    if (!sport.pace || w.track.length < 30) return null;
    const el = elevation(w.track);
    return el ? gradeAdjusted(w.track, el.series)?.ratio ?? null : null;
  }, [n30]); // eslint-disable-line react-hooks/exhaustive-deps
  const gradeText = grade === null ? '–' : `${grade > 0.005 ? '+' : grade < -0.005 ? '−' : ''}${Math.abs(Math.round(grade * 100))} %`;
  const gapNow = sport.pace && rec.speed > 0 ? formatPace(1000 / rec.speed / gradeFactor(grade ?? 0)) : '–';
  const gapAvg = ratio && rec.distance > 0 ? formatPace((rec.elapsed / (rec.distance * ratio)) * 1000) : speedAvg;

  const gl = gpsLabel(rec.gps, rec.gpsAcc);
  const gpsText = rec.gps === 'off' ? 'kein GPS' : gl.text;
  const gpsColor = gl.tone === 'ok' ? colors.success : gl.tone === 'warn' ? colors.muted : colors.danger;

  const lockView = (
    <LockScreen
      distance={formatKm(rec.distance)}
      time={formatDuration(rec.elapsed)}
      avg={speedAvg}
      unit={unit}
      bpm={bpm}
      paused={paused}
      interval={rec.interval && !rec.interval.done ? `${rec.interval.label} · noch ${rec.interval.unit === 'm' ? `${Math.ceil(rec.interval.left)} m` : formatDuration(Math.ceil(rec.interval.left))}` : undefined}
      onUnlock={() => setLocked(false)}
    />
  );
  // Gesperrt: nur die schwarze Anzeige zeichnen, nicht Karte und Diagramme darunter (spart Akku, GPS läuft unverändert weiter)
  if (locked) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        {lockView}
      </>
    );
  }

  return (
    <>
      {/* Beim Sperren auch die Kopfzeile (Zurück-Pfeil) ausblenden */}
      <Stack.Screen options={{ headerShown: !locked, gestureEnabled: !locked }} />
      <View style={styles.row}>
        <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: gpsColor }}>
          ● {gpsText}
          {sensors.status === 'connected' ? ' · Pulsgurt' : ''}
          {rec.cadence ? ` · ${rec.cadence} Schritte/min` : ''}
        </Text>
        <Pressable onPress={() => setView(view === 'karte' ? 'zahlen' : 'karte')} hitSlop={8} accessibilityLabel="Ansicht wechseln" style={{ marginRight: 14 }}>
          <Ionicons name={view === 'karte' ? 'speedometer-outline' : 'map-outline'} size={24} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setShowSettings(!showSettings)} hitSlop={8} accessibilityLabel="Einstellungen fürs Laufen">
          <Ionicons name="settings-outline" size={24} color={colors.text} />
        </Pressable>
      </View>

      {showSettings && <RunSettingsCard />}

      {rec.interval && w.interval && <IntervalBanner iv={rec.interval} steps={w.interval.steps} />}

      {view === 'karte' ? (
        <>
          <View style={{ marginHorizontal: -16 }}>
            <MapTrack track={w.track} height={Math.max(260, height - 420)} color={sport.color} live radius={0} plan={planLL} />
            <View style={{ flexDirection: 'row', height: 6 }}>
              {ZONES.map((z, i) => <View key={z.name} style={{ flex: 1, backgroundColor: z.color, opacity: i === zi ? 1 : 0.25 }} />)}
            </View>
          </View>
          {paused && (
            <Text style={{ textAlign: 'center', fontSize: 13, fontWeight: '700', color: colors.danger }}>
              {w.autoPaused ? 'AUTO-PAUSE · läuft beim Loslaufen weiter' : 'PAUSIERT'}
            </Text>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 }}>
            {(data.runFields.length ? data.runFields : ['time', 'dist', 'pace', 'hr']).slice(0, 4).map((k) => {
              const v =
                k === 'time' ? formatDuration(rec.elapsed)
                : k === 'dist' ? formatKm(rec.distance)
                : k === 'pace' ? speedNow
                : k === 'avg' ? speedAvg
                : k === 'hr' ? (bpm ? String(bpm) : '–')
                : k === 'cad' ? (rec.cadence ? String(rec.cadence) : '–')
                : k === 'grade' ? gradeText
                : k === 'gap' ? gapNow
                : k === 'avggap' ? gapAvg
                : lapText(w, rec.distance, sport.pace);
              const l = k === 'dist' ? 'km' : k === 'pace' || k === 'avg' || k === 'gap' || k === 'avggap' ? `${FIELDS[k]} ${unit}` : FIELDS[k];
              return (
                <View key={k} style={{ width: '50%', alignItems: 'center' }}>
                  <Text style={{ fontSize: 34, fontWeight: '800', color: k === 'hr' && zone ? zone.color : colors.text, fontVariant: ['tabular-nums'] }}>{v}</Text>
                  <Text style={[styles.muted, { fontSize: 12 }]}>{l}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.row}>
            {paused ? (
              <Button title="Weiter" icon="play" onPress={rec.resume} style={{ flex: 1 }} />
            ) : (
              <Button title="Pause" icon="pause" variant="secondary" onPress={rec.pause} style={{ flex: 1 }} />
            )}
            <Button title="Beenden" icon="stop" onPress={onFinish} style={{ flex: 1, backgroundColor: colors.danger }} />
            <Pressable onPress={() => setLocked(true)} accessibilityLabel="Sperren" style={{ width: 50, height: 50, borderRadius: 14, backgroundColor: '#14161C', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="lock-closed" size={20} color="#fff" />
            </Pressable>
          </View>
        </>
      ) : (
        <>

      <View style={{ alignItems: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: paused ? colors.danger : colors.muted }}>
          {paused ? (w.autoPaused ? 'AUTO-PAUSE · läuft beim Loslaufen weiter' : 'PAUSIERT') : 'Zeit'}
        </Text>
        <Text style={{ fontSize: 64, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'], lineHeight: 70 }}>
          {formatDuration(rec.elapsed)}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Big value={formatKm(rec.distance)} label="Distanz km" />
        <Big value={speedNow} label={`Tempo jetzt ${unit}`} />
        <Big value={speedAvg} label={`Ø Tempo ${unit}`} />
        <Big
          value={bpm ? String(bpm) : '–'}
          label={zone ? `Puls · ${zone.name}` : 'Puls'}
          color={zone?.color}
        />
        {sport.gps && <Big value={gradeText} label="Steigung" color={grade !== null && Math.abs(grade) >= 0.03 ? (grade > 0 ? colors.danger : colors.success) : undefined} />}
        {sport.pace && <Big value={gapNow} label={`GAP jetzt ${unit}`} />}
      </View>

      {bpm !== null && (
        <Card style={{ padding: 10, gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {ZONES.map((z, i) => (
              <View
                key={z.name}
                style={{
                  flex: 1, height: 10, borderRadius: 4, backgroundColor: z.color,
                  opacity: i === zi ? 1 : 0.25,
                  borderWidth: set.zoneAlert && i === set.targetZone ? 2 : 0,
                  borderColor: colors.text,
                }}
              />
            ))}
          </View>
          {set.zoneAlert && (
            <Text style={[styles.muted, { fontSize: 12 }]}>
              Zielzone: {ZONES[set.targetZone].name} ({ZONES[set.targetZone].label}). Ansage, wenn du länger darüber oder darunter bist.
            </Text>
          )}
        </Card>
      )}

      <MapTrack track={w.track} height={170} color={sport.color} live plan={planLL} />

      <View style={styles.row}>
        {paused ? (
          <Button title="Weiter" icon="play" onPress={rec.resume} style={{ flex: 1 }} />
        ) : (
          <Button title="Pause" icon="pause" variant="secondary" onPress={rec.pause} style={{ flex: 1 }} />
        )}
        <Button title="Sperren" icon="lock-closed" onPress={() => setLocked(true)} style={{ flex: 1, backgroundColor: '#14161C' }} />
      </View>
      <Button title="Beenden" icon="stop" onPress={onFinish} style={{ backgroundColor: colors.danger }} />

        </>
      )}

      {sensors.status !== 'connected' && <SensorCard compact />}
      <Button title="Training verwerfen" icon="trash-outline" variant="ghost" small onPress={onDiscard} />

    </>
  );
}

/** Zeit des letzten vollen Kilometers */
function lapText(w: Workout, dist: number, pace: boolean) {
  const km = Math.floor(dist / 1000);
  if (km < 1 || w.track.length < 2) return '–';
  const cum = cumulativeDistance(w.track); // einmal pro Strecke gerechnet, nicht jede Sekunde
  const at = (m: number) => w.track[Math.max(0, cum.findIndex((c) => c >= m))]?.t ?? 0;
  const s = at(km * 1000) - at((km - 1) * 1000);
  return pace ? formatPace(s) : fmt(3600 / Math.max(1, s));
}

function Big({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View
      style={[
        styles.card,
        { flexBasis: '47%', flexGrow: 1, alignItems: 'center', paddingVertical: 12, gap: 2 },
        color ? { borderColor: color, borderWidth: 2 } : null,
      ]}
    >
      <Text style={{ fontSize: 34, fontWeight: '800', color: color ?? colors.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

/** Fast schwarzer Bildschirm: GPS läuft weiter, kein versehentliches Tippen. 2 s gedrückt halten zum Entsperren. */
function LockScreen({ distance, time, avg, unit, bpm, paused, interval, onUnlock }: {
  distance: string; time: string; avg: string; unit: string; bpm: number | null; paused: boolean; interval?: string; onUnlock: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const dim = '#9CA0A8';
  return (
    <View
      style={{
        position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000,
        backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 28,
      }}
    >
      {paused && <Text style={{ color: '#B45309', fontWeight: '700' }}>PAUSE</Text>}
      {interval && <Text style={{ color: '#C2703A', fontWeight: '700', fontSize: 20 }}>{interval}</Text>}
      <View style={{ alignItems: 'center' }}>
        <Text style={{ fontSize: 76, fontWeight: '800', color: dim, fontVariant: ['tabular-nums'] }}>{distance}</Text>
        <Text style={{ color: '#6B7080' }}>km</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 36 }}>
        <LockVal v={time} l="Zeit" />
        <LockVal v={avg} l={`Ø ${unit}`} />
        {bpm !== null && <LockVal v={String(bpm)} l="Puls" color="#C2703A" />}
      </View>
      <Pressable
        onPressIn={() => setHolding(true)}
        onPressOut={() => setHolding(false)}
        onLongPress={onUnlock}
        delayLongPress={2000}
        accessibilityLabel="Zum Entsperren 2 Sekunden gedrückt halten"
        style={{
          marginTop: 40, width: 90, height: 90, borderRadius: 45, borderWidth: 3,
          borderColor: holding ? '#6B7080' : '#2A2D33', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Ionicons name="lock-closed" size={32} color={holding ? '#9CA0A8' : '#4A4E57'} />
      </Pressable>
      <Text style={{ color: '#5B6070', fontSize: 14 }}>{holding ? 'Weiter gedrückt halten …' : 'Zum Entsperren 2 Sekunden gedrückt halten'}</Text>
    </View>
  );
}

function LockVal({ v, l, color }: { v: string; l: string; color?: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 32, fontWeight: '700', color: color ?? '#9CA0A8', fontVariant: ['tabular-nums'] }}>{v}</Text>
      <Text style={{ color: '#6B7080', fontSize: 13 }}>{l}</Text>
    </View>
  );
}

/** Schalter: Auto-Pause, Kilometer-Ansage, Pulszonen-Hinweis und Zielzone. */
export const FIELDS: Record<string, string> = {
  time: 'Zeit',
  dist: 'Distanz',
  pace: 'Tempo jetzt',
  avg: 'Ø Tempo',
  hr: 'Puls',
  cad: 'Schrittfrequenz',
  lap: 'Letzter km',
  grade: 'Steigung',
  gap: 'GAP jetzt',
  avggap: 'Ø GAP',
};

export function RunSettingsCard() {
  const { data, update } = useStore();
  const s = data.runSettings;
  const set = (patch: Partial<RunSettings>) => update((d) => ({ ...d, runSettings: { ...d.runSettings, ...patch } }));
  const rows: [keyof RunSettings, string, string][] = [
    ['autoPause', 'Auto-Pause', 'Hält die Zeit an, wenn du stehst'],
    ['kmAnnounce', 'Ansage pro Kilometer', 'Zeit, Tempo des letzten Kilometers und Puls'],
    ['zoneAlert', 'Hinweis bei Pulszone', 'Wenn du länger über oder unter der Zielzone bist'],
  ];
  return (
    <Card>
      <Text style={styles.h2}>Einstellungen fürs Laufen</Text>
      {rows.map(([k, label, hint]) => (
        <View key={k} style={[styles.row, { paddingVertical: 4 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.text, { fontWeight: '600' }]}>{label}</Text>
            <Text style={[styles.muted, { fontSize: 13 }]}>{hint}</Text>
          </View>
          <Switch value={!!s[k]} onValueChange={(v) => set({ [k]: v })} />
        </View>
      ))}
      <View style={{ gap: 6 }}>
        <Text style={styles.muted}>Werte in der Kartenansicht (bis zu 4)</Text>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {Object.entries(FIELDS).map(([k, f]) => {
            const on = data.runFields.includes(k);
            return (
              <Chip
                key={k}
                label={f}
                active={on}
                onPress={() => update((d) => ({ ...d, runFields: on ? d.runFields.filter((x) => x !== k) : [...d.runFields, k].slice(-4) }))}
              />
            );
          })}
        </View>
      </View>
      {s.zoneAlert && (
        <View style={{ gap: 6 }}>
          <Text style={styles.muted}>Zielzone</Text>
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            {ZONES.map((z, i) => (
              <Chip key={z.name} label={`${i + 1} · ${z.label}`} active={s.targetZone === i} onPress={() => set({ targetZone: i })} />
            ))}
          </View>
        </View>
      )}
      <Text style={[styles.muted, { fontSize: 12 }]}>Ansagen kommen über den Lautsprecher oder deine Kopfhörer.</Text>
    </Card>
  );
}
