// Bausteine für Startseite und Detailseiten: Kreise, Wertezeilen, Wochenbalken, Tage blättern.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { addDays, dateKey, parseKey } from '@/lib/format';
import { useCountUp } from './motion';
import { colors, styles } from './ui';

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export function dayTitle(date: string) {
  const d = parseKey(date);
  const t = dateKey();
  const rel = date === t ? 'Heute' : date === addDays(t, -1) ? 'Gestern' : WD[d.getDay()];
  return `${rel} · ${d.getDate()}. ${MON[d.getMonth()]}`;
}
export const weekdayShort = (date: string) => WD[parseKey(date).getDay()];

/** Kreis mit Wert in der Mitte. fraction 0–1, optional ein heller Zielbogen. */
export function Ring({ fraction, color, size = 100, stroke = 9, target, children, track = colors.border }: {
  fraction: number;
  color: string;
  size?: number;
  stroke?: number;
  target?: number;
  children?: ReactNode;
  track?: string;
}) {
  const r = 50 - stroke / 2 - 1;
  const c = 2 * Math.PI * r;
  const f = useCountUp(Math.max(0, Math.min(1, fraction)), 800);
  return (
    <View style={{ width: size, height: size }}>
      <Svg viewBox="0 0 100 100" width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={50} cy={50} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {target !== undefined && (
          <Circle cx={50} cy={50} r={r} stroke={color} strokeOpacity={0.25} strokeWidth={stroke} fill="none" strokeDasharray={`${Math.min(1, target) * c} ${c}`} />
        )}
        {f > 0 && <Circle cx={50} cy={50} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${f * c} ${c}`} />}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

/** ‹ Heute · 3. Dez › */
export function DayPager({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const today = dateKey();
  const canNext = date < today;
  const btn = (icon: 'chevron-back' | 'chevron-forward', on: boolean, d: string, label: string) => (
    <Pressable
      onPress={() => on && onChange(d)}
      accessibilityLabel={label}
      hitSlop={8}
      style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.seg, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.35 }}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={[styles.row, { justifyContent: 'center', gap: 14 }]}>
      {btn('chevron-back', true, addDays(date, -1), 'Vortag')}
      <Pressable onPress={() => onChange(today)}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, minWidth: 150, textAlign: 'center' }}>{dayTitle(date)}</Text>
      </Pressable>
      {btn('chevron-forward', canNext, addDays(date, 1), 'Nächster Tag')}
    </View>
  );
}

/** Zeile: Bezeichnung, Wert, Vergleich */
export function ValueRow({ label, value, sub, onPress, last, bar, barColor }: {
  label: string;
  value: string;
  sub?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  /** 0–1 */
  bar?: number;
  barColor?: string;
}) {
  const body = (
    <View style={[styles.row, { paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border, gap: 10 }]}>
      <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
      {bar !== undefined && (
        <View style={{ width: 60, height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' }}>
          <View style={{ width: `${Math.max(0, Math.min(1, bar)) * 100}%`, height: '100%', backgroundColor: barColor ?? colors.primary }} />
        </View>
      )}
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
      {sub !== undefined && <View style={{ minWidth: 58, alignItems: 'flex-end' }}>{typeof sub === 'string' ? <Text style={[styles.muted, { fontSize: 12 }]}>{sub}</Text> : sub}</View>}
      {onPress && <Ionicons name="chevron-forward" size={16} color={colors.muted} />}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

/** ▲ 4 % / ▼ 2 im Vergleich zum Schnitt, grün wenn besser */
export function Delta({ now, avg, better, unit = '%' }: { now: number | null; avg: number | null; better: boolean | null; unit?: '%' | 'abs' }) {
  if (now === null || avg === null || !avg) return <Text style={[styles.muted, { fontSize: 12 }]}> </Text>;
  const diff = now - avg;
  const pct = (diff / Math.abs(avg)) * 100;
  if (Math.abs(pct) < 1.5) return <Text style={[styles.muted, { fontSize: 12, fontWeight: '600' }]}>=</Text>;
  const up = diff > 0;
  const good = better === null ? null : up === better;
  const color = good === null ? colors.muted : good ? colors.success : colors.danger;
  const txt = unit === '%' ? `${Math.round(Math.abs(pct))} %` : `${Math.round(Math.abs(diff))}`;
  return <Text style={{ fontSize: 12, fontWeight: '700', color }}>{up ? '▲' : '▼'} {txt}</Text>;
}

/** Balken für 7 Tage mit Werten darüber */
export function WeekBars({ items, height = 80, color, labels = true }: {
  items: { date: string; v: number | null; color?: string; label?: string }[];
  height?: number;
  color: string;
  labels?: boolean;
}) {
  const max = Math.max(1, ...items.map((i) => i.v ?? 0));
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: height + 16 }}>
        {items.map((it) => (
          <View key={it.date} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 2 }}>
            {labels && <Text style={{ fontSize: 10, color: colors.muted }} numberOfLines={1}>{it.label ?? (it.v !== null ? String(Math.round(it.v * 10) / 10).replace('.', ',') : '')}</Text>}
            <View style={{ width: '100%', height: it.v ? Math.max(3, (it.v / max) * height) : 3, borderRadius: 4, backgroundColor: it.v ? it.color ?? color : colors.border }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {items.map((it) => (
          <Text key={it.date} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: it.date === dateKey() ? colors.text : colors.muted, fontWeight: it.date === dateKey() ? '700' : '400' }}>
            {weekdayShort(it.date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function SecLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Text style={[styles.label, { textTransform: 'uppercase' }]}>{children}</Text>
      {right}
    </View>
  );
}

/** Kopfzeile einer Detailseite mit ⓘ */
export function InfoBox({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable onPress={() => setOpen(!open)} style={{ gap: 6 }}>
      <View style={styles.row}>
        <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
        <Text style={[styles.text, { fontWeight: '700', flex: 1 }]}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
      </View>
      {open && <Text style={[styles.text, { lineHeight: 21, color: colors.muted }]}>{text}</Text>}
    </Pressable>
  );
}

/** Lange Listen: zuerst nur die ersten n, Rest über „Mehr anzeigen“ */
export function ShowMore<T>({ items, first = 6, render }: { items: T[]; first?: number; render: (item: T, i: number) => ReactNode }) {
  // Lange Listen schrittweise zeigen (z. B. 15, 35, 55 …), damit nichts auf einmal gezeichnet werden muss
  const [count, setCount] = useState(first);
  const step = Math.max(first, 20);
  const all = count >= items.length;
  const shown = items.slice(0, count);
  return (
    <>
      {shown.map(render)}
      {items.length > first && (
        <Pressable onPress={() => setCount(all ? first : count + step)} style={[styles.row, { justifyContent: 'center', paddingVertical: 8 }]}>
          <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 15 }}>{all ? 'Weniger anzeigen' : `Mehr anzeigen (${items.length - count} weitere)`}</Text>
          <Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
        </Pressable>
      )}
    </>
  );
}

export const goTrend = (id: string, date?: string) => router.push(`/trend/${id}${date ? `?date=${date}` : ''}`);

/** Schieberegler 0–1 zum Ziehen (Wiedergabe, Zuschneiden) */
export function Scrubber({ value, onChange, color = colors.primary, from }: { value: number; onChange: (v: number) => void; color?: string; from?: number }) {
  const w = useRef(0);
  const x0 = useRef(0);
  const cb = useRef(onChange);
  cb.current = onChange;
  const pr = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        x0.current = e.nativeEvent.locationX;
        if (w.current) cb.current(Math.max(0, Math.min(1, x0.current / w.current)));
      },
      onPanResponderMove: (_, g) => w.current && cb.current(Math.max(0, Math.min(1, (x0.current + g.dx) / w.current))),
    }),
  ).current;
  return (
    <View onLayout={(e) => (w.current = e.nativeEvent.layout.width)} style={{ height: 32, justifyContent: 'center' }} {...pr.panHandlers}>
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: colors.border }}>
        <View style={{ position: 'absolute', left: `${(from ?? 0) * 100}%`, width: `${Math.max(0, value - (from ?? 0)) * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: `${value * 100}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', borderWidth: 3, borderColor: color }} />
    </View>
  );
}
