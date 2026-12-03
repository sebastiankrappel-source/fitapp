import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, ReactNode, useMemo } from 'react';
import { Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cumulativeDistance, effectiveProfile, gradeFactor, liveGrade, maxHrOf, ZONES, zoneIndex } from '@/lib/analysis';
import { fmt, formatKm, formatPace } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { useSensors } from '@/lib/sensors';
import { SPORTS } from '@/lib/sports';
import { MapLayer, RunSettings, SportType, useStore, Workout } from '@/lib/store';
import { layerPreview, LAYERS } from './MapTrack';

/** Farben der Laufansicht (dunkel wie in der Strava-App, unabhängig vom App-Design) */
export const K = {
  bg: '#000000',
  sheet: '#141414',
  card: '#1E1E1E',
  raised: '#2A2A2C',
  line: '#2E2E30',
  text: '#FFFFFF',
  muted: '#9C9CA2',
  orange: '#FC4C02',
  yellow: '#FFD60A',
  green: '#30D158',
  red: '#FF453A',
  blue: '#2F7BF6',
};

type IonName = ComponentProps<typeof Ionicons>['name'];

const pad = (n: number) => String(n).padStart(2, '0');
/** Uhr wie bei Strava: 00:00 bzw. 1:02:03, lang immer 00:00:00 */
export function clock(sec: number, long = false) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (long) return `${pad(h)}:${pad(m)}:${pad(r)}`;
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

/* ------------------------------------------------------------------ Werte */

export type MidKey = 'lap' | 'avg' | 'now' | 'gap';
const MID_PACE: { key: MidKey; label: string; short: string }[] = [
  { key: 'lap', label: 'Durchschn. Abschnittstempo (/km)', short: 'Abschnittstempo' },
  { key: 'avg', label: 'Durchschnittliches Tempo (/km)', short: 'Durchschnittstempo' },
  { key: 'now', label: 'Aktuelles Tempo (/km)', short: 'Aktuelles Tempo' },
  { key: 'gap', label: 'Steigungsbereinigtes Tempo (/km)', short: 'Steigungsbereinigt (GAP)' },
];
const MID_SPEED: { key: MidKey; label: string; short: string }[] = [
  { key: 'lap', label: 'Durchschn. Abschnittsgeschw. (km/h)', short: 'Abschnittsgeschwindigkeit' },
  { key: 'avg', label: 'Durchschnittsgeschw. (km/h)', short: 'Durchschnittsgeschwindigkeit' },
  { key: 'now', label: 'Geschwindigkeit (km/h)', short: 'Aktuelle Geschwindigkeit' },
];

/**
 * Alle Zahlen der Laufansicht. Ohne Training (vor dem Start) sind alle Werte leer wie bei Strava.
 * Der mittlere Wert lässt sich durch Antippen wechseln und wird gemerkt.
 */
