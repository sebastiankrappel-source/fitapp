import Ionicons from '@expo/vector-icons/Ionicons';
import { VoiceInput } from './Mic';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { fmt } from '@/lib/format';
import { newId, useStore, Workout, WorkoutExercise, WorkoutSet } from '@/lib/store';
import { lastSetsFor, oneRepMax, personalBests, progressionTip } from '@/lib/workouts';
import { ExerciseThumb } from './ExerciseDemo';
import { ExerciseList } from './ExercisePicker';
import { Button, Card, colors, confirmDelete, IconButton, Input, NumberField, styles } from './ui';

/** Übungen, Sätze, Gewichte und Wiederholungen eines Krafttrainings bearbeiten. */
export function StrengthEditor({ workout, onSetDone }: { workout: Workout; onSetDone?: () => void }) {
  const { data, update } = useStore();
  const id = workout.id;
  const [adding, setAdding] = useState(false);

  const setNote = (name: string, note: string) =>
    update((d) => ({ ...d, exerciseNotes: { ...d.exerciseNotes, [name]: note } }));

  const change = (fn: (w: Workout) => Workout) =>
    update((d) => ({ ...d, workouts: d.workouts.map((w) => (w.id === id ? fn(w) : w)) }));

  const changeExercise = (exId: string, fn: (e: WorkoutExercise) => WorkoutExercise) =>
    change((w) => ({ ...w, exercises: w.exercises.map((e) => (e.id === exId ? fn(e) : e)) }));

  const changeSet = (exId: string, setId: string, patch: Partial<WorkoutSet>) =>
    changeExercise(exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));

  const addExercise = (name: string) => {
    const last = lastSetsFor(data.workouts, name, id);
    const sets: WorkoutSet[] = last
      ? last.map((s) => ({ id: newId(), reps: s.reps, weight: s.weight, done: false }))
      : [{ id: newId(), reps: 10, weight: 0, done: false }];
    change((w) => ({ ...w, exercises: [...w.exercises, { id: newId(), name, sets }] }));
  };

  const addSet = (ex: WorkoutExercise) => {
    const prev = ex.sets[ex.sets.length - 1];
    changeExercise(ex.id, (e) => ({
      ...e,
      sets: [...e.sets, { id: newId(), reps: prev?.reps ?? 10, weight: prev?.weight ?? 0, done: false }],
    }));
  };

  return (
    <>
      {workout.exercises.map((ex, exIndex) => {
        const prevLinked = workout.exercises[exIndex - 1]?.linkNext ?? false;
        const inSuperset = ex.linkNext || prevLinked;
        const isLast = exIndex === workout.exercises.length - 1;
        let workNo = 0;
        const last = lastSetsFor(data.workouts, ex.name, workout.id);
        const pb = personalBests(data.workouts, ex.name, workout.id);
        const hadBefore = pb.best1rm > 0 || pb.maxReps > 0;
        const isPr = (s: WorkoutSet) =>
          hadBefore && s.done && s.reps > 0 &&
          (s.weight > 0 ? oneRepMax(s.weight, s.reps) > pb.best1rm : pb.best1rm === 0 && s.reps > pb.maxReps);
        const tip = progressionTip(ex.name, last, ex.sets);
        return (
          <View key={ex.id} style={{ gap: 0 }}>
          <Card style={inSuperset ? { borderLeftWidth: 4, borderLeftColor: colors.primary } : undefined}>
            {inSuperset && (
              <Text style={[styles.tileLabel, { color: colors.primaryText }]}>
                Supersatz {prevLinked ? '· danach Pause' : '· direkt weiter zur nächsten Übung'}
              </Text>
            )}
            <View style={styles.row}>
              <Pressable
                onPress={() => router.push(`/exercise/${encodeURIComponent(ex.name)}`)}
                style={({ pressed }) => [styles.row, { flex: 1, gap: 12, opacity: pressed ? 0.6 : 1 }]}
              >
                <ExerciseThumb name={ex.name} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.h2}>{ex.name}</Text>
                  <Text style={[styles.muted, { fontSize: 13, color: colors.primaryText }]}>Ausführung & Verlauf ansehen</Text>
                </View>
              </Pressable>
              <IconButton
                icon="trash-outline"
                onPress={() =>
                  confirmDelete(`${ex.name} entfernen?`, 'Die Übung und ihre Sätze werden entfernt.', () =>
                    change((w) => ({ ...w, exercises: w.exercises.filter((e) => e.id !== ex.id) })),
                  )
                }
              />
            </View>
            {last && (
              <Text style={styles.muted}>
                Letztes Mal: {last.map((s) => `${s.reps}×${fmt(s.weight)} kg`).join(', ')}
              </Text>
            )}
            <VoiceInput
              value={data.exerciseNotes[ex.name] ?? ''}
              onChangeText={(t) => setNote(ex.name, t)}
              placeholder="Notiz, z. B. Sitzhöhe 4, Griff eng"
              style={{ fontSize: 14, paddingVertical: 7 }}
            />
            {tip && (
              <View style={[styles.row, { backgroundColor: tip.add ? colors.successSoft : colors.warnSoft, borderRadius: 10, padding: 10 }]}>
                <Ionicons name={tip.add ? 'trending-up' : 'pause-circle-outline'} size={20} color={tip.add ? colors.success : colors.warn} />
                <Text style={[styles.text, { flex: 1, fontSize: 14 }]}>{tip.text}</Text>
                {tip.add > 0 && (
                  <Button
                    title={`+${fmt(tip.add)} kg`}
                    small
                    variant="secondary"
                    onPress={() =>
                      changeExercise(ex.id, (e) => ({ ...e, sets: e.sets.map((s) => (s.warmup ? s : { ...s, weight: s.weight + tip.add })) }))
                    }
                  />
                )}
              </View>
            )}

            <View style={[styles.row, { paddingHorizontal: 2 }]}>
              <Text style={[styles.muted, { width: 34 }]}>Satz</Text>
              <Text style={[styles.muted, { flex: 1, textAlign: 'center' }]}>kg</Text>
              <Text style={[styles.muted, { flex: 1, textAlign: 'center' }]}>Wdh.</Text>
              <Text style={[styles.muted, { width: 38, textAlign: 'center', fontSize: 12 }]}>RPE</Text>
              <View style={{ width: 66 }} />
            </View>

            {ex.sets.map((set) => {
              const label = set.warmup ? 'A' : String(++workNo);
              return (
              <View key={set.id} style={[styles.row, set.done && { opacity: 0.6 }]}>
                <Pressable
                  onPress={() => changeSet(ex.id, set.id, { warmup: !set.warmup })}
                  hitSlop={6}
                  style={{
                    width: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: set.warmup ? colors.seg : 'transparent',
                  }}
                >
                  <Text style={[styles.text, { fontWeight: '700', color: isPr(set) ? colors.carbs : set.warmup ? colors.muted : colors.text }]}>
                    {isPr(set) ? '🏆' : label}
                  </Text>
                </Pressable>
                <NumberField
                  value={set.weight}
                  onChange={(weight) => changeSet(ex.id, set.id, { weight })}
                  style={{ flex: 1 }}
                />
                <NumberField
                  value={set.reps}
                  integer
                  onChange={(reps) => changeSet(ex.id, set.id, { reps })}
                  style={{ flex: 1 }}
                />
                <Pressable
                  onPress={() => changeSet(ex.id, set.id, { rpe: set.rpe === undefined ? 7 : set.rpe >= 10 ? undefined : set.rpe + 1 })}
                  accessibilityLabel="Anstrengung"
                  hitSlop={4}
                  style={{ width: 38, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: set.rpe ? (set.rpe >= 9 ? colors.warnSoft : colors.seg) : 'transparent', borderWidth: set.rpe ? 0 : 1, borderColor: colors.border }}
                >
                  <Text style={{ fontWeight: '700', color: set.rpe ? colors.text : colors.muted, fontSize: 13 }}>{set.rpe ?? '–'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    changeSet(ex.id, set.id, { done: !set.done });
                    // Im Supersatz geht es ohne Pause direkt zur nächsten Übung
                    if (!set.done && !ex.linkNext) onSetDone?.();
                  }}
                  hitSlop={6}
                >
                  <Ionicons
                    name={set.done ? 'checkmark-circle' : 'ellipse-outline'}
                    size={30}
                    color={set.done ? colors.success : colors.border}
                  />
                </Pressable>
                <IconButton
                  icon="close"
                  size={20}
                  onPress={() => changeExercise(ex.id, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== set.id) }))}
                />
              </View>
              );
            })}

            {exIndex === 0 && (
              <Text style={[styles.muted, { fontSize: 12 }]}>Tipp: Satznummer antippen macht daraus einen Aufwärmsatz (A). RPE antippen = wie schwer war der Satz (7 = noch 3 Wdh. drin, 10 = nichts mehr drin). Daraus kommt der Vorschlag fürs nächste Mal.</Text>
            )}

            {ex.sets.some(isPr) && (
              <Text style={[styles.text, { color: colors.carbs, fontWeight: '700' }]}>🏆 Neuer Bestwert!</Text>
            )}

            <Button title="Satz hinzufügen" icon="add" variant="ghost" small onPress={() => addSet(ex)} />
          </Card>
          {!isLast && (
            <SupersetLink linked={!!ex.linkNext} onPress={() => changeExercise(ex.id, (e) => ({ ...e, linkNext: !e.linkNext }))} />
          )}
          </View>
        );
      })}

      {adding ? (
        <Card>
          <View style={styles.row}>
            <Text style={[styles.h2, { flex: 1 }]}>Übung hinzufügen</Text>
            <IconButton icon="close" onPress={() => setAdding(false)} />
          </View>
          <ExerciseList
            selected={workout.exercises.map((e) => e.name)}
            onPick={(name) => {
              addExercise(name);
              setAdding(false);
            }}
          />
        </Card>
      ) : (
        <Button title="Übung hinzufügen" icon="add" variant="secondary" onPress={() => setAdding(true)} />
      )}
    </>
  );
}

/** Verbindung zwischen zwei Übungen: antippen = als Supersatz verbinden oder trennen. */
export function SupersetLink({ linked, onPress }: { linked: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: -4,
        paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, opacity: pressed ? 0.6 : 1,
        backgroundColor: linked ? colors.primary : 'transparent',
        borderWidth: 1, borderColor: linked ? colors.primary : colors.border,
      })}
    >
      <Ionicons name={linked ? 'link' : 'link-outline'} size={16} color={linked ? colors.onPrimary : colors.muted} />
      <Text style={{ fontSize: 13, fontWeight: '600', color: linked ? colors.onPrimary : colors.muted }}>
        {linked ? 'Supersatz' : 'Als Supersatz verbinden'}
      </Text>
    </Pressable>
  );
}
