import { Text, View } from 'react-native';

import { InfoBox, SecLabel } from '@/components/Daily';
import { IntakeCard } from '@/components/Intake';
import { Card, colors, Screen, styles } from '@/components/ui';
import { addDays, dateKey } from '@/lib/format';
import { formatHm } from '@/lib/daily';
import { intakeImpact } from '@/lib/intake';
import { useStore } from '@/lib/store';

/** Koffein und Alkohol erfassen und sehen, wie sie Schlaf und Erholung beeinflussen */
export default function IntakeScreen() {
  const { data } = useStore();
  const today = dateKey();
  const res = intakeImpact(data);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <Screen>
      <IntakeCard date={today} link={false} />
      <Card style={{ gap: 6 }}>
        <SecLabel>Letzte 7 Tage</SecLabel>
        <View style={{ flexDirection: 'row' }}>
          {week.map((d) => {
            const i = data.intake[d];
            return (
              <View key={d} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Text style={[styles.muted, { fontSize: 11 }]}>{['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(d + 'T12:00').getDay()]}</Text>
                <Text style={{ fontSize: 13 }}>{i?.coffee ? `☕${i.coffee}` : '·'}</Text>
                <Text style={{ fontSize: 13 }}>{i?.alcohol ? `🍷${i.alcohol}` : '·'}</Text>
              </View>
            );
          })}
        </View>
      </Card>
      {res.map((c) => (
        <Card key={c.title} style={{ gap: 8 }}>
          <SecLabel>{c.title}</SecLabel>
          <Text style={[styles.text, { fontWeight: c.enough ? '700' : '400', lineHeight: 21 }]}>{c.text}</Text>
          {c.enough && (
            <View style={{ gap: 4 }}>
              {[c.a, c.b].map((g) => (
                <View key={g.label} style={styles.row}>
                  <Text style={[styles.text, { flex: 1 }]}>{g.label} ({g.n}×)</Text>
                  <Text style={[styles.muted, { width: 70, textAlign: 'right' }]}>{g.sleep !== null ? formatHm(g.sleep) : '–'}</Text>
                  <Text style={[styles.muted, { width: 70, textAlign: 'right', color: colors.success }]}>{g.rec !== null ? `${Math.round(g.rec)} %` : '–'}</Text>
                </View>
              ))}
              <Text style={[styles.muted, { fontSize: 11, textAlign: 'right' }]}>Schlaf in der Nacht danach · Erholung am Morgen</Text>
            </View>
          )}
        </Card>
      ))}
      <Card>
        <InfoBox title="Wie wird verglichen?" text="Für jeden Tag mit Eintrag schaut die App auf die Nacht danach (Schlafdauer) und die Erholung am nächsten Morgen. Tage mit und ohne werden verglichen. Das zeigt Zusammenhänge, keine Ursachen. Was du hier zählst, wird auch im Tagebuch (Kaffee, Alkohol) eingetragen." />
      </Card>
    </Screen>
  );
}