export function useRunValues(w: Workout | null, type: SportType) {
  const rec = useRecorder();
  const sensors = useSensors();
  const { data, update } = useStore();
  const sport = SPORTS[type];
  const elapsed = w ? rec.elapsed : 0;
  const distance = w ? rec.distance : 0;
  const bpm = sensors.status === 'connected' ? sensors.bpm : null;
  const maxHr = maxHrOf(effectiveProfile(data));
  const zi = bpm ? zoneIndex(bpm, maxHr) : -1;

  // Kilometer-Zwischenzeiten: nur alle 5 GPS-Punkte neu rechnen
  const n5 = w ? Math.floor(w.track.length / 5) : 0;
  const split = useMemo(() => {
    const out = { secs: [] as number[], lastT: 0 };
    if (!w || w.track.length < 2) return out;
    const cum = cumulativeDistance(w.track);
    let k = 1, prevT = 0;
    for (let i = 0; i < cum.length; i++) {
      if (cum[i] >= k * 1000) {
        out.secs.push(w.track[i].t - prevT);
        prevT = w.track[i].t;
        k++;
      }
    }
    out.lastT = prevT;
    return out;
  }, [n5, w?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const grade = useMemo(() => (w && sport.pace ? liveGrade(w.track) : null), [n5, w?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const partD = distance - split.secs.length * 1000;
  const partT = elapsed - split.lastT;
  const speeds: Record<MidKey, number> = {
    lap: partD >= 30 && partT > 0 ? partD / partT : 0,
    avg: elapsed > 0 && distance >= 30 ? distance / elapsed : 0,
    now: w ? rec.speed : 0,
    gap: w && rec.speed > 0 ? rec.speed * gradeFactor(grade ?? 0) : 0,
  };
  const opts = sport.pace ? MID_PACE : MID_SPEED;
  const mid = opts.find((o) => o.key === data.runMid) ?? opts[0];
  const show = (mps: number) => {
    if (sport.pace) {
      const p = mps > 0 ? formatPace(1000 / mps) : '–';
      return p === '–' ? '-:--' : p;
    }
    return mps > 0 ? fmt(Math.round(mps * 36) / 10) : '0,0';
  };
  const cycle = () => {
    const i = opts.findIndex((o) => o.key === mid.key);
    const next = opts[(i + 1) % opts.length].key;
    update((d) => ({ ...d, runMid: next }));
  };

  return {
    pace: sport.pace,
    time: elapsed,
    dist: formatKm(distance),
    bpm,
    zoneColor: zi >= 0 ? ZONES[zi].color : undefined,
    mid: { key: mid.key, value: show(speeds[mid.key]), label: mid.label, index: opts.indexOf(mid), count: opts.length },
    cycle,
    midOptions: opts,
    /** Sekunden je vollem Kilometer, dazu der laufende Kilometer */
    splits: split.secs,
    current: { sec: partT, m: Math.max(0, partD) },
  };
}

/* ------------------------------------------------------------------ Bausteine */

/** Runder, dunkler Knopf auf der Karte */
export function RoundBtn({ icon, onPress, label, size = 42, active }: { icon: IonName; onPress: () => void; label: string; size?: number; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={6}
      style={{
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(24,24,26,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
      }}
    >
      <Ionicons name={icon} size={size * 0.48} color={active ? K.orange : K.text} />
    </Pressable>
  );
}

/** Die schwebende Werte-Karte: Puls · Titel · Vergrößern, darunter Zeit | Tempo | Distanz */
export function StatCard({
  v, title, titleColor = K.text, paused, pausedText = 'Pausiert', onExpand,
}: {
  v: ReturnType<typeof useRunValues>;
  title: string;
  titleColor?: string;
  paused?: boolean;
  pausedText?: string;
  onExpand: () => void;
}) {
  const fg = paused ? '#000' : K.text;
  return (
    <View style={{ backgroundColor: K.card, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: K.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: paused ? K.yellow : 'transparent' }}>
        <View style={{ width: 76, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ color: fg, fontWeight: '800', fontSize: 15, fontVariant: ['tabular-nums'] }}>{v.bpm ?? '--'}</Text>
          <Ionicons name="heart" size={14} color={paused ? '#000' : v.zoneColor ?? K.red} />
        </View>
        <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 15, color: paused ? '#000' : titleColor }}>
          {paused ? pausedText : title}
        </Text>
        <Pressable onPress={onExpand} hitSlop={10} accessibilityLabel="Werte groß anzeigen" style={{ width: 76, alignItems: 'flex-end' }}>
          <Ionicons name="expand-outline" size={20} color={fg} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 6, paddingTop: 6, paddingBottom: 12 }}>
        <Metric value={clock(v.time)} label="Zeit" />
        <Pressable onPress={v.cycle} accessibilityLabel="Anderen Tempo-Wert anzeigen" style={{ flex: 1.5 }}>
          <Metric value={v.mid.value} label={v.mid.label} />
          <Dots n={v.mid.count} i={v.mid.index} />
        </Pressable>
        <Metric value={v.dist} label="Distanz (km)" />
      </View>
    </View>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={{ color: K.text, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={{ color: K.muted, fontSize: 11, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </View>
  );
}

function Dots({ n, i }: { n: number; i: number }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: 4 }}>
      {Array.from({ length: n }, (_, k) => (
        <View key={k} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: k === i ? K.text : '#4A4A4E' }} />
      ))}
    </View>
  );
}

