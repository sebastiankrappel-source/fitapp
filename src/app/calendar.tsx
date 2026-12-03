import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SportIcon } from '@/components/SportIcon';
import { Button, Card, Chip, colors, Screen, styles } from '@/components/ui';
import { activeSeconds } from '@/lib/analysis';
import { addDays, dateKey, parseKey, weekStart } from '@/lib/format';
import { useRecorder } from '@/lib/recorder';
import { calendarItems, CalItem, moveItem } from '@/lib/schedule';
import { SPORTS } from '@/lib/sports';
import { newId, SportType, useStore } from '@/lib/store';
import { formatDuration } from '@/lib/format';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const QUICK: SportType[] = ['run', 'ride', 'swim', 'walk', 'yoga', 'hiit'];

/** Trainingskalender: Woche ansehen, Einheiten planen und verschieben */
export default function CalendarScreen() {
  const { data, update } = useStore();
  const rec = useRecorder();
  const [monday, setMonday] = useState(dateKey(weekStart(new Date())));
  const [sel, setSel] = useState<CalItem | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [repeat, setRepeat] = useState(false);
  const today = dateKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const items = calendarItems(data, days[0], days[6]);
  const done = data.workouts.filter((w) => w.finishedAt);
  const start = parseKey(days[0]);
  const end = parseKey(days[6]);
  const fmtD = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}.`;

  const add = (date: string, p: { title: string; kind: 'kraft' | 'sport' | 'notiz'; planId?: string; sport?: SportType }) => {
    const n = repeat ? 8 : 1;
    update((d) => ({ ...d, schedule: [...d.schedule, ...Array.from({ length: n }, (_, i) => ({ id: newId() + i, date: addDays(date, i * 7), ...p }))] }));
    setAdding(null);
    setRepeat(false);
  };
  const move = (date: string) => {
    if (!sel) return;
    update((d) => moveItem(d, sel, date));
    setSel(null);
  };
  const remove = (it: CalItem) => update((d) => ({ ...d, schedule: d.schedule.filter((p) => p.id !== it.key) }));
  const startItem = (it: CalItem) => {
    if (it.kind === 'kraft' && it.planId) {
      const plan = data.plans.find((p) => p.id === it.planId);
      if (plan) return rec.start('strength', plan);
    }
    if (it.kind === 'kraft') return router.push('/training');
    if (it.sport) router.push(`/start/${it.sport}${it.iv ? `?iv=${it.iv}&note=${encodeURIComponent(it.note ?? '')}` : ''}`);
  };

  return (
    <Screen>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Pressable onPress={() => setMonday(addDays(monday, -7))} hitSlop={10} accessibilityLabel="Vorige Woche"><Ionicons name="chevron-back" size={24} color={colors.primary} /></Pressable>
        <Pressable onPress={() => setMonday(dateKey(weekStart(new Date())))}>
          <Text style={styles.h2}>{fmtD(start)} – {fmtD(end)}</Text>
        </Pressable>
        <Pressable onPress={() => setMonday(addDays(monday, 7))} hitSlop={10} accessibilityLabel="Nächste Woche"><Ionicons name="chevron-forward" size={24} color={colors.primary} /></Pressable>
      </View>
      {sel && (
        <View style={[styles.row, { backgroundColor: colors.primarySoft, borderRadius: 12, padding: 10 }]}>
          <Text style={{ flex: 1, color: colors.primaryText, fontWeight: '600' }}>„{sel.title}“ verschieben: tippe auf den neuen Tag.</Text>
          <Button title="Abbrechen" small variant="ghost" onPress={() => setSel(null)} />
        </View>
      )}

      {days.map((d, i) => {
        const its = items.filter((x) => x.date === d);
        const ws = done.filter((w) => dateKey(new Date(w.startedAt)) === d);
        const isToday = d === today;
        return (
          <Pressable key={d} onPress={() => sel && move(d)} disabled={!sel}>
            <Card style={[{ padding: 10, gap: 6 }, isToday && { borderColor: colors.primary, borderWidth: 2 }, sel && sel.date !== d && { borderStyle: 'dashed', borderColor: colors.primary }]}>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <Text style={[styles.text, { fontWeight: '800', color: isToday ? colors.primary : colors.text }]}>
                  {WD[i]} {parseKey(d).getDate()}.{isToday ? ' · Heute' : ''}
                </Text>
                {!sel && (
                  <Pressable onPress={() => setAdding(adding === d ? null : d)} hitSlop={8} accessibilityLabel="Einheit planen">
                    <Ionicons name={adding === d ? 'close' : 'add-circle-outline'} size={24} color={colors.primary} />
                  </Pressable>
                )}
              </View>
              {ws.map((w) => (
                <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)} style={[styles.row, { gap: 8 }]}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <SportIcon type={w.type} size={14} />
                  <Text style={[styles.text, { flex: 1 }]} numberOfLines={1}>{w.name}</Text>
                  <Text style={[styles.muted, { fontSize: 12 }]}>{formatDuration(activeSeconds(w))}</Text>
                </Pressable>
              ))}
              {its.filter((it) => !(it.done && ws.length)).map((it) => {
                const on = sel?.key === it.key;
                return (
                  <View key={it.key} style={[styles.row, { gap: 8, backgroundColor: on ? colors.primarySoft : colors.seg, borderRadius: 10, padding: 8 }]}>
                    <Ionicons name={it.kind === 'notiz' ? 'document-text-outline' : it.kind === 'kraft' ? 'barbell-outline' : 'walk-outline'} size={18} color={it.done ? colors.success : colors.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.text, { fontWeight: '600' }]} numberOfLines={1}>{it.title}</Text>
                      {it.source === 'laufplan' && <Text style={[styles.muted, { fontSize: 11 }]} numberOfLines={1}>Laufplan · {it.note}</Text>}
                    </View>
                    {!sel && it.kind !== 'notiz' && d === today && !it.done && (
                      <Pressable onPress={() => startItem(it)} hitSlop={6} accessibilityLabel="Starten"><Ionicons name="play-circle" size={26} color={colors.primary} /></Pressable>
                    )}
                    {!sel && (
                      <Pressable onPress={() => setSel(it)} hitSlop={6} accessibilityLabel="Verschieben"><Ionicons name="swap-vertical" size={20} color={colors.primary} /></Pressable>
                    )}
                    {!sel && it.source === 'eigen' && (
                      <Pressable onPress={() => remove(it)} hitSlop={6} accessibilityLabel="Entfernen"><Ionicons name="close" size={18} color={colors.muted} /></Pressable>
                    )}
                  </View>
                );
              })}
              {!its.length && !ws.length && <Text style={[styles.muted, { fontSize: 12 }]}>Ruhetag</Text>}
              {adding === d && (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.muted, { fontSize: 12 }]}>Krafttraining</Text>
                  <View style={[styles.row, { flexWrap: 'wrap' }]}>
                    {data.plans.map((p) => <Chip key={p.id} label={p.name} onPress={() => add(d, { title: p.name, kind: 'kraft', planId: p.id })} />)}
                    <Chip label="Krafttraining frei" onPress={() => add(d, { title: 'Krafttraining', kind: 'kraft' })} />
                  </View>
                  <Text style={[styles.muted, { fontSize: 12 }]}>Ausdauer und mehr</Text>
                  <View style={[styles.row, { flexWrap: 'wrap' }]}>
                    {QUICK.map((t) => <Chip key={t} label={SPORTS[t].label} onPress={() => add(d, { title: SPORTS[t].label, kind: 'sport', sport: t })} />)}
                    <Chip label="Mobility" onPress={() => add(d, { title: 'Mobility', kind: 'sport', sport: 'mobility' })} />
                    <Chip label="Ruhetag" onPress={() => add(d, { title: 'Ruhetag', kind: 'notiz' })} />
                  </View>
                  <Chip label={repeat ? '✓ Jede Woche (8 Wochen)' : 'Jede Woche wiederholen'} active={repeat} onPress={() => setRepeat(!repeat)} />
                </View>
              )}
            </Card>
          </Pressable>
        );
      })}
      <Text style={[styles.muted, { fontSize: 12 }]}>
        Tippe ⇅ bei einer Einheit und dann auf einen anderen Tag, um sie zu verschieben. Erledigt ist eine Einheit, sobald an dem Tag ein passendes Training gespeichert ist.
        {data.runPlan ? ' Die Läufe deines Trainingsplans stehen automatisch drin.' : ''}
      </Text>
    </Screen>
  );
}
