import { router, Stack, useLocalSearchParams } from 'expo-router';
import { VoiceInput } from '@/components/Mic';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BodyFigure, muscleFills } from '@/components/BodyFigure';
import { ExerciseAnimation, ExerciseThumb } from '@/components/ExerciseDemo';
import { BarChart, Card, colors, EmptyState, Input, Screen, Segmented, StatTile, styles } from '@/components/ui';
import { alternativesFor, findExercise } from '@/lib/exerciseLibrary';
import { dateKey, fmt, formatDay, formatShort } from '@/lib/format';
import { useStore } from '@/lib/store';
import { exerciseHistory, personalBests } from '@/lib/workouts';

type Tab = 'muskeln' | 'ausfuehrung' | 'verlauf';

/** Übung: Animation, Muskeln, Ausführung, eigener Verlauf und Alternativen. */
export default function ExerciseScreen() {
  const { name: raw } = useLocalSearchParams<{ name: string }>();
  const name = decodeURIComponent(raw ?? '');
  const { data, update } = useStore();
  const ex = findExercise(name);
  const [tab, setTab] = useState<Tab>('muskeln');

  const history = exerciseHistory(data.workouts, name);
  const pb = personalBests(data.workouts, name);
  const bodyweight = pb.topWeight === 0;
  const chart = history.slice(0, 10).reverse();

  return (
    <>
      <Stack.Screen options={{ title: ex?.name ?? name }} />
      <Screen>
        <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
          <ExerciseAnimation name={name} />
          {ex && (
            <Text style={[styles.muted, { padding: 12, fontSize: 13 }]}>
              {ex.gear} · {ex.group}
            </Text>
          )}
        </Card>

        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'muskeln', label: 'Muskeln' },
            { value: 'ausfuehrung', label: 'Ausführung' },
            { value: 'verlauf', label: 'Mein Verlauf' },
          ]}
        />

        {tab === 'muskeln' &&
          (ex ? (
            <>
              <Card style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>
                <BodyFigure fills={muscleFills(ex.regions, ex.regions2)} side="vorne" />
                <BodyFigure fills={muscleFills(ex.regions, ex.regions2)} side="hinten" />
              </Card>
              <Text style={styles.h2}>Hauptmuskeln</Text>
              <View style={styles.chipWrap}>
                {ex.primary.map((m) => (
                  <Text key={m} style={[pill, { backgroundColor: colors.hi, color: '#fff' }]}>{m}</Text>
                ))}
              </View>
              {ex.secondary.length > 0 && (
                <>
                  <Text style={styles.h2}>Hilfsmuskeln</Text>
                  <View style={styles.chipWrap}>
                    {ex.secondary.map((m) => (
                      <Text key={m} style={[pill, { backgroundColor: colors.hi2Soft, color: colors.text }]}>{m}</Text>
                    ))}
                  </View>
                </>
              )}
              <Text style={[styles.h2, { marginTop: 4 }]}>Alternativen</Text>
              {alternativesFor(ex, data.equipment).map((a) => (
                <Pressable
                  key={a.name}
                  onPress={() => router.push(`/exercise/${encodeURIComponent(a.name)}`)}
                  style={({ pressed }) => [styles.row, { gap: 12, opacity: pressed ? 0.6 : 1 }]}
                >
                  <ExerciseThumb name={a.name} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.text, { fontWeight: '600' }]}>{a.name}</Text>
                    <Text style={[styles.muted, { fontSize: 13 }]}>{a.gear}</Text>
                  </View>
                </Pressable>
              ))}
            </>
          ) : (
            <EmptyState icon="body-outline" text="Für eigene Übungen gibt es noch keine Muskel-Angaben." />
          ))}

        {tab === 'ausfuehrung' &&
          (ex ? (
            <Card>
              {ex.steps.map((s, i) => (
                <View key={i} style={[styles.row, { alignItems: 'flex-start', gap: 12 }]}>
                  <Text style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, color: colors.primaryText, textAlign: 'center', lineHeight: 26, fontWeight: '700' }}>
                    {i + 1}
                  </Text>
                  <Text style={[styles.text, { flex: 1, lineHeight: 22 }]}>{s}</Text>
                </View>
              ))}
            </Card>
          ) : (
            <EmptyState icon="document-text-outline" text="Für eigene Übungen gibt es noch keine Anleitung." />
          ))}

        {tab === 'verlauf' && (
          <>
            {history.length === 0 ? (
              <EmptyState icon="barbell-outline" text="Diese Übung hast du noch in keinem abgeschlossenen Training gemacht." />
            ) : (
              <>
                <View style={styles.tileGrid}>
                  {bodyweight ? (
                    <StatTile label="Meiste Wiederholungen" value={String(pb.maxReps)} color={colors.hi} />
                  ) : (
                    <>
                      <StatTile label="Schwerstes Gewicht" value={fmt(pb.topWeight)} unit="kg" color={colors.hi} />
                      <StatTile label="Geschätztes Maximum" value={fmt(pb.best1rm)} unit="kg" color={colors.primary} />
                    </>
                  )}
                  <StatTile label="Trainings" value={String(history.length)} />
                </View>
                <Card>
                  <Text style={styles.muted}>
                    {bodyweight ? 'Meiste Wiederholungen pro Training' : 'Geschätztes Maximum (1 Wdh.) pro Training, in kg'}
                  </Text>
                  <BarChart
                    zeroBased={false}
                    data={chart.map((h) => ({
                      label: formatShort(dateKey(new Date(h.date))),
                      value: bodyweight ? Math.max(...h.sets.map((s) => s.reps)) : Math.round(h.best1rm * 10) / 10,
                    }))}
                  />
                </Card>
                {history.map((h) => (
                  <Pressable key={h.workoutId} onPress={() => router.push(`/workout/${h.workoutId}`)}>
                    <Card style={{ gap: 4 }}>
                      <View style={styles.row}>
                        <Text style={[styles.text, { flex: 1, fontWeight: '600' }]}>{formatDay(dateKey(new Date(h.date)))}</Text>
                        {!bodyweight && <Text style={styles.muted}>Volumen {fmt(h.volume)} kg</Text>}
                      </View>
                      <Text style={styles.muted}>{h.sets.map((s) => `${s.reps}×${fmt(s.weight)} kg`).join(' · ')}</Text>
                    </Card>
                  </Pressable>
                ))}
              </>
            )}
            <Card>
              <Text style={styles.h2}>Notiz</Text>
              <VoiceInput
                value={data.exerciseNotes[name] ?? ''}
                onChangeText={(t) => update((d) => ({ ...d, exerciseNotes: { ...d.exerciseNotes, [name]: t } }))}
                placeholder="z. B. Sitzhöhe 4, Rückenlehne Stufe 2"
                multiline
              />
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}

const pill = { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' as const, fontSize: 14, fontWeight: '600' as const };