/** Orange Pause-Taste bzw. „Fortsetzen“ + „Fertig“ (wie Strava) */
export function RunControls({ paused, onPause, onResume, onFinish }: { paused: boolean; onPause: () => void; onResume: () => void; onFinish: () => void }) {
  if (!paused) {
    return <Pill title="Pause" icon="pause" onPress={onPause} />;
  }
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Pill title="Fortsetzen" icon="play" onPress={onResume} style={{ flex: 1 }} />
      <Pill title="Fertig" icon="flag" onPress={onFinish} light style={{ flex: 1 }} />
    </View>
  );
}

export function Pill({ title, icon, onPress, light, outline, style }: { title: string; icon?: IonName; onPress: () => void; light?: boolean; outline?: boolean; style?: object }) {
  const fg = light ? '#000' : outline ? K.red : '#fff';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
          backgroundColor: light ? '#fff' : outline ? 'transparent' : K.orange,
          borderWidth: outline ? 1.5 : 0, borderColor: K.red, opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={20} color={fg} />}
      <Text style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

/** Dunkles Blatt von unten mit Griff, Titel und X */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  if (!open) return null;
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 60 }}>
      <Pressable onPress={onClose} accessibilityLabel="Schließen" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', backgroundColor: K.sheet, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingBottom: insets.bottom + 8 }}>
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: '#48484A' }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 }}>
          <Text style={{ flex: 1, color: K.text, fontSize: 18, fontWeight: '700' }}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Schließen" style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: K.raised, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={K.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>{children}</ScrollView>
      </View>
    </View>
  );
}

/** Zeile in einer dunklen Liste (Icon · Titel · Wert · Pfeil) */
export function DarkRow({ icon, title, sub, value, onPress, right }: { icon: IonName; title: string; sub?: string; value?: string; onPress?: () => void; right?: ReactNode }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: K.line }}>
      <Ionicons name={icon} size={22} color={K.text} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: K.text, fontSize: 15 }}>{title}</Text>
        {sub ? <Text style={{ color: K.muted, fontSize: 12 }} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {value ? <Text style={{ color: K.muted, fontSize: 13, maxWidth: 140 }} numberOfLines={1}>{value}</Text> : null}
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={K.muted} /> : null)}
    </Pressable>
  );
}

export function DarkChip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: active ? K.orange : K.raised }}
    >
      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ Blätter */

