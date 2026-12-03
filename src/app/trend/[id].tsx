import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { LineChart } from '@/components/charts';
import { InfoBox } from '@/components/Daily';
import { Card, colors, Screen, Segmented, styles } from '@/components/ui';
import { metricById, metricPeriod, METRICS } from '@/lib/daily';
import { addDays, dateKey, formatShort, parseKey } from '@/lib/format';
import { useStore } from '@/lib/store';

type Range = 'w' | 'm' | 'h';
const DAYS: Record<Range, number> = { w: 7, m: 30, h: 182 };
const PREV: Record<Range, string> = { w: 'zur Vorwoche', m: 'zum Vormonat', h: 'zum halben Jahr davor' };

/** Trendansicht für einen Wert: Woche / Monat / 6 Monate, Durchschnitt, Vergleich, normaler Bereich */
export default function TrendScreen() {
  const { data } = useStore();
  const { id, date: dParam } = useLocalSearchParams<{ id: string; date?: string }>();
  const m = metricById(id) ?? METRICS[0];
  const [range, setRange] = useState<Range>('m');
  const [end, setEnd] = useState(dParam ?? dateKey());
  const days = DAYS[range];
  const p = useMemo(() => metricPeriod(m, data, end, days), [m, data, end, days]);

  // 6 Monate: Wochenwerte statt Tageswerte
  const pts = useMemo(() => {
    const raw = p.cur.map((x) => ({ x: parseKey(x.date).getTime(), y: x.v }));
    if (range !== 'h') return raw;
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < raw.length; ) {
      const wk = raw.filter((r) => r.x >= raw[i].x && r.x < raw[i].x + 7 * 86400000);
      out.push({ x: wk[0].x, y: wk.reduce((s, r) => s + r.y, 0) / wk.length });
      i += wk.length;
    }
    return out;
  }, [p, range]);

  const show = (v: number | null) => (v === null ? '–' : m.show(v));
  const diff = p.avg !== null && p.prevAvg ? ((p.avg - p.prevAvg) / Math.abs(p.prevAvg)) * 100 : null;
  const good = diff === null || m.better === null || Math.abs(diff) < 1.5 ? null : (diff > 0) === m.better;
  const from = addDays(end, -days + 1);
  const label = range === 'h' ? 'im Schnitt pro Tag' : 'Durchschnitt';
  const sentence =
    p.avg === null
      ? 'In diesem Zeitraum gibt es keine Werte.'
      : `Dein ${m.label === 'Schlaf' ? 'Schlaf' : m.label} lag ${range === 'w' ? 'in dieser Woche' : range === 'm' ? 'in diesen 30 Tagen' : 'in diesem halben Jahr'} im Schnitt bei ${show(p.avg)}` +
        (p.prevAvg !== null && diff !== null
          ? Math.abs(diff) < 1.5
            ? `, genauso wie davor (${show(p.prevAvg)}).`
            : `, ${diff > 0 ? 'höher' : 'niedriger'} als davor (${show(p.prevAvg)}).` +
              (good === true ? ' Das ist eine gute Entwicklung.' : good === false ? ' Behalte das im Auge.' : '')
          : '.');

  return (
    <Screen>
      <Stack.Screen options={{ title: m.label }} />
      <Segmented options={[{ value: 'w', label: 'Woche' }, { value: 'm', label: 'Monat' }, { value: 'h', label: '6 Monate' }]} value={range} onChange={setRange} />
      <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'flex-end' }]}>
        <View>
          <Text style={styles.muted}>{label}</Text>
          <Text style={{ fontSize: 36, fontWeight: '800', color: colors.text }}>{show(p.avg)}</Text>
        </View>
        {diff !== null && (
          <View style={{ backgroundColor: good === false ? colors.dangerSoft : good ? colors.successSoft : colors.seg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: good === false ? colors.danger : good ? colors.success : colors.muted }}>
              {Math.abs(diff) < 1.5 ? '=' : diff > 0 ? '▲' : '▼'} {Math.round(Math.abs(diff))} % {PREV[range]}
            </Text>
          </View>
        )}
      </View>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Pressable onPress={() => setEnd(addDays(end, -days))} hitSlop={10} accessibilityLabel="Früher"><Ionicons name="chevron-back" size={22} color={colors.primary} /></Pressable>
        <Text style={[styles.text, { fontWeight: '600' }]}>{formatShort(from)} bis {formatShort(end)}</Text>
        <Pressable onPress={() => end < dateKey() && setEnd(addDays(end, days) > dateKey() ? dateKey() : addDays(end, days))} hitSlop={10} accessibilityLabel="Später">
          <Ionicons name="chevron-forward" size={22} color={end < dateKey() ? colors.primary : colors.border} />
        </Pressable>
      </View>
      <Card>
        {pts.length > 1 ? (
          <LineChart
            points={pts}
            color={colors.primary}
            height={190}
            formatX={(x) => formatShort(dateKey(new Date(x)))}
            formatY={(v) => (m.id === 'sleep' ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}` : String(Math.round(v)))}
            bands={p.low !== null && p.high !== null && p.high > p.low ? [{ from: p.low, to: p.high, color: colors.primary }] : []}
            guides={p.avg !== null ? [{ y: p.avg, color: colors.muted }] : []}
            xRange={[parseKey(from).getTime(), parseKey(end).getTime()]}
          />
        ) : (
          <Text style={styles.muted}>Zu wenige Werte für ein Diagramm.</Text>
        )}
        {p.low !== null && p.high !== null && (
          <Text style={[styles.muted, { fontSize: 12 }]}>Hinterlegt: dein normaler Bereich ({show(p.low)} bis {show(p.high)}) · gestrichelt: Durchschnitt</Text>
        )}
      </Card>
      <Card><Text style={[styles.text, { lineHeight: 21 }]}>{sentence}</Text></Card>
      <Card><InfoBox title={`Was bedeutet „${m.label}“?`} text={m.info} /></Card>
    </Screen>
  );
}
