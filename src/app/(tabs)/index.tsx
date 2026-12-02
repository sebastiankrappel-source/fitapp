import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { BodyFigure, Fills } from '@/components/BodyFigure';
import { SportIcon } from '@/components/SportIcon';
import { Button, Card, colors, ProgressBar, Screen, SectionTitle, styles } from '@/components/ui';
import { activeSeconds, trackDistance } from '@/lib/analysis';
import { findExercise, Region } from '@/lib/exerciseLibrary';
import { addDays, dateKey, fmt, formatDay, formatDuration, weekStart } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { recoveryLabel } from '@/lib/recovery';
import { useStore } from '@/lib/store';
import { finishedWorkouts } from '@/lib/workouts';

const ALL_REGIONS: Region[] = ['brust', 'ruecken', 'nacken', 'sch', 'bizeps', 'trizeps', 'unterarm', 'beine', 'beinhinten', 'adduktoren', 'po', 'waden', 'bauch'];

export default function TodayScreen() {
  const { data } = useStore();
  const done = finishedWorkouts(data.workouts);
  const today = dateKey();
  const yesterday = addDays(today, -1);

  // --- Belastung vom Vortag (aus den Übungen der gestrigen Krafttrainings) ---
  const yWorkouts = done.filter((w) => SPORTS[w.type].sets && dateKey(new Date(w.startedAt)) === yesterday);
  const trained = new Set<Region>();
  yWorkouts.forEach((w) => w.exercises.forEach((e) => findExercise(e.name)?.regions.forEach((r) => trained.add(r))));
  const fills: Fills = {};
  ALL_REGIONS.forEach((r) => (fills[r] = trained.has(r) ? colors.hi : colors.ok));

  // --- Diese Woche ---
  const monday = weekStart(new Date());
  const week = done.filter((w) => new Date(w.startedAt) >= monday);
  const weekMin = Math.round(week.reduce((s, w) => s + activeSeconds(w), 0) / 60);
  const weekKm = week.filter((w) => SPORTS[w.type].gps).reduce((s, w) => s + trackDistance(w.track), 0) / 1000;

  const weekStrength = week.filter((w) => SPORTS[w.type].sets).length;
  const g = data.weekGoals;
  const goals: [number, number][] = [[week.length, g.workouts], [weekStrength, g.strength], [weekKm, g.km], [weekMin, g.minutes]];
  const goalCount = goals.filter(([, goal]) => goal > 0).length;
  const reached = goals.filter(([v, goal]) => goal > 0 && v >= goal).length;

  // --- Ernährung heute ---
  const kcal = data.meals.filter((m) => m.date === today).reduce((s, m) => s + m.kcal, 0);

  return (
    <Screen>
      <Text style={styles.muted}>{formatDay(today)}</Text>

      <RecoveryTeaser />
      {Object.keys(data.steps).length > 0 && <StepsTeaser />}

      <SectionTitle>Belastung vom Vortag</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>
          <BodyFigure fills={fills} side="vorne" height={160} />
          <BodyFigure fills={fills} side="hinten" height={160} />
        </View>
        <View style={[styles.row, { justifyContent: 'center', gap: 16 }]}>
          <Legend color={colors.hi} label="gestern trainiert" />
          <Legend color={colors.ok} label="frei" />
        </View>
        <Text style={styles.text}>
          {yWorkouts.length
            ? `Gestern: ${yWorkouts.map((w) => w.name).join(', ')}. Heute eher andere Muskelgruppen trainieren.`
            : 'Gestern hattest du kein Krafttraining, alle Muskelgruppen sind frei.'}
        </Text>
        <Text style={[styles.muted, { fontSize: 13 }]}>
          Nur eine Orientierung: Dein Gefühl entscheidet. Hast du noch Muskelkater, gönn der Muskelgruppe lieber noch einen Tag Pause.
        </Text>
      </Card>

      <SectionTitle right={<Button title="Ziele" variant="ghost" small onPress={() => router.push('/profile')} />}>
        Diese Woche
      </SectionTitle>
      <Card>
        <GoalRow icon="flame-outline" label="Trainings" value={week.length} goal={g.workouts} />
        <GoalRow icon="barbell-outline" label="Krafttraining" value={weekStrength} goal={g.strength} />
        <GoalRow icon="map-outline" label="Kilometer" value={weekKm} goal={g.km} unit="km" />
        <GoalRow icon="time-outline" label="Aktive Minuten" value={weekMin} goal={g.minutes} unit="min" />
        {reached > 0 && reached === goalCount && (
          <Text style={[styles.text, { color: colors.success, fontWeight: '700' }]}>Alle Wochenziele erreicht. Stark!</Text>
        )}
      </Card>

      <Pressable onPress={() => router.push('/nutrition')}>
        <Card>
          <View style={styles.row}>
            <Ionicons name="nutrition-outline" size={22} color={colors.primary} />
            <Text style={[styles.h2, { flex: 1 }]}>Ernährung heute</Text>
            <Text style={styles.muted}>
              {Math.round(kcal)} / {data.goals.kcal} kcal
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </View>
          <ProgressBar value={kcal} max={data.goals.kcal} />
        </Card>
      </Pressable>

      <SectionTitle right={<Button title="Alle" variant="ghost" small onPress={() => router.push('/history')} />}>
        Letzte Trainings
      </SectionTitle>
      {done.length === 0 && <Text style={styles.muted}>Noch keine Trainings. Starte eins unter „Training“.</Text>}
      {done.slice(0, 3).map((w) => (
        <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
            <SportIcon type={w.type} size={18} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.text, { fontWeight: '600' }]}>{w.name}</Text>
              <Text style={[styles.muted, { fontSize: 13 }]}>
                {formatDay(dateKey(new Date(w.startedAt)))} · {formatDuration(activeSeconds(w))}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

function GoalRow({ icon, label, value, goal, unit }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: number; goal: number; unit?: string }) {
  if (goal <= 0) return null;
  const doneGoal = value >= goal;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        <Ionicons name={doneGoal ? 'checkmark-circle' : icon} size={18} color={doneGoal ? colors.success : colors.primary} />
        <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
        <Text style={[styles.text, { fontWeight: '700' }]}>
          {fmt(value)} <Text style={styles.muted}>/ {fmt(goal)}{unit ? ` ${unit}` : ''}</Text>
        </Text>
      </View>
      <ProgressBar value={Math.min(value, goal)} max={goal} color={doneGoal ? colors.success : colors.primary} />
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={[styles.row, { gap: 6 }]}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
      <Text style={[styles.muted, { fontSize: 13 }]}>{label}</Text>
    </View>
  );
}

/** Erholung heute: Ergebnis der Morgenmessung oder Knopf zum Messen */
function RecoveryTeaser() {
  const { data } = useStore();
  const e = data.recovery.find((x) => x.date === dateKey());
  const l = recoveryLabel(e?.score ?? null);
  return (
    <Pressable onPress={() => router.push('/recovery')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View
          style={{
            width: 56, height: 56, borderRadius: 28, borderWidth: 5, borderColor: e ? l.color : colors.border,
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          {e ? (
            <Text style={{ fontSize: 18, fontWeight: '800', color: l.color }}>{e.score ?? '–'}</Text>
          ) : (
            <Ionicons name="heart-outline" size={24} color={colors.muted} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, { fontWeight: '700' }]}>{e ? `Erholung: ${l.text}` : 'Erholung messen'}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>
            {e ? `HRV ${e.hrv} ms · Ruhepuls ${e.rhr} bpm` : '2½ Minuten mit dem Pulsgurt, am besten direkt nach dem Aufwachen'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </Card>
    </Pressable>
  );
}

function StepsTeaser() {
  const { data } = useStore();
  const days = Object.keys(data.steps).sort();
  const last = days[days.length - 1];
  return (
    <Pressable onPress={() => router.push('/steps')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}>
        <Ionicons name="walk-outline" size={26} color="#0EA5E9" />
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, { fontWeight: '700' }]}>{fmt(data.steps[last])} Schritte</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>{formatDay(last)} · aus Apple Health</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </Card>
    </Pressable>
  );
}