/** „Kartentypen“: Standard, Satellit, Hybrid mit kleinem Vorschaubild */
export function LayersSheet({ open, onClose, here }: { open: boolean; onClose: () => void; here?: { lat: number; lon: number } }) {
  const { data, update } = useStore();
  return (
    <Sheet open={open} onClose={onClose} title="Kartentypen">
      <View style={{ flexDirection: 'row', gap: 16 }}>
        {(Object.keys(LAYERS) as MapLayer[]).map((k) => {
          const on = (data.mapLayer ?? 'karte') === k;
          return (
            <Pressable key={k} onPress={() => update((d) => ({ ...d, mapLayer: k }))} style={{ alignItems: 'center', gap: 6 }} accessibilityState={{ selected: on }}>
              <View style={{ width: 72, height: 72, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: on ? K.orange : 'transparent', backgroundColor: K.raised }}>
                {layerPreview(k, here).map((u) => (
                  <Image key={u} source={{ uri: u }} style={{ position: 'absolute', left: -40, top: -40, width: 152, height: 152 }} />
                ))}
              </View>
              <Text style={{ color: on ? K.orange : K.text, fontSize: 13, fontWeight: on ? '700' : '400' }}>{LAYERS[k].label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

/** „Einstellungen“ als Raster wie bei Strava: Audio-Hinweise, Auto-Pause, Pulszone, Pulsgurt, Routenwarnung */
export function SettingsSheet({ open, onClose, onSensor, onRoute, hasRoute }: { open: boolean; onClose: () => void; onSensor: () => void; onRoute?: () => void; hasRoute: boolean }) {
  const { data, update } = useStore();
  const sensors = useSensors();
  const s = data.runSettings;
  const set = (patch: Partial<RunSettings>) => update((d) => ({ ...d, runSettings: { ...d.runSettings, ...patch } }));
  const tiles: { icon: IonName; title: string; status: string; on: boolean; onPress?: () => void }[] = [
    { icon: 'volume-high-outline', title: 'Audio-Hinweise', status: s.kmAnnounce ? 'Ein: jeder km' : 'Aus', on: s.kmAnnounce, onPress: () => set({ kmAnnounce: !s.kmAnnounce }) },
    { icon: 'pause-circle-outline', title: 'Auto-Pause', status: s.autoPause ? 'Ein' : 'Aus', on: s.autoPause, onPress: () => set({ autoPause: !s.autoPause }) },
    { icon: 'pulse-outline', title: 'Pulszonen-Hinweis', status: s.zoneAlert ? `Ein: Zone ${s.targetZone + 1}` : 'Aus', on: s.zoneAlert, onPress: () => set({ zoneAlert: !s.zoneAlert }) },
    {
      icon: 'heart-outline', title: 'Herzfrequenzsensor',
      status: sensors.status === 'connected' ? `Verbunden: ${sensors.bpm ?? '–'}` : 'Nicht verbunden',
      on: sensors.status === 'connected', onPress: onSensor,
    },
    { icon: 'notifications-outline', title: 'Routenwarnungen', status: hasRoute ? 'Ein' : 'Ohne Route aus', on: hasRoute, onPress: onRoute },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Einstellungen">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 22 }}>
        {tiles.map((t) => (
          <Pressable key={t.title} onPress={t.onPress} disabled={!t.onPress} style={{ width: '50%', alignItems: 'center', gap: 6 }} accessibilityRole="button">
            <Ionicons name={t.icon} size={34} color={K.text} />
            <Text style={{ color: K.text, fontSize: 14 }}>{t.title}</Text>
            <Text style={{ color: t.on ? K.orange : K.muted, fontSize: 12, fontWeight: t.on ? '700' : '400' }}>{t.status}</Text>
          </Pressable>
        ))}
      </View>
      {s.zoneAlert && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: K.muted, fontSize: 13 }}>Zielzone für den Hinweis</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ZONES.map((z, i) => (
              <DarkChip key={z.name} label={`${i + 1} · ${z.label}`} active={s.targetZone === i} onPress={() => set({ targetZone: i })} />
            ))}
          </View>
        </View>
      )}
      <Text style={{ color: K.muted, fontSize: 12 }}>
        Tippe auf ein Symbol zum Ein- und Ausschalten. Ansagen kommen über den Lautsprecher oder deine Kopfhörer.
      </Text>
    </Sheet>
  );
}

/** „Herzfrequenzsensor“: Pulsgurt verbinden/trennen, Testmodus */
export function SensorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSensors();
  return (
    <Sheet open={open} onClose={onClose} title="Herzfrequenzsensor">
      <Text style={{ color: K.muted, fontSize: 12, fontWeight: '700' }}>DEINE SENSOREN</Text>
      {s.status === 'connected' ? (
        <DarkRow icon="heart" title={s.deviceName ?? 'Pulsgurt'} sub={`Verbunden · ${s.bpm ?? '–'} bpm`} right={<Text onPress={s.disconnect} style={{ color: K.orange, fontWeight: '700' }}>Trennen</Text>} />
      ) : (
        <DarkRow
          icon="bluetooth"
          title={s.status === 'connecting' ? 'Verbinde …' : 'Pulsgurt verbinden'}
          sub={s.support.ok ? 'Gurt anlegen, dann hier tippen' : s.support.reason}
          onPress={s.support.ok && s.status !== 'connecting' ? s.connect : undefined}
        />
      )}
      {s.error ? <Text style={{ color: K.red, fontSize: 13 }}>{s.error}</Text> : null}
      <Text style={{ color: K.muted, fontSize: 12 }}>
        Amazfit Helio Strap: Puls-Übertragung in der Zepp-App einschalten. Garmin-Uhr: „Herzfrequenz übertragen“ einschalten.
      </Text>
      <DarkRow icon="flask-outline" title="Testmodus" sub="Puls und GPS simulieren, ohne Gurt ausprobieren" right={<Switch value={s.demo} onValueChange={s.setDemo} />} />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ Große Ansicht */

/** Kilometer-Balken: schneller = höher, der laufende Kilometer blau */
export function SplitBars({ v }: { v: ReturnType<typeof useRunValues> }) {
  const items = [...v.splits.map((sec) => ({ sec, m: 1000, cur: false })), { sec: v.current.sec, m: v.current.m, cur: true }].slice(-6);
  while (items.length < 3) items.push({ sec: 0, m: 0, cur: false });
  const speed = (x: { sec: number; m: number }) => (x.sec > 0 && x.m >= 30 ? x.m / x.sec : 0);
  const max = Math.max(...items.map(speed), 0.0001);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 86 }}>
        {items.map((x, i) => {
          const sp = speed(x);
          const h = sp ? 16 + (sp / max) * 60 : 14;
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              {sp > 0 && (
                <Text style={{ color: K.muted, fontSize: 10, fontVariant: ['tabular-nums'] }}>
                  {v.pace ? formatPace(1000 / sp) : fmt(Math.round(sp * 36) / 10)}
                </Text>
              )}
              <View style={{ alignSelf: 'stretch', height: h, borderRadius: 3, backgroundColor: x.cur ? K.blue : '#3A3A3C' }} />
              {x.cur && <View style={{ alignSelf: 'stretch', height: 3, backgroundColor: K.orange, borderRadius: 2 }} />}
            </View>
          );
        })}
      </View>
      <Text style={{ color: K.muted, fontSize: 13, textAlign: 'center' }}>Zwischenzeiten (km)</Text>
    </View>
  );
}

