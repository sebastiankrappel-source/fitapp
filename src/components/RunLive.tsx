import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toLL } from '@/lib/geo';
import { formatDuration, formatKm, formatPace, fmt } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { SPORTS } from '@/lib/sports';
import { useStore, Workout } from '@/lib/store';
import { ask } from './feedback';
import { FIXED } from './fixed';
import { IntervalBanner } from './Intervals';
import { MapTrack } from './MapTrack';
import { MicButton } from './Mic';
import {
  ExpandedStats, K, LayersSheet, Pill, RoundBtn, RunControls, SensorSheet, SettingsSheet, StatCard, useRunValues,
} from './StravaRun';

/**
 * Aufnahme beim Laufen/Radfahren, aufgebaut wie in der Strava-App:
 * Karte über den ganzen Bildschirm, Werte-Karte (Puls · Zeit · Tempo · Distanz), orange Pause-Taste,
 * pausiert „Fortsetzen“ und „Fertig“, danach „Aktivität speichern“.
 */
export function RunLive({ w, onDiscard }: { w: Workout; onDiscard: () => void }) {
  const rec = useRecorder();
  const { data } = useStore();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [H, setH] = useState(winH);
  const [bottomH, setBottomH] = useState(220);
  const [locked, setLocked] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<null | 'layers' | 'settings' | 'sensor'>(null);
  const [zoom, setZoom] = useState({ d: 0, n: 0 });
  const [reset, setReset] = useState(0);
  const route = w.routeId ? data.routes.find((r) => r.id === w.routeId) : undefined;
  const planLL = useMemo(() => route?.points.map(toLL), [route]);
  const v = useRunValues(w, w.type);

  const sport = SPORTS[w.type];
  const paused = !!w.pausedAt;
  const unit = sport.pace ? '/km' : 'km/h';
  const avgSpeed = rec.elapsed > 0 ? rec.distance / rec.elapsed : 0;
  const speedAvg = sport.pace ? formatPace(1000 / avgSpeed) : fmt(avgSpeed * 3.6);

  // Gesperrt: nur die schwarze Anzeige zeichnen (spart Akku, GPS läuft unverändert weiter)
  if (locked) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <LockScreen
          distance={formatKm(rec.distance)}
          time={formatDuration(rec.elapsed)}
          avg={speedAvg}
          unit={unit}
          bpm={v.bpm}
          paused={paused}
          interval={rec.interval && !rec.interval.done ? `${rec.interval.label} · noch ${rec.interval.unit === 'm' ? `${Math.ceil(rec.interval.left)} m` : formatDuration(Math.ceil(rec.interval.left))}` : undefined}
          onUnlock={() => setLocked(false)}
        />
      </>
    );
  }

  if (saving) {
    return <SaveScreen w={w} onContinue={() => setSaving(false)} onDiscard={onDiscard} />;
  }

  const title = rec.gps === 'ok' || rec.gps === 'off' ? sport.label : rec.gps === 'searching' ? 'GPS wird gesucht …' : rec.gps === 'weak' ? 'GPS ungenau' : String(rec.gps);
  const titleColor = rec.gps === 'ok' || rec.gps === 'off' ? K.text : rec.gps === 'searching' || rec.gps === 'weak' ? K.yellow : K.red;
  const top = insets.top + 10;
  const done = () => {
    // Sehr kurze Trainings nicht aus Versehen speichern (wie bei Apple)
    if (rec.elapsed >= 60) return setSaving(true);
    void ask({ title: 'Sehr kurzes Training', message: 'Das Training ist kürzer als eine Minute. Möchtest du es verwerfen?', ok: 'Verwerfen', cancel: 'Trotzdem speichern', destructive: true }).then((drop) => {
      if (!drop) return setSaving(true);
      rec.discard();
      router.back();
    });
  };
  const controls = <RunControls paused={paused} onPause={rec.pause} onResume={rec.resume} onFinish={done} />;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  return (
    <View style={{ flex: 1, backgroundColor: K.bg }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
        <MapTrack
          track={w.track}
          height={H}
          color={K.orange}
          live
          follow
          bare
          interactive
          radius={0}
          plan={planLL}
          centerY={Math.max(120, (H - bottomH) / 2 + 20)}
          zoomBy={zoom}
          resetKey={reset}
          creditTop={top + 52}
        />
      </View>

      {/* oben links: einklappen (Training läuft weiter); rechts: Kartentypen, Zoom, Position, Sperre, Einstellungen */}
      <View style={{ position: 'absolute', left: 14, top }}>
        <RoundBtn icon="chevron-down" label="Karte einklappen, Training läuft weiter" onPress={back} />
      </View>
      <View style={{ position: 'absolute', right: 14, top, gap: 10 }}>
        <RoundBtn icon="layers-outline" label="Kartentypen" onPress={() => setSheet('layers')} />
        <RoundBtn icon="add" label="Hineinzoomen" onPress={() => setZoom({ d: 1, n: zoom.n + 1 })} />
        <RoundBtn icon="remove" label="Herauszoomen" onPress={() => setZoom({ d: -1, n: zoom.n + 1 })} />
        <RoundBtn icon="navigate" label="Zu meiner Position" onPress={() => setReset(reset + 1)} />
        <RoundBtn icon="lock-closed" label="Bildschirm sperren" onPress={() => setLocked(true)} />
        <RoundBtn icon="settings-outline" label="Einstellungen" onPress={() => setSheet('settings')} />
      </View>
      {rec.interval && w.interval && (
        <View style={{ position: 'absolute', left: 66, right: 66, top }}>
          <IntervalBanner iv={rec.interval} steps={w.interval.steps} />
        </View>
      )}

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} onLayout={(e) => setBottomH(e.nativeEvent.layout.height)} pointerEvents="box-none">
        <View style={{ marginHorizontal: 10, marginBottom: 10 }}>
          <StatCard
            v={v}
            title={title}
            titleColor={titleColor}
            paused={paused}
            pausedText={w.autoPaused ? 'Auto-Pause' : 'Pausiert'}
            onExpand={() => setExpanded(true)}
          />
        </View>
        <View style={{ backgroundColor: K.sheet, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 16, paddingTop: 9, paddingBottom: insets.bottom + 12, gap: 10 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#48484A' }} />
          {controls}
        </View>
      </View>

      {expanded && (
        <ExpandedStats v={v} onCollapse={() => setExpanded(false)} onLock={() => setLocked(true)}>
          {controls}
        </ExpandedStats>
      )}

      <LayersSheet open={sheet === 'layers'} onClose={() => setSheet(null)} here={w.track.length ? w.track[w.track.length - 1] : undefined} />
      <SettingsSheet open={sheet === 'settings'} onClose={() => setSheet(null)} onSensor={() => setSheet('sensor')} hasRoute={!!route} />
      <SensorSheet open={sheet === 'sensor'} onClose={() => setSheet(null)} />
    </View>
  );
}

/** „Aktivität speichern“ nach „Fertig“ (wie Strava): Titel, Notiz, Karte; speichern oder verwerfen */
function SaveScreen({ w, onContinue, onDiscard }: { w: Workout; onContinue: () => void; onDiscard: () => void }) {
  const rec = useRecorder();
  const { update } = useStore();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(w.name);
  const [note, setNote] = useState(w.note ?? '');
  const sport = SPORTS[w.type];

  const save = () => {
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, name: name.trim() || w.name, note: note.trim() || undefined } : x)) }));
    const id = rec.finish();
    if (id) router.replace(`/workout/${id}?neu=1`);
  };

  const input = { backgroundColor: K.card, borderWidth: 1, borderColor: K.line, borderRadius: 10, color: K.text, paddingHorizontal: 12, paddingVertical: 12, fontSize: 15 };
  return (
    <View style={{ flex: 1, backgroundColor: K.bg }}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: insets.top + 10, paddingHorizontal: 14, paddingBottom: 10 }}>
        <Pressable onPress={onContinue} accessibilityRole="button" style={{ backgroundColor: K.raised, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text style={{ color: K.text, fontWeight: '600' }}>Fortfahren</Text>
        </Pressable>
        <Text style={{ color: K.text, fontSize: 17, fontWeight: '700' }}>Aktivität speichern</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <TextInput value={name} onChangeText={setName} placeholder="Titel" placeholderTextColor={K.muted} style={input} />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Wie ist es gelaufen? Schreib oder sprich ein paar Worte dazu."
            placeholderTextColor={K.muted}
            multiline
            style={[input, { flex: 1, minHeight: 96, textAlignVertical: 'top' }]}
          />
          <MicButton value={note} onChange={setNote} />
        </View>
        <View style={[input, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
          <MaterialCommunityIcons name={sport.icon} size={20} color={K.text} />
          <Text style={{ color: K.text, fontSize: 15, flex: 1 }}>{sport.label}</Text>
          <Text style={{ color: K.muted }}>{formatKm(rec.distance)} km · {formatDuration(rec.elapsed)}</Text>
        </View>
        {w.track.length > 1 && <MapTrack track={w.track} height={180} color={K.orange} radius={12} bare />}
        <Pill title="Aktivität verwerfen" onPress={onDiscard} outline />
      </ScrollView>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: K.line }}>
        <Pill title="Aktivität speichern" onPress={save} light />
      </View>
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
        position: FIXED, top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000,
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
