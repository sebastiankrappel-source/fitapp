import { router, useLocalSearchParams } from 'expo-router';
import { VoiceInput } from '@/components/Mic';
import { Fragment, ReactNode, useState } from 'react';
import { Text, View } from 'react-native';

import { ExerciseThumb } from '@/components/ExerciseDemo';
import { ExerciseList } from '@/components/ExercisePicker';
import { SupersetLink } from '@/components/StrengthEditor';
import {
  Button,
  Card,
  colors,
  confirmDelete,
  EmptyState,
  IconButton,
  Input,
  NumberField,
  Screen,
  styles,
} from '@/components/ui';
import { newId, Plan, PlanExercise, useStore } from '@/lib/store';

export default function PlanEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, update } = useStore();
  const plan = data.plans.find((p) => p.id === id);
  const [adding, setAdding] = useState(false);

  if (!plan) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" text="Diesen Plan gibt es nicht mehr." />
      </Screen>
    );
  }

  const change = (fn: (p: Plan) => Plan) =>
    update((d) => ({ ...d, plans: d.plans.map((p) => (p.id === id ? fn(p) : p)) }));

  const changeExercise = (exId: string, patch: Partial<PlanExercise>) =>
    change((p) => ({ ...p, exercises: p.exercises.map((e) => (e.id === exId ? { ...e, ...patch } : e)) }));

  const move = (index: number, dir: -1 | 1) =>
    change((p) => {
      const list = [...p.exercises];
      const target = index + dir;
      if (target < 0 || target >= list.length) return p;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...p, exercises: list };
    });

  const remove = () =>
    confirmDelete('Workout löschen?', `„${plan.name}“ wird gelöscht. Deine Trainings bleiben erhalten.`, () => {
      router.dismissTo('/training');
      update((d) => ({ ...d, plans: d.plans.filter((p) => p.id !== id) }));
    });

  return (
    <Screen>
      <Text style={styles.muted}>Name des Workouts</Text>
      <VoiceInput
        value={plan.name}
        onChangeText={(name) => change((p) => ({ ...p, name }))}
        style={{ fontSize: 20, fontWeight: '700', backgroundColor: colors.card }}
      />

      {plan.exercises.length === 0 && <EmptyState icon="barbell-outline" text="Füge unten Übungen hinzu." />}

      {plan.exercises.map((ex, i) => (
        <Fragment key={ex.id}>
        <Card style={ex.linkNext || plan.exercises[i - 1]?.linkNext ? { borderLeftWidth: 4, borderLeftColor: colors.primary } : undefined}>
          <View style={styles.row}>
            <ExerciseThumb name={ex.name} size={40} />
            <Text style={[styles.h2, { flex: 1 }]}>{ex.name}</Text>
            <IconButton icon="arrow-up" onPress={() => move(i, -1)} />
            <IconButton icon="arrow-down" onPress={() => move(i, 1)} />
            <IconButton
              icon="trash-outline"
              onPress={() => change((p) => ({ ...p, exercises: p.exercises.filter((e) => e.id !== ex.id) }))}
            />
          </View>
          <View style={styles.row}>
            <Field label="Sätze">
              <NumberField value={ex.sets} integer onChange={(sets) => changeExercise(ex.id, { sets })} />
            </Field>
            <Field label="Wdh.">
              <NumberField value={ex.reps} integer onChange={(reps) => changeExercise(ex.id, { reps })} />
            </Field>
            <Field label="Start-kg">
              <NumberField value={ex.weight} onChange={(weight) => changeExercise(ex.id, { weight })} />
            </Field>
            <Field label="Aufw.">
              <NumberField value={ex.warmup ?? 0} integer onChange={(warmup) => changeExercise(ex.id, { warmup })} />
            </Field>
          </View>
        </Card>
        {i < plan.exercises.length - 1 && (
          <SupersetLink linked={!!ex.linkNext} onPress={() => changeExercise(ex.id, { linkNext: !ex.linkNext })} />
        )}
        </Fragment>
      ))}

      {adding ? (
        <Card>
          <View style={styles.row}>
            <Text style={[styles.h2, { flex: 1 }]}>Übungen hinzufügen</Text>
            <Button title="Fertig" small onPress={() => setAdding(false)} />
          </View>
          <Text style={styles.muted}>Tippe auf +, um eine Übung mit 3 × 10 hinzuzufügen. Sätze und Wiederholungen änderst du danach oben.</Text>
          <ExerciseList
            selected={plan.exercises.map((e) => e.name)}
            onPick={(name) =>
              change((p) => ({ ...p, exercises: [...p.exercises, { id: newId(), name, sets: 3, reps: 10, weight: 0 }] }))
            }
          />
        </Card>
      ) : (
        <Button title="Übungen hinzufügen" icon="add" variant="secondary" onPress={() => setAdding(true)} />
      )}

      <Text style={styles.muted}>
        Tipp: „Start-kg“ wird nur beim allerersten Mal verwendet. Danach übernimmt die App dein Gewicht vom letzten
        Training. Aufwärmsätze starten mit etwa halbem Gewicht und zählen nicht für Bestwerte. Mit „Als Supersatz
        verbinden“ machst du zwei Übungen im Wechsel, ohne Pause dazwischen.
      </Text>

      <Button title="Fertig" icon="checkmark" onPress={() => router.back()} />
      <Button title="Workout löschen" icon="trash-outline" variant="danger" onPress={remove} />
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[styles.muted, { textAlign: 'center' }]}>{label}</Text>
      {children}
    </View>
  );
}
