import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ExerciseThumb } from '@/components/ExerciseDemo';
import { SportIcon } from '@/components/SportIcon';
import { Button, Card, colors, Screen, SectionTitle, styles } from '@/components/ui';
import { planStatus, RUN_PLANS } from '@/lib/runPlans';
import { formatDuration } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { CATEGORIES, MAIN_CARDIO, MORE_SPORTS, SPORTS } from '@/lib/sports';
import { newId, Plan, SportType, useStore } from '@/lib/store';
import { finishedWorkouts } from '@/lib/workouts';

/** Wie lange ist das letzte Training mit diesem Plan her? */
function lastUsed(planName: string, workouts: ReturnType<typeof finishedWorkouts>) {
  const w = workouts.find((x) => x.name === planName);
  if (!w) return 'noch nicht trainiert';
  const days = Math.floor((Date.now() - new Date(w.startedAt).getTime()) / 86400000);
  return days === 0 ? 'zuletzt heute' : days === 1 ? 'zuletzt gestern' : `zuletzt vor ${days} Tagen`;
}

export default function TrainingScreen() {
  const { data, update } = useStore();
  const rec = useRecorder();
  const done = finishedWorkouts(data.workouts);
  const [allSports, setAllSports] = useState(false);
  // oft genutzte Sportarten zuerst, der Rest über „Alle Sportarten“
  const usedCount = (t: SportType) => done.filter((w) => w.type === t).length;
  const quick = [...MORE_SPORTS].sort((a, b) => usedCount(b) - usedCount(a)).slice(0, 6);

  // Erst die Vorbereitung (GPS, Pulsgurt, Einstellungen), gestartet wird dort mit „Start“
  const startSport = (type: SportType) => {
    if (rec.active) return router.push('/record');
    router.push(`/start/${type}`);
  };

  const createPlan = () => {
    const plan: Plan = { id: newId(), name: 'Neues Workout', exercises: [] };
    update((d) => ({ ...d, plans: [...d.plans, plan] }));
    router.push(`/plan/edit/${plan.id}`);
  };

  return (
    <Screen>
      {rec.active && (
        <Pressable onPress={() => router.push('/record')}>
          <Card style={{ borderColor: SPORTS[rec.active.type].color, borderWidth: 2 }}>
            <View style={styles.row}>
              <SportIcon type={rec.active.type} />
              <View style={{ flex: 1 }}>
                <Text style={styles.h2}>{rec.active.pausedAt ? 'Pausiert' : 'Training läuft'}</Text>
                <Text style={styles.muted}>{rec.active.name}</Text>
              </View>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.text }}>{formatDuration(rec.elapsed)}</Text>
            </View>
            <Button title="Zum Training" icon="play" onPress={() => router.push('/record')} />
          </Card>
        </Pressable>
      )}

      <SectionTitle>Ausdauer</SectionTitle>
      <View style={styles.row}>
        {MAIN_CARDIO.map((type) => (
          <Pressable
            key={type}
            onPress={() => startSport(type)}
            style={({ pressed }) => [styles.card, { flex: 1, gap: 10, opacity: pressed ? 0.7 : 1 }]}
          >
            <SportIcon type={type} size={24} />
            <Text style={styles.h2}>{SPORTS[type].label}</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Outdoor · GPS & Puls</Text>
          </Pressable>
        ))}
      </View>
      <PlanLink />

      <SectionTitle
        right={<Button title="Erstellen" icon="add" variant="secondary" small onPress={createPlan} />}
      >
        Fitnessstudio
      </SectionTitle>
      {data.plans.map((plan) => (
        <Pressable key={plan.id} onPress={() => router.push(`/plan/${plan.id}`)}>
          {({ pressed }) => (
            <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 10, opacity: pressed ? 0.7 : 1 }}>
              <ExerciseThumb name={plan.exercises[0]?.name ?? ''} size={52} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.h2}>{plan.name}</Text>
                <Text style={[styles.muted, { fontSize: 13 }]}>
                  {plan.exercises.length} Übungen · {lastUsed(plan.name, done)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Card>
          )}
        </Pressable>
      ))}
      <Button
        title="Freies Krafttraining ohne Plan"
        icon="barbell-outline"
        variant="ghost"
        onPress={() => {
          if (rec.active) router.push('/record');
          else rec.start('strength'); // öffnet die Aufzeichnung selbst
        }}
      />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/exercises')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="body-outline" size={22} color={colors.primary} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Übungen</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Bibliothek mit Ausführung und Muskeln</Text>
          </Card>
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/generator')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="sparkles-outline" size={22} color={colors.primary} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Workout-Generator</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Ziel, Dauer, Geräte wählen</Text>
          </Card>
        </Pressable>
      </View>

      <Pressable onPress={() => router.push('/calendar')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
          <Ionicons name="calendar-outline" size={24} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.text, { fontWeight: '700' }]}>Trainingskalender</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Woche planen, Einheiten verschieben</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Card>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/route-ideas')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="compass-outline" size={22} color={colors.primary} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Runden-Vorschläge</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Rundkurs in der Nähe nach Wunschlänge</Text>
          </Card>
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/routes')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="git-branch-outline" size={22} color={colors.primary} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Routen und Segmente</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Planen, folgen, eigene Bestenliste</Text>
          </Card>
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/mobility')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="body-outline" size={22} color={colors.success} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Mobility</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Geführtes Dehnen mit Ansage</Text>
          </Card>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/heatmap')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="flame-outline" size={22} color={colors.primary} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Meine Heatmap</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Alle deine Wege auf einer Karte</Text>
          </Card>
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/year')}>
          <Card style={{ padding: 12, gap: 6 }}>
            <Ionicons name="trophy-outline" size={22} color={colors.warn} />
            <Text style={[styles.text, { fontWeight: '700' }]}>Jahresrückblick</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Dein Jahr in Zahlen</Text>
          </Card>
        </Pressable>
      </View>

      <SectionTitle right={<Button title={allSports ? 'Weniger' : 'Alle Sportarten'} variant="ghost" small onPress={() => setAllSports(!allSports)} />}>Weitere Sportarten</SectionTitle>
      {!allSports && (
        <View style={styles.tileGrid}>
          {quick.map((type) => (
            <Pressable
              key={type}
              onPress={() => startSport(type)}
              style={({ pressed }) => [styles.tile, { alignItems: 'center', gap: 6, paddingVertical: 14, opacity: pressed ? 0.7 : 1 }]}
            >
              <SportIcon type={type} size={20} />
              <Text style={[styles.text, { fontWeight: '600', fontSize: 14, textAlign: 'center' }]}>{SPORTS[type].label}</Text>
              <Text style={[styles.tileLabel, { color: SPORTS[type].gps ? colors.primaryText : colors.muted }]}>{SPORTS[type].gps ? 'Outdoor · GPS' : 'Indoor'}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {allSports && CATEGORIES.map((c) => (
        <View key={c.key} style={{ gap: 8 }}>
          <Text style={[styles.muted, { fontWeight: '700', fontSize: 13 }]}>{c.label.toUpperCase()}</Text>
          <View style={styles.tileGrid}>
            {MORE_SPORTS.filter((t) => SPORTS[t].cat === c.key).map((type) => (
              <Pressable
                key={type}
                onPress={() => startSport(type)}
                style={({ pressed }) => [styles.tile, { alignItems: 'center', gap: 6, paddingVertical: 14, opacity: pressed ? 0.7 : 1 }]}
              >
                <SportIcon type={type} size={20} />
                <Text style={[styles.text, { fontWeight: '600', fontSize: 14, textAlign: 'center' }]}>{SPORTS[type].label}</Text>
                <Text style={[styles.tileLabel, { color: SPORTS[type].gps ? colors.primaryText : colors.muted }]}>
                  {SPORTS[type].gps ? 'Outdoor · GPS' : 'Indoor'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}

/** Trainingsplan: nächste Einheit oder Hinweis zum Starten eines Plans */
function PlanLink() {
  const { data } = useStore();
  const plan = data.runPlan ? RUN_PLANS.find((p) => p.id === data.runPlan!.id) : undefined;
  let text = 'Pläne für 5 km, 10 km und Halbmarathon mit Intervallen';
  let title = 'Laufplan starten';
  if (plan && data.runPlan) {
    const st = planStatus(plan, data.runPlan.start, data.workouts);
    title = plan.name;
    if (st.weekIdx < 0) text = 'Startet am Montag';
    else if (st.finished) text = 'Plan abgeschlossen';
    else {
      const next = st.weeks[st.weekIdx].sessions.find((x) => !x.done);
      text = next ? `Woche ${st.weekIdx + 1} · Als Nächstes: ${next.title}` : `Woche ${st.weekIdx + 1} geschafft`;
    }
  }
  return (
    <Pressable onPress={() => router.push('/runplan')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
        <Ionicons name="calendar-outline" size={24} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, { fontWeight: '700' }]}>{title}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>{text}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </Card>
    </Pressable>
  );
}
