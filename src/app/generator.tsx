import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { ExerciseThumb } from '@/components/ExerciseDemo';
import { Button, Card, Chip, colors, IconButton, Screen, styles } from '@/components/ui';
import { LIBRARY, LibraryExercise, MuscleGroup } from '@/lib/exerciseLibrary';
import { fmt } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { newId, Plan, useStore } from '@/lib/store';
import { countedSets, lastSetsFor } from '@/lib/workouts';

type Goal = 'aufbau' | 'kraft' | 'fitness';
const GOALS: Record<Goal, { label: string; sets: number; reps: number; hint: string }> = {
  aufbau: { label: 'Muskelaufbau', sets: 3, reps: 10, hint: '3 × 8–12, 1–2 Wdh. im Tank lassen' },
  kraft: { label: 'Kraft', sets: 5, reps: 5, hint: '5 × 5 schwer, längere Pausen' },
  fitness: { label: 'Fitness', sets: 3, reps: 15, hint: '3 × 15, kurze Pausen' },
};
const FOCUS: Record<string, { label: string; groups: MuscleGroup[] }> = {
  ganz: { label: 'Ganzkörper', groups: ['Beine', 'Brust', 'Rücken', 'Schultern', 'Po', 'Bauch', 'Bizeps', 'Trizeps'] },
  ober: { label: 'Oberkörper', groups: ['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps'] },
  unter: { label: 'Unterkörper', groups: ['Beine', 'Po', 'Bauch'] },
  push: { label: 'Drücken', groups: ['Brust', 'Schultern', 'Trizeps'] },
  pull: { label: 'Ziehen', groups: ['Rücken', 'Bizeps'] },
};
const GEAR = ['Langhantel', 'Kurzhanteln', 'Maschine', 'Kabelzug', 'Multipresse', 'SZ-Stange', 'Kettlebell', 'Eigengewicht'];
const DURATIONS = [30, 45, 60, 75];

