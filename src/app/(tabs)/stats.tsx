import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BodyFigure, Fills } from '@/components/BodyFigure';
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
  ProgressBar,
  Screen,
  SectionTitle,
  Segmented,
  StatTile,
  styles,
} from '@/components/ui';
import { activeSeconds, effectiveProfile, trackDistance, trainingLoad } from '@/lib/analysis';
import { dateKey, fmt, formatDay, formatShort, weekStart } from '@/lib/format';
import { findExercise, MUSCLE_GROUPS, Region } from '@/lib/exerciseLibrary';
import { currentVo2, fitnessAge } from '@/lib/fitness';
import { SPORTS } from '@/lib/sports';
import { useStore } from '@/lib/store';
import { countedSets, exerciseHistory, useFinishedWorkouts } from '@/lib/workouts';

export default function StatsScreen() {
  const { data, update } = useStore();
  const [tab, setTab] = useState<'ueberblick' | 'ausdauer' | 'kraft' | 'koerper'>('ueberblick');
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
  const exerciseHistory_ = strength
    .map((w) => {
      const sets = countedSets(w.exercises.find((e) => e.name === exercise)?.sets ?? []);
      return { date: dateKey(new Date(w.startedAt)), max: Math.max(0, ...sets.map((s) => s.weight)), sets };
    })
    .filter((h) => h.sets.length > 0)
    .slice(0, 10)
    .reverse();
  const best = Math.max(0, ...exerciseHistory_.map((h) => h.max));

  // --- Volumen pro Muskelgruppe (letzte 7 Tage) ---
  const weekAgo = Date.now() - 7 * 86400000;
  const groupSets: Record<string, number> = {};
  const regionSets: Partial<Record<Region, number>> = {};
  strength.filter((w) => Date.parse(w.startedAt) > weekAgo).forEach((w) =>
    w.exercises.forEach((e) => {
      const n = countedSets(e.sets).length;
      const ex = findExercise(e.name);
      if (!ex || !n) return;
      groupSets[ex.group] = (groupSets[ex.group] ?? 0) + n;
      ex.regions.forEach((r) => (regionSets[r] = (regionSets[r] ?? 0) + n));
      ex.regions2.forEach((r) => (regionSets[r] = (regionSets[r] ?? 0) + n / 2));
    }),
  );
  const fills: Fills = {};
  (Object.keys(regionSets) as Region[]).forEach((r) => {
    const v = regionSets[r] ?? 0;
    fills[r] = v >= 10 ? colors.success : v >= 4 ? colors.primary : colors.border;
  });
  const top1rm = exerciseNames
    .map((n) => ({ n, h: exerciseHistory(data.workouts, n) }))
    .filter((x) => x.h.length)
    .map((x) => ({ n: x.n, best: Math.max(...x.h.map((s) => s.best1rm)), last: x.h[0].best1rm }))
    .sort((a, b) => b.best - a.best)
    .slice(0, 8);
  const vo2 = currentVo2(data.workouts, profile);
  const fAge = vo2 ? fitnessAge(vo2, profile) : null;

  return (
    <Screen>
      <Segmented
        options={[{ value: 'ueberblick', label: 'Überblick' }, { value: 'ausdauer', label: 'Ausdauer' }, { value: 'kraft', label: 'Kraft' }, { value: 'koerper', label: 'Körper' }]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'ueberblick' && (
        <>
          <Pressable onPress={() => router.push('/year')}>
            <View style={{ backgroundColor: '#1E1B4B', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: 28 }}>🎉</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>Jahresrückblick {new Date().getFullYear()}</Text>
                <Text style={{ color: '#A5B4FC', fontSize: 13 }}>Deine Zahlen, Highlights und Bestzeiten</Text>
              </View>
              <Text style={{ color: '#A5B4FC', fontSize: 20 }}>›</Text>
            </View>
          </Pressable>
          <View style={styles.row}>
            <Button title="Monatsbericht" icon="document-text-outline" variant="secondary" onPress={() => router.push('/month')} style={{ flex: 1 }} />
            <Button title="Alle Trainings" icon="time-outline" variant="secondary" onPress={() => router.push('/history')} style={{ flex: 1 }} />
          </View>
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
        </>
      )}

      {tab === 'ausdauer' && (
        <>
          {fAge !== null && (
            <Card>
              <Text style={styles.muted}>Fitnessalter</Text>
              <Text style={{ fontSize: 40, fontWeight: '800', color: fAge < data.profile.age ? colors.success : colors.text }}>
                {fAge} <Text style={[styles.muted, { fontSize: 16 }]}>Jahre</Text>
              </Text>
              <Text style={styles.text}>
                {fAge < data.profile.age
                  ? `Deine Ausdauer entspricht der eines ${data.profile.age - fAge} Jahre jüngeren Menschen.`
                  : fAge === data.profile.age
                    ? 'Deine Ausdauer entspricht genau deinem Alter.'
                    : `Deine Ausdauer liegt etwa ${fAge - data.profile.age} Jahre über deinem echten Alter. Regelmäßige lockere Läufe senken das Fitnessalter am schnellsten.`}
              </Text>
              <Text style={[styles.muted, { fontSize: 12 }]}>Aus deiner geschätzten VO2max ({fmt(vo2!)}) im Vergleich mit Durchschnittswerten (HUNT-Studie, NTNU). Grobe Schätzung.</Text>
            </Card>
          )}
          <FormCard workouts={workouts} profile={profile} />
          <Vo2Card workouts={workouts} profile={profile} />
          <RecordsCard workouts={workouts} />
          <View style={styles.row}>
            <Button title="Heatmap" icon="flame-outline" variant="secondary" onPress={() => router.push('/heatmap')} style={{ flex: 1 }} />
            <Button title="Routen" icon="git-branch-outline" variant="secondary" onPress={() => router.push('/routes')} style={{ flex: 1 }} />
          </View>
        </>
      )}

      {tab === 'kraft' && (
        <>
          <SectionTitle>Sätze pro Muskelgruppe (7 Tage)</SectionTitle>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>
              <BodyFigure fills={fills} side="vorne" height={150} />
              <BodyFigure fills={fills} side="hinten" height={150} />
            </View>
            {MUSCLE_GROUPS.map((g) => (
              <View key={g} style={{ gap: 3 }}>
                <View style={[styles.row, { justifyContent: 'space-between' }]}>
                  <Text style={styles.text}>{g}</Text>
                  <Text style={[styles.muted, { fontWeight: '600' }]}>{groupSets[g] ?? 0} Sätze</Text>
                </View>
                <ProgressBar value={groupSets[g] ?? 0} max={20} color={(groupSets[g] ?? 0) >= 10 ? colors.success : colors.primary} />
              </View>
            ))}
            <Text style={[styles.muted, { fontSize: 12 }]}>Für Muskelaufbau gelten etwa 10 bis 20 harte Sätze pro Muskelgruppe und Woche als guter Bereich. Grün = im Bereich.</Text>
          </Card>
          {top1rm.length > 0 && (
            <>
              <SectionTitle>Geschätztes Maximum (1RM)</SectionTitle>
              <Card>
                {top1rm.map((x) => (
                  <View key={x.n} style={styles.row}>
                    <Text style={[styles.text, { flex: 1 }]} onPress={() => router.push(`/exercise/${encodeURIComponent(x.n)}`)}>{x.n}</Text>
                    <Text style={[styles.text, { fontWeight: '700' }]}>{fmt(Math.round(x.best))} kg</Text>
                    <Text style={[styles.muted, { width: 90, textAlign: 'right', fontSize: 12 }]}>{x.last >= x.best ? '🏆 zuletzt' : `zuletzt ${fmt(Math.round(x.last))}`}</Text>
                  </View>
                ))}
                <Text style={[styles.muted, { fontSize: 12 }]}>Berechnet aus Gewicht und Wiederholungen (Epley-Formel). Du musst dafür nie 1 Wiederholung maximal heben.</Text>
              </Card>
            </>
          )}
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
              <BarChart data={exerciseHistory_.map((h) => ({ label: formatShort(h.date), value: h.max }))} />
              <Button
                title={`${exercise}: Verlauf & Bestwerte`}
                icon="stats-chart-outline"
                variant="secondary"
                small
                onPress={() => router.push(`/exercise/${encodeURIComponent(exercise)}`)}
              />
            </Card>
          )}
        </>
      )}

      {tab === 'koerper' && (
        <>
          <Card>
            <Text style={styles.h2}>Gewicht heute</Text>
            <View style={styles.row}>
              <NumberField value={weightInput} onChange={setWeightInput} placeholder="kg" style={{ flex: 1 }} />
              <Button title={todayWeight ? 'Aktualisieren' : 'Speichern'} icon="save-outline" small onPress={saveWeight} disabled={weightInput <= 0} />
            </View>
            {weights.length > 0 && (
              <>
                <BarChart zeroBased={false} color={colors.success} data={weights.slice(-10).map((w) => ({ label: formatShort(w.date), value: w.kg }))} />
                {weights.slice(-3).reverse().map((w) => (
                  <View key={w.date} style={styles.row}>
                    <Text style={[styles.text, { flex: 1 }]}>{formatDay(w.date)}</Text>
                    <Text style={[styles.text, { fontWeight: '600' }]}>{fmt(w.kg)} kg</Text>
                    <IconButton icon="close" size={18} onPress={() => update((d) => ({ ...d, bodyWeights: d.bodyWeights.filter((x) => x.date !== w.date) }))} />
                  </View>
                ))}
              </>
            )}
          </Card>
          <Button title="Gewicht und Maße im Verlauf" icon="body-outline" variant="secondary" onPress={() => router.push('/body')} />
          {data.cycle.enabled && <Button title="Zyklus" icon="water-outline" variant="secondary" onPress={() => router.push('/cycle')} />}
        </>
      )}
    </Screen>
  );
}
