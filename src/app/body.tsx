import { useState } from 'react';
import { toast } from '@/components/feedback';
import { Text, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { SecLabel, ShowMore } from '@/components/Daily';
import { Button, Card, Chip, colors, IconButton, NumberField, Screen, styles } from '@/components/ui';
import { dateKey, fmt, formatDay, formatShort, parseKey } from '@/lib/format';
import { BodyMeasure, useStore } from '@/lib/store';

const FIELDS: { k: keyof Omit<BodyMeasure, 'date'>; label: string; unit: string }[] = [
  { k: 'waist', label: 'Taille', unit: 'cm' },
  { k: 'hip', label: 'Hüfte', unit: 'cm' },
  { k: 'chest', label: 'Brust', unit: 'cm' },
  { k: 'arm', label: 'Oberarm', unit: 'cm' },
  { k: 'thigh', label: 'Oberschenkel', unit: 'cm' },
  { k: 'fat', label: 'Körperfett', unit: '%' },
];

/** Gewicht und Körpermaße mit Verlauf */
export default function BodyScreen() {
  const { data, update } = useStore();
  const today = dateKey();
  const last = data.bodyMeasures[data.bodyMeasures.length - 1];
  const todayW = data.bodyWeights.find((w) => w.date === today)?.kg ?? 0;
  const [kg, setKg] = useState(todayW || data.bodyWeights[data.bodyWeights.length - 1]?.kg || 0);
  const [m, setM] = useState<Partial<BodyMeasure>>(data.bodyMeasures.find((x) => x.date === today) ?? {});
  const [chart, setChart] = useState<'kg' | keyof Omit<BodyMeasure, 'date'>>('kg');
  const [saved, setSaved] = useState(false);

  const save = () => {
    update((d) => {
      const entry: BodyMeasure = { date: today, ...Object.fromEntries(Object.entries(m).filter(([k, v]) => k !== 'date' && v)) };
      const hasM = Object.keys(entry).length > 1;
      return {
        ...d,
        bodyWeights: kg > 0 ? [...d.bodyWeights.filter((w) => w.date !== today), { date: today, kg }].sort((a, b) => a.date.localeCompare(b.date)) : d.bodyWeights,
        bodyMeasures: hasM ? [...d.bodyMeasures.filter((x) => x.date !== today), entry].sort((a, b) => a.date.localeCompare(b.date)) : d.bodyMeasures,
      };
    });
    setSaved(true);
    toast('Gespeichert');
  };

  const series =
    chart === 'kg'
      ? data.bodyWeights.map((w) => ({ x: parseKey(w.date).getTime(), y: w.kg }))
      : data.bodyMeasures.filter((x) => x[chart]).map((x) => ({ x: parseKey(x.date).getTime(), y: x[chart] as number }));
  const delta = series.length > 1 ? series[series.length - 1].y - series[0].y : null;
  const unit = chart === 'kg' ? 'kg' : FIELDS.find((f) => f.k === chart)!.unit;
  const history = [
    ...new Set([...data.bodyWeights.map((w) => w.date), ...data.bodyMeasures.map((x) => x.date)]),
  ].sort().reverse();

  return (
    <Screen>
      <Card>
        <SecLabel>Heute eintragen</SecLabel>
        <View style={styles.row}>
          <Text style={[styles.text, { width: 110 }]}>Gewicht</Text>
          <NumberField value={kg} onChange={(v) => { setKg(v); setSaved(false); }} placeholder="kg" style={{ flex: 1 }} />
          <Text style={[styles.muted, { width: 26 }]}>kg</Text>
        </View>
        {FIELDS.map((f) => (
          <View key={f.k} style={styles.row}>
            <Text style={[styles.text, { width: 110 }]}>{f.label}</Text>
            <NumberField value={(m[f.k] as number) ?? 0} onChange={(v) => { setM({ ...m, [f.k]: v }); setSaved(false); }} placeholder={last?.[f.k] ? fmt(last[f.k] as number) : f.unit} style={{ flex: 1 }} />
            <Text style={[styles.muted, { width: 26 }]}>{f.unit}</Text>
          </View>
        ))}
        <Button title={saved ? 'Gespeichert ✓' : 'Speichern'} onPress={save} />
        <Text style={[styles.muted, { fontSize: 12 }]}>Tipp: Maße immer zur gleichen Zeit messen, am besten morgens. Das Gewicht kommt auch aus dem Apple-Health-Import.</Text>
      </Card>

      <Card>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          <Chip label="Gewicht" active={chart === 'kg'} onPress={() => setChart('kg')} />
          {FIELDS.filter((f) => data.bodyMeasures.some((x) => x[f.k])).map((f) => (
            <Chip key={f.k} label={f.label} active={chart === f.k} onPress={() => setChart(f.k)} />
          ))}
        </View>
        {series.length > 1 ? (
          <>
            <LineChart points={series} color={colors.success} height={160} formatX={(x) => formatShort(dateKey(new Date(x)))} formatY={(v) => fmt(Math.round(v * 10) / 10)} />
            {delta !== null && (
              <Text style={styles.text}>
                Seit {formatShort(dateKey(new Date(series[0].x)))}: <Text style={{ fontWeight: '700' }}>{delta > 0 ? '+' : ''}{fmt(Math.round(delta * 10) / 10)} {unit}</Text>
              </Text>
            )}
          </>
        ) : (
          <Text style={styles.muted}>Ab zwei Einträgen siehst du hier den Verlauf.</Text>
        )}
      </Card>

      {history.length > 0 && (
        <Card style={{ gap: 6 }}>
          <SecLabel>Einträge</SecLabel>
          <ShowMore
            items={history}
            first={8}
            render={(d) => {
              const w = data.bodyWeights.find((x) => x.date === d);
              const bm = data.bodyMeasures.find((x) => x.date === d);
              const parts = [w ? `${fmt(w.kg)} kg` : '', ...FIELDS.filter((f) => bm?.[f.k]).map((f) => `${f.label} ${fmt(bm![f.k] as number)}`)].filter(Boolean);
              return (
                <View key={d} style={styles.row}>
                  <Text style={[styles.text, { width: 120 }]}>{formatDay(d)}</Text>
                  <Text style={[styles.muted, { flex: 1 }]}>{parts.join(' · ')}</Text>
                  <IconButton icon="close" size={16} onPress={() => update((x) => ({ ...x, bodyWeights: x.bodyWeights.filter((y) => y.date !== d), bodyMeasures: x.bodyMeasures.filter((y) => y.date !== d) }))} />
                </View>
              );
            }}
          />
        </Card>
      )}
    </Screen>
  );
}
