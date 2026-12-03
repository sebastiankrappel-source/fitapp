import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { BodyFigure, muscleFills } from '@/components/BodyFigure';
import { ExerciseThumb } from '@/components/ExerciseDemo';
import { Button, Card, colors, EmptyState, Screen, styles } from '@/components/ui';
import { findExercise, Region } from '@/lib/exerciseLibrary';
import { fmt } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { useStore } from '@/lib/store';
import { lastSetsFor } from '@/lib/workouts';

/** Workout-Vorschau: Übungen ansehen, dann bewusst starten. */
export default function PlanPreviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useStore();
  const rec = useRecorder();
  const plan = data.plans.find((p) => p.id === id);

  if (!plan) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" text="Dieses Workout gibt es nicht mehr." />
      </Screen>
    );
  }

  const totalSets = plan.exercises.reduce((s, e) => s + e.sets, 0);
  const minutes = Math.round(totalSets * 2.5 + plan.exercises.length * 2);
  const regions = new Set<Region>();
  const regions2 = new Set<Region>();
  plan.exercises.forEach((e) => {
    const lib = findExercise(e.name);
    lib?.regions.forEach((r) => regions.add(r));
    lib?.regions2.forEach((r) => regions2.add(r));
  });
  const fills = muscleFills([...regions], [...regions2].filter((r) => !regions.has(r)));

  const start = () => {
    if (rec.active) return router.push('/record');
    rec.start('strength', plan);
    router.replace('/record');
  };

  return (
    <>
      <Stack.Screen options={{ title: plan.name }} />
      <Screen>
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={[styles.h2, { fontSize: 22 }]}>{plan.name}</Text>
            <View style={styles.chipWrap}>
              <Text style={pill}>{plan.exercises.length} {plan.exercises.length === 1 ? 'Übung' : 'Übungen'}</Text>
              <Text style={pill}>{totalSets} Sätze</Text>
              <Text style={pill}>ca. {minutes} min</Text>
            </View>
          </View>
          <BodyFigure fills={fills} side="vorne" height={110} />
          <BodyFigure fills={fills} side="hinten" height={110} />
        </Card>

        {plan.exercises.length === 0 && <EmptyState icon="barbell-outline" text="Noch keine Übungen. Tippe auf „Bearbeiten“." />}

        {plan.exercises.map((e, i) => {
          const superset = e.linkNext || plan.exercises[i - 1]?.linkNext;
          const last = lastSetsFor(data.workouts, e.name);
          const lastText = last ? `Letztes Mal ${fmt(Math.max(...last.map((s) => s.weight)))} kg` : 'Noch nicht gemacht';
          return (
            <Pressable key={e.id} onPress={() => router.push(`/exercise/${encodeURIComponent(e.name)}`)}>
              {({ pressed }) => (
                <View style={[styles.row, { gap: 12, paddingVertical: 4, opacity: pressed ? 0.6 : 1 }, superset && { borderLeftWidth: 3, borderLeftColor: colors.primary, paddingLeft: 8 }]}>
                  <ExerciseThumb name={e.name} size={54} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.text, { fontWeight: '600' }]}>{e.name}</Text>
                    <Text style={[styles.muted, { fontSize: 13 }]}>
                      {e.warmup ? `${e.warmup} Aufw. + ` : ''}{e.sets} × {e.reps} · {lastText}
                      {superset ? ' · Supersatz' : ''}
                    </Text>
                  </View>
                </View>
              )}
            </Pressable>
          );
        })}

        <Button title={rec.active ? 'Zum laufenden Training' : 'Training starten'} icon="play" onPress={start} disabled={plan.exercises.length === 0} />
        <Button title="Bearbeiten" icon="create-outline" variant="secondary" onPress={() => router.push(`/plan/edit/${plan.id}`)} />
      </Screen>
    </>
  );
}

const pill = {
  paddingHorizontal: 10,
  paddingVertical: 4,
  borderRadius: 999,
  overflow: 'hidden' as const,
  backgroundColor: colors.primarySoft,
  color: colors.primaryText,
  fontSize: 13,
  fontWeight: '600' as const,
};
