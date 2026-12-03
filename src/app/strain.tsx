import { router, useLocalSearchParams } from 'expo-router';
import { overtraining } from '@/lib/overtraining';
import { Pressable, Text, View } from 'react-native';

import { dayTitle, goTrend, InfoBox, Ring, SecLabel, ValueRow, WeekBars } from '@/components/Daily';
import { Card, colors, Screen, styles } from '@/components/ui';
import { activeSeconds } from '@/lib/analysis';
import { dayStrain, metricById, metricSeries, recommendedStrain, recoveryForDay, strainParts, workoutsOn, workoutStrain } from '@/lib/daily';
import { addDays, dateKey, fmt, formatDuration } from '@/lib/format';
import { useStore } from '@/lib/store';

const avgOf = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export default function StrainScreen() {
  const { data } = useStore();
  const { date: dParam } = useLocalSearchParams<{ date?: string }>();
  const date = dParam ?? dateKey();
  const strain = dayStrain(data, date);
  const rec = recommendedStrain(recoveryForDay(data, date)?.score ?? null);
  const parts = strainParts(data, date);
  const prev = Array.from({ length: 30 }, (_, i) => strainParts(data, addDays(date, -1 - i)));
  const ø = (f: (p: typeof parts) => number) => avgOf(prev.map(f));
  const ws = workoutsOn(data, date);
  const week = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6)).map((d) => ({ date: d, v: dayStrain(data, d) || null }));
  const hmin = (s: number) => {
    const m = Math.round(s / 60);
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  };
  const isToday = date === dateKey();
  const text =
    strain >= rec.max
      ? `Du hast die empfohlene Belastung von ${rec.max} erreicht. ${isToday ? 'Für heute reicht es, gönn dir Erholung.' : ''}`
      : strain < 4
        ? `${isToday ? 'Bisher ein ruhiger Tag.' : 'Ein ruhiger Tag.'} Bis ${rec.max} wäre gut machbar gewesen${isToday ? ', z. B. 45 Minuten locker laufen' : ''}.`
        : `Noch Luft bis ${rec.max}. ${isToday ? 'Ein weiteres lockeres Training passt noch.' : ''}`;
  return (
    <Screen>
      <Text style={[styles.muted, { textAlign: 'center' }]}>{dayTitle(date)}</Text>
      <View style={{ alignItems: 'center' }}>
        <Ring fraction={strain / 21} target={rec.max / 21} color={colors.strain} size={170} stroke={7}>
          <Text style={{ fontSize: 42, fontWeight: '800', color: colors.text }}>{fmt(strain)}</Text>
          <Text style={styles.muted}>von 21 · Ziel bis {rec.max}</Text>
        </Ring>
      </View>
      <Card style={{ paddingVertical: 2, gap: 0 }}>
        <ValueRow label="Pulszonen 1 bis 3" value={hmin(parts.z13)} sub={`Ø ${hmin(ø((p) => p.z13))}`} />
        <ValueRow label="Pulszonen 4 und 5" value={hmin(parts.z45)} sub={`Ø ${hmin(ø((p) => p.z45))}`} />
        <ValueRow label="Krafttraining" value={hmin(parts.strength)} sub={`Ø ${hmin(ø((p) => p.strength))}`} />
        <ValueRow label="Schritte" value={fmt(parts.steps)} sub={`Ø ${fmt(Math.round(ø((p) => p.steps)))}`} onPress={() => goTrend('steps', date)} last />
      </Card>
      <Card><Text style={[styles.text, { lineHeight: 21 }]}>{text}</Text></Card>
      {ws.length > 0 && (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {ws.map((w, i) => (
            <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)} style={[styles.row, { paddingVertical: 10, gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }]}>
              <View style={{ width: 52, height: 30, borderRadius: 8, backgroundColor: colors.strain, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>{fmt(workoutStrain(w, data))}</Text>
              </View>
              <Text style={[styles.text, { flex: 1, fontWeight: '600' }]}>{w.name}</Text>
              <Text style={styles.muted}>{formatDuration(activeSeconds(w))}</Text>
            </Pressable>
          ))}
        </Card>
      )}
      <Pressable onPress={() => goTrend('strain', date)}>
        <Card>
          <SecLabel right={<Text style={{ color: colors.primary }}>Trend ›</Text>}>Letzte 7 Tage</SecLabel>
          <WeekBars items={week} color={colors.strain} />
          <Text style={[styles.muted, { fontSize: 12 }]}>Ø 30 Tage: {fmt(avgOf(metricSeries(metricById('strain')!, data, addDays(date, -1), 30).map((x) => x.v)))}</Text>
        </Card>
      </Pressable>
      {(() => {
        const o = overtraining(data, date);
        return (
          <Card>
            <SecLabel>Überlastungs-Check</SecLabel>
            <Text style={[styles.text, { fontWeight: '700', color: o.level === 2 ? colors.danger : o.level === 1 ? colors.warn : colors.success }]}>{o.text}</Text>
            {o.signs.map((s) => <Text key={s} style={styles.text}>⚠ {s}</Text>)}
            {o.ok.map((s) => <Text key={s} style={styles.muted}>✓ {s}</Text>)}
            <Text style={[styles.muted, { fontSize: 12 }]}>Verglichen werden die letzten 7 Tage mit deinen 30 Tagen davor: HRV, Ruhepuls, Belastung, Schlaf und Erholung.</Text>
          </Card>
        );
      })()}
      <Card>
        <InfoBox title="Was ist die Belastung?" text={metricById('strain')!.info + ' Der helle Bogen im Kreis zeigt, wie viel heute zu deiner Erholung passt.'} />
      </Card>
    </Screen>
  );
}
