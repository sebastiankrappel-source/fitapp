import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { FormCard, MotivationCard, RecordsCard, Vo2Card } from '@/components/Progress';
import {
  BarChart,
  Button,
  Card,
  Chip,
  colors,
  EmptyState,
  IconButton,
  NumberField,
  Screen,
  SectionTitle,
  StatTile,
  styles,
} from '@/components/ui';
import { activeSeconds, effectiveProfile, trackDistance, trainingLoad } from '@/lib/analysis';
import { dateKey, fmt, formatDay, formatShort, weekStart } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { useStore } from '@/lib/store';
import { countedSets, useFinishedWorkouts } from '@/lib/workouts';

export default function StatsScreen() {
  const { data, update } = useStore();
  const workouts = useFinishedWorkouts(data.workouts); // neueste zuerst
  const profile = useMemo(() => effectiveProfile(data), [data.profile, data.bodyWeights]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Wochenübersicht (letzte 8 Wochen) ---
  const thisWeek = weekStart(new Date());
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - (7 - i) * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const inWeek = workouts.filter((w) => {
      const t = new Date(w.startedAt);
      return t >= start && t < end;
    });
    return {
      label: formatShort(dateKey(start)),
      count: inWeek.length,
      minutes: Math.round(inWeek.reduce((s, w) => s + activeSeconds(w), 0) / 60),
      km: inWeek.filter((w) => w.type === 'run').reduce((s, w) => s + trackDistance(w.track), 0) / 1000,
      load: inWeek.reduce((s, w) => s + (w.hr.length ? trainingLoad(w.hr, profile) : 0), 0),
    };
  });
  const current = weeks[weeks.length - 1];
  const totalRunKm = workouts.filter((w) => w.type === 'run').reduce((s, w) => s + trackDistance(w.track), 0) / 1000;

  // --- Körpergewicht ---
  const today = dateKey();
  const weights = [...data.bodyWeights].sort((a, b) => a.date.localeCompare(b.date));
  const todayWeight = weights.find((w) => w.date === today)?.kg ?? 0;
  const [weightInput, setWeightInput] = useState(todayWeight || weights[weights.length - 1]?.kg || 0);

  const saveWeight = () => {
    if (weightInput <= 0) return;
    update((d) => ({
      ...d,
      bodyWeights: [...d.bodyWeights.filter((w) => w.date !== today), { date: today, kg: weightInput }],
    }));
  };

  // --- Kraft-Fortschritt ---
  const strength = workouts.filter((w) => SPORTS[w.type].sets);
  const exerciseNames = [...new Set(strength.flatMap((w) => w.exercises.map((e) => e.name)))];
  const [selected, setSelected] = useState<string | null>(null);
  const exercise = selected && exerciseNames.includes(selected) ? selected : exerciseNames[0];
  const exerciseHistory = strength
    .map((w) => {
      const sets = countedSets(w.exercises.find((e) => e.name === exercise)?.sets ?? []);
      return { date: dateKey(new Date(w.startedAt)), max: Math.max(0, ...sets.map((s) => s.weight)), sets };
    })
    .filter((h) => h.sets.length > 0)
    .slice(0, 10)
    .reverse();
  const best = Math.max(0, ...exerciseHistory.map((h) => h.max));

  return (
    <Screen>
      <Button title="Alle Trainings ansehen" icon="time-outline" variant="secondary" onPress={() => router.push('/history')} />
      <Text style={styles.muted}>Diese Woche</Text>
      <View style={styles.tileGrid}>
        <StatTile label="Trainings" value={String(current.count)} color={colors.primary} />
        <StatTile label="Trainingszeit" value={String(current.minutes)} unit="min" color={colors.primary} />
        <StatTile label="Gelaufen" value={fmt(current.km)} unit="km" color={SPORTS.run.color} />
        <StatTile label="Belastung" value={String(current.load)} color={colors.danger} />
        <StatTile label="Trainings gesamt" value={String(workouts.length)} />
        <StatTile label="Lauf-km gesamt" value={fmt(totalRunKm)} />
      </View>

      <MotivationCard data={data} workouts={workouts} />
      <FormCard workouts={workouts} profile={profile} />
      <Vo2Card workouts={workouts} profile={profile} />
      <RecordsCard workouts={workouts} />
      <Button title="Karte mit allen Strecken" icon="map-outline" variant="secondary" onPress={() => router.push('/heatmap')} />

      <SectionTitle>Letzte 8 Wochen</SectionTitle>
      <Card>
        <Text style={styles.muted}>Trainingszeit (Minuten)</Text>
        <BarChart data={weeks.map((w) => ({ label: w.label, value: w.minutes }))} height={90} />
        <Text style={styles.muted}>Laufen (km)</Text>
        <BarChart data={weeks.map((w) => ({ label: w.label, value: w.km }))} color={SPORTS.run.color} height={90} />
        <Text style={styles.muted}>Trainingsbelastung (aus dem Puls)</Text>
        <BarChart data={weeks.map((w) => ({ label: w.label, value: w.load }))} color={colors.danger} height={90} />
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Tipp: Steigere die Belastung von Woche zu Woche um höchstens ca. 10 %, um Verletzungen zu vermeiden.
        </Text>
      </Card>

      <SectionTitle>Körpergewicht</SectionTitle>
      <Card>
        <View style={styles.row}>
          <NumberField value={weightInput} onChange={setWeightInput} placeholder="kg" style={{ flex: 1 }} />
          <Button
            title={todayWeight ? 'Aktualisieren' : 'Heute speichern'}
            icon="save-outline"
            small
            onPress={saveWeight}
            disabled={weightInput <= 0}
          />
        </View>
        {weights.length === 0 ? (
          <Text style={styles.muted}>Trage dein Gewicht regelmäßig ein, um den Verlauf zu sehen.</Text>
        ) : (
          <>
            <BarChart
              zeroBased={false}
              color={colors.success}
              data={weights.slice(-10).map((w) => ({ label: formatShort(w.date), value: w.kg }))}
            />
            {weights
              .slice(-3)
              .reverse()
              .map((w) => (
                <View key={w.date} style={styles.row}>
                  <Text style={[styles.text, { flex: 1 }]}>{formatDay(w.date)}</Text>
                  <Text style={[styles.text, { fontWeight: '600' }]}>{fmt(w.kg)} kg</Text>
                  <IconButton
                    icon="close"
                    size={18}
                    onPress={() =>
                      update((d) => ({ ...d, bodyWeights: d.bodyWeights.filter((x) => x.date !== w.date) }))
                    }
                  />
                </View>
              ))}
          </>
        )}
      </Card>

      <SectionTitle>Kraft-Fortschritt</SectionTitle>
      {exerciseNames.length === 0 ? (
        <EmptyState icon="trending-up-outline" text="Schließe ein Krafttraining ab, um hier deinen Fortschritt zu sehen." />
      ) : (
        <Card>
          <View style={styles.chipWrap}>
            {exerciseNames.map((n) => (
              <Chip key={n} label={n} active={n === exercise} onPress={() => setSelected(n)} />
            ))}
          </View>
          <Text style={styles.muted}>
            Höchstes Gewicht pro Training · Bestwert: <Text style={{ fontWeight: '700' }}>{fmt(best)} kg</Text>
          </Text>
          <BarChart data={exerciseHistory.map((h) => ({ label: formatShort(h.date), value: h.max }))} />
          <Button
            title={`${exercise}: Verlauf & Bestwerte`}
            icon="stats-chart-outline"
            variant="secondary"
            small
            onPress={() => router.push(`/exercise/${encodeURIComponent(exercise)}`)}
          />
        </Card>
      )}
    </Screen>
  );
}