/** Workout-Generator: Ziel, Schwerpunkt, Dauer und Geräte wählen, die App stellt ein Training zusammen */
export default function GeneratorScreen() {
  const { data, update } = useStore();
  const rec = useRecorder();
  const [goal, setGoal] = useState<Goal>('aufbau');
  const [focus, setFocus] = useState('ganz');
  const [mins, setMins] = useState(45);
  const [seed, setSeed] = useState(1);
  const [swapped, setSwapped] = useState<Record<number, string>>({});
  const gear = data.equipment.length ? data.equipment : GEAR;
  const toggleGear = (g: string) =>
    update((d) => {
      const cur = d.equipment.length ? d.equipment : GEAR;
      const next = cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g];
      return { ...d, equipment: next.length === GEAR.length ? [] : next };
    });

  // Welche Gruppen wurden in den letzten 2 Tagen trainiert? (die kommen nach hinten)
  const recent = useMemo(() => {
    const since = Date.now() - 2 * 86400000;
    const out = new Set<string>();
    data.workouts.filter((w) => w.finishedAt && Date.parse(w.startedAt) > since).forEach((w) => w.exercises.forEach((e) => {
      const ex = LIBRARY.find((x) => x.name === e.name);
      if (ex) out.add(ex.group);
    }));
    return out;
  }, [data.workouts]);
  const used = useMemo(() => new Set(data.workouts.flatMap((w) => w.exercises.map((e) => e.name))), [data.workouts]);

  const g = GOALS[goal];
  const count = Math.max(3, Math.round(mins / (g.sets * 2.6 + 2)));
  const list = useMemo(() => {
    let r = seed * 9301;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    const pool = LIBRARY.filter((e) => gear.includes(e.gear) || (e.gear === 'Hantelscheibe' && gear.includes('Langhantel')) || (e.gear === 'Trap Bar' && gear.includes('Langhantel')));
    // Grundübungen zuerst: viele beteiligte Muskeln; bekannte Übungen bevorzugt
    const score = (e: LibraryExercise) => e.regions.length + e.regions2.length * 0.7 + (used.has(e.name) ? 1.2 : 0) + rnd() * 1.6;
    const groups = [...FOCUS[focus].groups].sort((a, b) => Number(recent.has(a)) - Number(recent.has(b)));
    const out: LibraryExercise[] = [];
    let i = 0;
    while (out.length < count && i < count * 4) {
      const grp = groups[i % groups.length];
      const cand = pool.filter((e) => e.group === grp && !out.includes(e)).sort((a, b) => score(b) - score(a))[0];
      if (cand) out.push(cand);
      i++;
    }
    return out;
  }, [seed, focus, count, gear, used, recent]);
  const names = list.map((e, i) => swapped[i] ?? e.name);

  const toPlan = (): Plan => ({
    id: newId(),
    name: `${FOCUS[focus].label} · ${g.label}`,
    exercises: names.map((name) => {
      const last = countedSets(lastSetsFor(data.workouts, name) ?? []);
      return { id: newId(), name, sets: g.sets, reps: g.reps, weight: last.length ? Math.max(...last.map((s) => s.weight)) : 0, warmup: goal === 'kraft' ? 1 : 0 };
    }),
  });

  const swap = (i: number) => {
    const cur = LIBRARY.find((e) => e.name === names[i])!;
    const alts = LIBRARY.filter((e) => e.group === cur.group && gear.includes(e.gear) && !names.includes(e.name));
    if (!alts.length) return;
    setSwapped({ ...swapped, [i]: alts[Math.floor(Math.random() * alts.length)].name });
  };

  return (
    <Screen>
      <Card>
        <SecLabel>Ziel</SecLabel>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {(Object.keys(GOALS) as Goal[]).map((k) => <Chip key={k} label={GOALS[k].label} active={goal === k} onPress={() => setGoal(k)} />)}
        </View>
        <Text style={[styles.muted, { fontSize: 12 }]}>{g.hint}</Text>
        <SecLabel>Schwerpunkt</SecLabel>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {Object.entries(FOCUS).map(([k, f]) => <Chip key={k} label={f.label} active={focus === k} onPress={() => { setFocus(k); setSwapped({}); }} />)}
        </View>
        <SecLabel>Dauer</SecLabel>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {DURATIONS.map((m) => <Chip key={m} label={`${m} min`} active={mins === m} onPress={() => { setMins(m); setSwapped({}); }} />)}
        </View>
        <SecLabel>Geräte in deinem Studio</SecLabel>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {GEAR.map((x) => <Chip key={x} label={x} active={gear.includes(x)} onPress={() => { toggleGear(x); setSwapped({}); }} />)}
        </View>
        <Text style={[styles.muted, { fontSize: 12 }]}>Die Auswahl merkt sich die App und filtert damit auch die Übungs-Alternativen.</Text>
      </Card>

      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {names.map((n, i) => {
          const last = countedSets(lastSetsFor(data.workouts, n) ?? []);
          return (
            <View key={i} style={[styles.row, { paddingVertical: 8, gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }]}>
              <Pressable onPress={() => router.push(`/exercise/${encodeURIComponent(n)}`)} style={[styles.row, { flex: 1, gap: 10 }]}>
                <ExerciseThumb name={n} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.text, { fontWeight: '600' }]}>{n}</Text>
                  <Text style={[styles.muted, { fontSize: 12 }]}>
                    {g.sets} × {g.reps}{last.length ? ` · zuletzt ${fmt(Math.max(...last.map((s) => s.weight)))} kg` : ''}
                  </Text>
                </View>
              </Pressable>
              <IconButton icon="swap-horizontal" onPress={() => swap(i)} />
            </View>
          );
        })}
        {!names.length && <Text style={styles.muted}>Mit diesen Geräten gibt es keine passenden Übungen.</Text>}
      </Card>
      {recent.size > 0 && <Text style={[styles.muted, { fontSize: 12 }]}>Kürzlich trainiert ({[...recent].join(', ')}) kommt weiter nach hinten.</Text>}

      <Button title="Jetzt starten" icon="play" onPress={() => rec.start('strength', toPlan())} disabled={!names.length} />
      <View style={styles.row}>
        <Button title="Neu würfeln" icon="shuffle" variant="secondary" onPress={() => { setSeed(seed + 1); setSwapped({}); }} style={{ flex: 1 }} />
        <Button
          title="Speichern"
          icon="bookmark-outline"
          variant="secondary"
          onPress={() => {
            const p = toPlan();
            update((d) => ({ ...d, plans: [...d.plans, p] }));
            router.replace(`/plan/${p.id}`);
          }}
          style={{ flex: 1 }}
          disabled={!names.length}
        />
      </View>
    </Screen>
  );
}
