import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { SensorCard } from '@/components/SensorCard';
import { Button, Card, Chip, colors, Screen, SectionTitle, styles } from '@/components/ui';
import { effectiveProfile } from '@/lib/analysis';
import { fitnessCurve } from '@/lib/fitness';
import { dateKey, formatShort } from '@/lib/format';
import { baselineCount, cleanRr, recoveryLabel, recoveryScore, restingHr, rmssd } from '@/lib/recovery';
import { useSensors } from '@/lib/sensors';
import { RecoveryEntry, useStore } from '@/lib/store';

const DURATION = 150; // Sekunden, die ersten 30 s werden verworfen
const SETTLE = 30;

/** Erholungsmessung am Morgen mit dem Pulsgurt */
export default function RecoveryScreen() {
  const { data, update } = useStore();
  const sensors = useSensors();
  const [startAt, setStartAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [sleep, setSleep] = useState<1 | 2 | 3 | undefined>();
  const [error, setError] = useState<string>();
  const rr = useRef<number[]>([]);
  const today = dateKey();
  const entry = data.recovery.find((e) => e.date === today);
  const history = data.recovery.filter((e) => e.date !== today);

  useEffect(() => {
    if (startAt === null) return;
    const off = sensors.onRr((vals) => {
      if (Date.now() - startAt > SETTLE * 1000) rr.current.push(...vals);
    });
    const id = setInterval(() => {
      if (Date.now() - startAt < DURATION * 1000) return tick((n) => n + 1);
      clearInterval(id);
      finish();
    }, 500);
    return () => {
      off();
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt]);

  const finish = () => {
    setStartAt(null);
    const clean = cleanRr(rr.current);
    const hrv = rmssd(clean);
    const rhr = restingHr(clean);
    if (hrv === null || rhr === null) {
      setError(
        'Dein Gurt hat keine Herzschlag-Abstände gesendet. Nicht jeder Gurt kann das (Polar H9/H10, Garmin HRM und die meisten Brustgurte können es, Uhren meist nicht). Den Ruhepuls kannst du trotzdem im Profil eintragen.',
      );
      return;
    }
    const e: RecoveryEntry = {
      date: today,
      rhr,
      hrv: Math.round(hrv),
      sleep,
      score: recoveryScore(hrv, rhr, sleep, history),
    };
    update((d) => ({ ...d, recovery: [...d.recovery.filter((x) => x.date !== today), e].sort((a, b) => a.date.localeCompare(b.date)) }));
  };

  const begin = () => {
    rr.current = [];
    setError(undefined);
    setStartAt(Date.now());
  };

  const left = startAt === null ? 0 : Math.max(0, Math.ceil(DURATION - (Date.now() - startAt) / 1000));
  const form = fitnessCurve(data.workouts, effectiveProfile(data), 14);
  const last14 = data.recovery.slice(-14);

  return (
    <Screen>
      {entry && startAt === null && <ResultCard e={entry} history={history} form={form.form} />}

      {startAt !== null ? (
        <Card>
          <Text style={styles.h2}>Messung läuft</Text>
          <Text style={{ fontSize: 56, fontWeight: '800', textAlign: 'center', color: colors.text, fontVariant: ['tabular-nums'] }}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </Text>
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            {left > DURATION - SETTLE ? 'Ruhig werden …' : `Messe … ${sensors.bpm ?? '–'} bpm`}
          </Text>
          <Text style={[styles.muted, { textAlign: 'center' }]}>Liegen bleiben, ruhig atmen, nicht reden.</Text>
          <Button title="Abbrechen" variant="ghost" small onPress={() => setStartAt(null)} />
        </Card>
      ) : (
        <Card>
          <Text style={styles.h2}>{entry ? 'Neu messen' : 'Erholung messen'}</Text>
          <Text style={styles.muted}>
            Am besten direkt nach dem Aufwachen, noch im Liegen. Gurt anlegen, verbinden, dann 2½ Minuten ruhig liegen.
          </Text>
          <Text style={[styles.text, { fontWeight: '600' }]}>Wie hast du geschlafen?</Text>
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            <Chip label="Schlecht" active={sleep === 1} onPress={() => setSleep(1)} />
            <Chip label="Mittel" active={sleep === 2} onPress={() => setSleep(2)} />
            <Chip label="Gut" active={sleep === 3} onPress={() => setSleep(3)} />
          </View>
          <Button title="Messung starten" icon="heart-outline" onPress={begin} disabled={sensors.status !== 'connected'} />
          {sensors.status !== 'connected' && <Text style={styles.muted}>Verbinde zuerst deinen Pulsgurt.</Text>}
          {error && <Text style={[styles.muted, { color: colors.danger }]}>{error}</Text>}
        </Card>
      )}
      {sensors.status !== 'connected' && startAt === null && <SensorCard compact />}

      {last14.length > 1 && (
        <>
          <SectionTitle>Verlauf</SectionTitle>
          <Card>
            <Text style={styles.tileLabel}>HRV (ms)</Text>
            <LineChart points={last14.map((e, i) => ({ x: i, y: e.hrv }))} color="#7C3AED" height={110} formatX={(i) => formatShort(last14[Math.round(i)]?.date ?? today)} />
            <Text style={styles.tileLabel}>Ruhepuls (bpm)</Text>
            <LineChart points={last14.map((e, i) => ({ x: i, y: e.rhr }))} color={colors.danger} height={110} formatX={(i) => formatShort(last14[Math.round(i)]?.date ?? today)} />
          </Card>
        </>
      )}

      <Text style={[styles.muted, { fontSize: 12 }]}>
        So funktioniert es: Die App misst die Abstände zwischen deinen Herzschlägen. Schwanken sie stark (hohe HRV), ist dein
        Nervensystem entspannt und erholt. Verglichen wird immer mit deinen eigenen letzten Messungen, nicht mit anderen.
      </Text>
    </Screen>
  );
}

function ResultCard({ e, history, form }: { e: RecoveryEntry; history: RecoveryEntry[]; form: number }) {
  const l = recoveryLabel(e.score);
  const b = baselineCount(history);
  let tip = l.tip;
  if (e.score !== null && e.score >= 67 && form < -20) tip += ' Achtung: Deine Trainingsbelastung der letzten Tage ist hoch, übertreib es trotzdem nicht.';
  return (
    <Card>
      <Text style={styles.h2}>Erholung heute</Text>
      <View style={[styles.row, { alignItems: 'center', gap: 16 }]}>
        <View
          style={{
            width: 96, height: 96, borderRadius: 48, borderWidth: 8, borderColor: l.color,
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 30, fontWeight: '800', color: l.color }}>{e.score ?? '–'}</Text>
          {e.score !== null && <Text style={[styles.muted, { fontSize: 11 }]}>%</Text>}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.text, { fontWeight: '700', color: l.color }]}>{l.text}</Text>
          <Text style={styles.text}>HRV {e.hrv} ms · Ruhepuls {e.rhr} bpm</Text>
          {e.score === null && <Text style={styles.muted}>Messung {b.have + 1} von {b.need + 1}, danach gibt es eine Bewertung.</Text>}
        </View>
      </View>
      <Text style={styles.text}>{tip}</Text>
    </Card>
  );
}
