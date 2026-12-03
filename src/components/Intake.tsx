import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { addDays, dateKey } from '@/lib/format';
import { intakeTip } from '@/lib/intake';
import { Intake, useStore } from '@/lib/store';
import { SecLabel } from './Daily';
import { Card, colors, styles } from './ui';

const nowHm = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Koffein und Alkohol eines Tages mit + und − zählen */
export function IntakeCard({ date, link = true }: { date: string; link?: boolean }) {
  const { data, update } = useStore();
  const i: Intake = data.intake[date] ?? { coffee: 0, alcohol: 0 };
  const isToday = date === dateKey();
  const change = (k: 'coffee' | 'alcohol', d: number) =>
    update((x) => {
      const cur: Intake = x.intake[date] ?? { coffee: 0, alcohol: 0 };
      const n = Math.max(0, cur[k] + d);
      const next: Intake = { ...cur, [k]: n, ...(d > 0 && isToday ? { [k === 'coffee' ? 'lastCoffee' : 'lastAlcohol']: nowHm() } : {}) };
      // Tagebuch des nächsten Morgens („gestern“) gleich mit ausfüllen
      const morning = addDays(date, 1);
      const diary = x.diary[morning] ?? { answers: {} };
      const key = k === 'coffee' ? 'koffein' : 'alkohol';
      return {
        ...x,
        intake: { ...x.intake, [date]: next },
        diary: { ...x.diary, [morning]: { ...diary, answers: { ...diary.answers, [key]: n > 0 } } },
      };
    });
  const tip = intakeTip(data, date);
  const row = (k: 'coffee' | 'alcohol', icon: string, label: string, last?: string) => (
    <View style={[styles.row, { gap: 10 }]}>
      <Text style={{ fontSize: 24 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.text, { fontWeight: '600' }]}>{label}</Text>
        {last ? <Text style={[styles.muted, { fontSize: 12 }]}>zuletzt {last} Uhr</Text> : null}
      </View>
      <Pressable onPress={() => change(k, -1)} hitSlop={6} accessibilityLabel={`${label} weniger`} style={btn}><Ionicons name="remove" size={18} color={colors.text} /></Pressable>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, width: 28, textAlign: 'center' }}>{i[k]}</Text>
      <Pressable onPress={() => change(k, 1)} hitSlop={6} accessibilityLabel={`${label} mehr`} style={[btn, { backgroundColor: colors.primary }]}><Ionicons name="add" size={18} color="#fff" /></Pressable>
    </View>
  );
  return (
    <Card style={{ padding: 12, gap: 10 }}>
      <SecLabel right={link ? <Pressable onPress={() => router.push('/intake')}><Text style={{ color: colors.primary }}>Auswertung ›</Text></Pressable> : undefined}>Koffein und Alkohol</SecLabel>
      {row('coffee', '☕', 'Kaffee, Tee, Energy (Tassen)', i.lastCoffee)}
      {row('alcohol', '🍷', 'Alkohol (Gläser)', i.lastAlcohol)}
      {tip && <Text style={[styles.muted, { fontSize: 13, color: colors.warn }]}>{tip}</Text>}
    </Card>
  );
}
const btn = { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.seg, alignItems: 'center' as const, justifyContent: 'center' as const };
