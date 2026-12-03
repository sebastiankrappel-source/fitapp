import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { dayEnergy, energyTrend } from '@/lib/energy';
import { fmt, formatDay } from '@/lib/format';
import { useStore } from '@/lib/store';
import { Card, colors, styles } from './ui';

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`;

/** Kalorienbilanz eines Tages: gegessen gegen verbraucht, mit Aufschlüsselung und 14-Tage-Trend. */
export function EnergyCard({ date }: { date: string }) {
  const { data } = useStore();
  const [more, setMore] = useState(false);
  const e = dayEnergy(data, date);
  const trend = more ? energyTrend(data) : null;
  const parts = [
    { label: 'Grundumsatz', v: e.bmr, color: colors.base },
    { label: e.hasSteps ? 'Alltag (Schritte)' : 'Alltag (geschätzt)', v: e.everyday, color: colors.primary },
    { label: 'Training', v: e.training, color: colors.danger },
    { label: 'Verdauung', v: e.digestion, color: colors.carbs },
  ];
  const max = Math.max(e.total, e.eaten, 1);
  const bal = e.balance;
  const balColor = Math.abs(bal) < 200 ? colors.success : bal < 0 ? colors.primary : colors.danger;
  const balText = e.eaten === 0
    ? 'Noch nichts gegessen eingetragen.'
    : Math.abs(bal) < 200
      ? 'Ungefähr ausgeglichen. Gewicht hält sich.'
      : bal < 0
        ? `${fmt(-bal)} kcal Defizit${e.isToday ? ' (Stand jetzt, der Tag läuft noch)' : ''}.`
        : `${fmt(bal)} kcal Überschuss.`;
  return (
    <Card style={{ gap: 8 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.h2}>Kalorienbilanz</Text>
        <Text style={{ fontSize: 20, fontWeight: '800', color: balColor, fontVariant: ['tabular-nums'] }}>{signed(bal)} kcal</Text>
      </View>
      <Bar label="Gegessen" value={e.eaten} max={max} segs={[{ v: e.eaten, color: colors.success }]} />
      <Bar label={e.isToday ? 'Verbrauch (ganzer Tag)' : 'Verbrauch'} value={e.total} max={max} segs={parts} />
      <View style={[styles.row, { flexWrap: 'wrap', gap: 10 }]}>
        {parts.map((x) => (
          <View key={x.label} style={[styles.row, { gap: 4 }]}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: x.color }} />
            <Text style={[styles.muted, { fontSize: 12 }]}>{x.label} {fmt(x.v)}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.text, { color: balColor, fontWeight: '600' }]}>{balText}</Text>
      {e.isToday && <Text style={[styles.muted, { fontSize: 12 }]}>Bisher verbraucht: etwa {fmt(e.soFar)} kcal.</Text>}
      <Pressable onPress={() => setMore(!more)}>
        <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>{more ? 'Weniger' : 'Letzte 14 Tage und Erklärung'}</Text>
      </Pressable>
      {trend && (
        <View style={{ gap: 6 }}>
          {trend.days.length === 0 && <Text style={styles.muted}>Noch keine Tage mit eingetragenem Essen.</Text>}
          {trend.days.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', height: 70, gap: 3 }}>
              {trend.days.map((d) => {
                const top = Math.max(300, ...trend.days.map((x) => Math.abs(x.balance)));
                const h = Math.max(2, (Math.abs(d.balance) / top) * 32);
                return (
                  <View key={d.date} style={{ flex: 1, height: 70, justifyContent: 'center' }}>
                    <View style={{ height: 35, justifyContent: 'flex-end' }}>
                      {d.balance > 0 && <View style={{ height: h, backgroundColor: colors.danger, borderRadius: 2 }} />}
                    </View>
                    <View style={{ height: 1, backgroundColor: colors.border }} />
                    <View style={{ height: 34 }}>
                      {d.balance < 0 && <View style={{ height: h, backgroundColor: colors.primary, borderRadius: 2 }} />}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {trend.avg !== null && (
            <Text style={styles.text}>
              Im Schnitt {signed(trend.avg)} kcal pro Tag ({trend.days.length} Tage mit Essen, zuletzt {formatDay(trend.days[trend.days.length - 1].date)}). Das entspricht etwa{' '}
              <Text style={{ fontWeight: '700' }}>{signed(trend.kgPerWeek ?? 0)} kg pro Woche</Text>.
            </Text>
          )}
          <Text style={[styles.muted, { fontSize: 12 }]}>
            Grundumsatz nach Mifflin-St Jeor aus Gewicht, {e.heightGuessed ? 'geschätzter Größe (trag deine Größe im Profil ein)' : 'Größe'}, Alter und Geschlecht. Alltag aus den Schritten, Training mit Puls genauer.
            Das ist eine Schätzung mit etwa ±10 %. Der Trend über mehrere Tage ist aussagekräftiger als ein einzelner Tag. Oben ein Balken = Überschuss, unten = Defizit.
          </Text>
        </View>
      )}
    </Card>
  );
}

function Bar({ label, value, max, segs }: { label: string; value: number; max: number; segs: { v: number; color: string }[] }) {
  return (
    <View style={{ gap: 3 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={[styles.muted, { fontSize: 12 }]}>{label}</Text>
        <Text style={[styles.text, { fontSize: 13, fontWeight: '700' }]}>{fmt(value)} kcal</Text>
      </View>
      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.border }}>
        {segs.map((s, i) => <View key={i} style={{ width: `${(s.v / max) * 100}%`, backgroundColor: s.color }} />)}
      </View>
    </View>
  );
}

/** Eine Zeile für die Heute-Seite */
export function energyLine(data: Parameters<typeof dayEnergy>[0], date: string) {
  const e = dayEnergy(data, date);
  return { text: `Verbrauch ca. ${fmt(e.total)} kcal · Bilanz ${signed(e.balance)} kcal`, e };
}
