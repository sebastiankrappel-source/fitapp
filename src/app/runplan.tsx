import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, colors, confirmAction, Screen, SectionTitle, styles } from '@/components/ui';
import { dateKey, formatShort, weekStart } from '@/lib/format';
import { nextMonday, planStatus, RUN_PLANS, Session } from '@/lib/runPlans';
import { useStore } from '@/lib/store';

export default function RunPlanScreen() {
  const { data, update } = useStore();
  const active = data.runPlan ? RUN_PLANS.find((p) => p.id === data.runPlan!.id) : undefined;

  if (!active || !data.runPlan) {
    const thisMonday = dateKey(weekStart(new Date()));
    return (
      <Screen>
        <Text style={styles.muted}>Wähle einen Plan. Er läuft ab Montag, mit drei Läufen pro Woche. Tipp auf eine Einheit, um sie zu starten.</Text>
        {RUN_PLANS.map((p) => (
          <Card key={p.id}>
            <Text style={styles.h2}>{p.name}</Text>
            <Text style={styles.muted}>{p.goal}</Text>
            <View style={styles.row}>
              <Button title="Ab dieser Woche" small style={{ flex: 1 }} onPress={() => update((d) => ({ ...d, runPlan: { id: p.id, start: thisMonday } }))} />
              <Button title="Ab nächstem Montag" small variant="secondary" style={{ flex: 1 }} onPress={() => update((d) => ({ ...d, runPlan: { id: p.id, start: nextMonday() } }))} />
            </View>
          </Card>
        ))}
      </Screen>
    );
  }

  const st = planStatus(active, data.runPlan.start, data.workouts);
  return (
    <Screen>
      <Card>
        <Text style={styles.h2}>{active.name}</Text>
        <Text style={styles.muted}>
          {st.weekIdx < 0
            ? `Startet am ${formatShort(data.runPlan.start)}.`
            : st.finished
              ? 'Plan abgeschlossen. Glückwunsch!'
              : `Woche ${st.weekIdx + 1} von ${active.weeks.length}`}
        </Text>
      </Card>
      {st.weeks.map((w, i) => {
        const current = i === st.weekIdx;
        return (
          <View key={i} style={{ gap: 6, opacity: i < st.weekIdx ? 0.6 : 1 }}>
            <SectionTitle>{`Woche ${i + 1} · ab ${formatShort(w.from)}${current ? ' · jetzt' : ''}`}</SectionTitle>
            <Card style={current ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
              {w.sessions.map((s, k) => (
                <SessionRow key={k} s={s} done={s.done} canStart={current} />
              ))}
            </Card>
          </View>
        );
      })}
      <Button
        title="Plan beenden"
        variant="ghost"
        icon="close"
        onPress={() => confirmAction('Plan beenden?', 'Deine Läufe bleiben gespeichert.', 'Beenden', () => update((d) => ({ ...d, runPlan: undefined })))}
      />
    </Screen>
  );
}

function SessionRow({ s, done, canStart }: { s: Session; done: boolean; canStart: boolean }) {
  const start = () => router.push({ pathname: '/start/[type]', params: { type: 'run', note: `${s.title}: ${s.note}`, ...(s.iv ? { iv: s.iv } : {}) } });
  return (
    <Pressable onPress={canStart && !done ? start : undefined} style={[styles.row, { paddingVertical: 4, gap: 10 }]}>
      <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={done ? colors.success : colors.muted} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.text, { fontWeight: '600' }]}>{s.title}</Text>
        <Text style={[styles.muted, { fontSize: 13 }]}>{s.note}</Text>
      </View>
      {canStart && !done && <Ionicons name="play-circle" size={28} color={colors.primary} />}
    </Pressable>
  );
}
