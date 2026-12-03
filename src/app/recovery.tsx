import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { dayTitle, goTrend, InfoBox, Ring, SecLabel, ValueRow, WeekBars } from '@/components/Daily';
import { SensorCard } from '@/components/SensorCard';
import { Button, Card, Chip, colors, Screen, SectionTitle, styles } from '@/components/ui';
import { effectiveProfile } from '@/lib/analysis';
import { fitnessCurve } from '@/lib/fitness';
import { dayStrain, formatHm, metricById, metricCompare, recommendedStrain, recoveryForDay, scoreColor } from '@/lib/daily';
import { addDays, dateKey, fmt } from '@/lib/format';
import { baselineCount, cleanRr, recoveryLabel, recoveryScore, restingHr, rmssd } from '@/lib/recovery';
import { useSensors } from '@/lib/sensors';
import { cycleInfo } from '@/lib/cycle';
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
  const { date: dParam } = useLocalSearchParams<{ date?: string }>();
  const date = dParam ?? today;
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
  const isToday = date === today;

  return (
    <Screen>
      {startAt === null && <Overview date={date} form={form.form} />}

      {!isToday ? null : startAt !== null ? (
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
          <Text style={styles.h2}>{data.recovery.some((e) => e.date === today) ? 'Neu messen' : 'Erholung mit dem Pulsgurt messen'}</Text>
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
      {isToday && sensors.status !== 'connected' && startAt === null && <SensorCard compact />}

      <Card>
        <InfoBox
          title="So funktioniert die Erholung"
          text="Die App vergleicht deine HRV (Abstände zwischen den Herzschlägen) und deinen Ruhepuls mit deinen eigenen letzten 30 Tagen. Höhere HRV und niedrigerer Ruhepuls als sonst heißt: dein Nervensystem ist entspannt und erholt. Die Werte kommen aus der Morgenmessung mit dem Pulsgurt oder, wenn du keine machst, aus Apple Health (Profil › Apple Health importieren). Guter Schlaf hebt die Erholung etwas an."
        />
      </Card>
    </Screen>
  );
}

function Overview({ date, form }: { date: string; form: number }) {
  const { data } = useStore();
  const r = recoveryForDay(data, date);
  const l = recoveryLabel(r?.score ?? null);
  const rec = recommendedStrain(r?.score ?? null);
  const rows = ['hrv', 'rhr', 'sleep'].map((id) => ({ m: metricById(id)!, c: metricCompare(metricById(id)!, data, date) }));
  const yStrain = dayStrain(data, addDays(date, -1));
  const week = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6)).map((d) => {
    const s = recoveryForDay(data, d)?.score ?? null;
    return { date: d, v: s, color: scoreColor(s), label: s !== null ? String(s) : '' };
  });
  const b = baselineCount(history(data, date));
  let tip = l.tip;
  if (r?.score != null && r.score >= 67 && form < -20) tip += ' Deine Belastung der letzten Tage ist aber hoch, übertreib es trotzdem nicht.';
  const cyc = data.cycle.enabled ? cycleInfo(data, date) : null;
  if (cyc) tip += ` Zyklustag ${cyc.day} (${cyc.phase.name}): ${cyc.phase.tip}`;
  return (
    <>
      <Text style={[styles.muted, { textAlign: 'center' }]}>{dayTitle(date)}</Text>
      <View style={{ alignItems: 'center' }}>
        <Ring fraction={(r?.score ?? 0) / 100} color={scoreColor(r?.score ?? null)} size={170} stroke={7}>
          <Text style={{ fontSize: 42, fontWeight: '800', color: colors.text }}>{r?.score != null ? `${r.score} %` : '–'}</Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.6 }}>ERHOLUNG</Text>
        </Ring>
      </View>
      {r ? (
        <>
          <Card style={{ paddingVertical: 2, gap: 0 }}>
            {rows.map(({ m, c }, i) => (
              <ValueRow key={m.id} label={m.label} value={c.now !== null ? m.show(c.now) : '–'} sub={c.avg !== null ? `Ø ${m.id === 'sleep' ? formatHm(c.avg) : Math.round(c.avg)}` : ''} onPress={() => goTrend(m.id, date)} />
            ))}
            <ValueRow label="Belastung am Vortag" value={fmt(yStrain)} onPress={() => goTrend('strain', addDays(date, -1))} last />
          </Card>
          <Text style={[styles.muted, { fontSize: 12, marginTop: -8, paddingLeft: 4 }]}>
            Ø = dein Schnitt der letzten 30 Tage · {r.source === 'messung' ? 'gemessen mit dem Pulsgurt' : 'aus Apple Health'}
          </Text>
          <Card>
            <Text style={[styles.text, { fontWeight: '700', color: l.color }]}>{l.text}</Text>
            <Text style={[styles.text, { lineHeight: 21 }]}>{tip}</Text>
            {r.score === null && <Text style={styles.muted}>Noch {Math.max(1, b.need - b.have)} Messung(en), dann gibt es eine Bewertung.</Text>}
            <View style={[styles.row, { backgroundColor: colors.successSoft, padding: 10, borderRadius: 12, gap: 10 }]}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: colors.success }}>bis {rec.max}</Text>
              <Text style={{ flex: 1, fontSize: 13, color: colors.success }}>empfohlene Belastung (von 21): {rec.text}</Text>
            </View>
          </Card>
        </>
      ) : (
        <Card>
          <Text style={styles.text}>{date === dateKey() ? 'Für heute gibt es noch keine Werte.' : 'Für diesen Tag gibt es keine Werte.'}</Text>
          <Text style={styles.muted}>Miss morgens mit dem Pulsgurt (unten) oder importiere Ruhepuls und HRV aus Apple Health (Profil › Apple Health).</Text>
        </Card>
      )}
      <Card>
        <SecLabel>Letzte 7 Tage</SecLabel>
        <WeekBars items={week} color={colors.success} />
      </Card>
    </>
  );
}

const history = (data: { recovery: RecoveryEntry[] }, date: string) => data.recovery.filter((e) => e.date < date);