/** Schwarze Vollbild-Ansicht mit großen Zahlen (Vergrößern-Knopf auf der Werte-Karte) */
export function ExpandedStats({ v, onCollapse, onLock, children }: { v: ReturnType<typeof useRunValues>; onCollapse: () => void; onLock?: () => void; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 40, backgroundColor: '#121212', paddingTop: insets.top + 12, paddingBottom: insets.bottom + 14, paddingHorizontal: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 44 }}>{onLock && <RoundBtn icon="lock-closed" label="Bildschirm sperren" onPress={onLock} size={38} />}</View>
        <Text style={{ flex: 1, textAlign: 'center', color: K.text, fontSize: 30, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{clock(v.time, true)}</Text>
        <Pressable onPress={onCollapse} hitSlop={12} accessibilityLabel="Zurück zur Karte" style={{ width: 44, alignItems: 'flex-end' }}>
          <Ionicons name="contract-outline" size={24} color={K.text} />
        </Pressable>
      </View>
      <View style={{ flex: 1, justifyContent: 'space-evenly' }}>
        <Pressable onPress={v.cycle} accessibilityLabel="Anderen Tempo-Wert anzeigen" style={{ alignItems: 'center' }}>
          <Text style={{ color: K.text, fontSize: 96, fontWeight: '800', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>{v.mid.value}</Text>
          <Text style={{ color: K.muted, fontSize: 15 }}>{v.mid.label}</Text>
          <Dots n={v.mid.count} i={v.mid.index} />
        </Pressable>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: K.text, fontSize: 58, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{v.dist}</Text>
            <Text style={{ color: K.muted, fontSize: 15 }}>Distanz (km)</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: K.text, fontSize: 58, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{v.bpm ?? '--'}</Text>
            <Ionicons name="heart" size={20} color={v.zoneColor ?? K.red} />
          </View>
        </View>
        <SplitBars v={v} />
      </View>
      {children}
    </View>
  );
}
