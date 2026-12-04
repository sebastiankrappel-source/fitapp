import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { removeWithUndo, SwipeRow, toast } from '@/components/feedback';

import { ShowMore } from '@/components/Daily';
import { MicButton } from '@/components/Mic';
import { EnergyCard } from '@/components/Energy';

import {
  Button,
  Card,
  Chip,
  colors,
  EmptyState,
  IconButton,
  Input,
  NumberField,
  ProgressBar,
  Screen,
  SectionTitle,
  styles, Pager } from '@/components/ui';
import { addDays, dateKey, fmt, formatDay } from '@/lib/format';
import { Goals, Meal, newId, useStore } from '@/lib/store';

type MealForm = Omit<Meal, 'id' | 'date'>;
const EMPTY_FORM: MealForm = { name: '', kcal: 0, protein: 0, carbs: 0, fat: 0 };

export default function NutritionScreen() {
  const { data, update } = useStore();
  const [day, setDay] = useState(dateKey());
  const [form, setForm] = useState<MealForm>(EMPTY_FORM);
  const [editGoals, setEditGoals] = useState(false);

  const meals = data.meals.filter((m) => m.date === day);
  const total = meals.reduce(
    (t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat, fiber: t.fiber + (m.fiber ?? 0) }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
  const goals = data.goals;
  const isToday = day === dateKey();

  // Zuletzt gegessene Mahlzeiten (für schnelles erneutes Eintragen)
  const recent: Meal[] = [];
  for (const m of [...data.meals].reverse()) {
    if (!recent.some((r) => r.name === m.name)) recent.push(m);
    if (recent.length >= 6) break;
  }

  const addMeal = (m: MealForm) => {
    if (!m.name.trim()) return;
    update((d) => ({ ...d, meals: [...d.meals, { ...m, name: m.name.trim(), id: newId(), date: day }] }));
    toast(`${m.name.trim()} eingetragen`);
  };

  const setGoal = (key: keyof Goals, value: number) => update((d) => ({ ...d, goals: { ...d.goals, [key]: value } }));

  return (
    <Screen>
      <Pager title={isToday ? 'Heute' : formatDay(day)} label="Tag" onPrev={() => setDay(addDays(day, -1))} onNext={() => setDay(addDays(day, 1))} nextDisabled={isToday} onTitle={isToday ? undefined : () => setDay(dateKey())} />

      <Card>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={styles.h2}>Kalorien</Text>
          <Text style={styles.text}>
            <Text style={{ fontWeight: '700' }}>{fmt(total.kcal)}</Text> / {fmt(goals.kcal)} kcal
          </Text>
        </View>
        <ProgressBar value={total.kcal} max={goals.kcal} />
        <Text style={styles.muted}>
          {total.kcal <= goals.kcal
            ? `Noch ${fmt(goals.kcal - total.kcal)} kcal übrig`
            : `${fmt(total.kcal - goals.kcal)} kcal über dem Ziel`}
        </Text>
        <Macro label="Eiweiß" value={total.protein} goal={goals.protein} color={colors.protein} />
        <Macro label="Kohlenhydrate" value={total.carbs} goal={goals.carbs} color={colors.carbs} />
        <Macro label="Fett" value={total.fat} goal={goals.fat} color={colors.fat} />
        <Macro label="Ballaststoffe" value={Math.round(total.fiber * 10) / 10} goal={30} color={colors.success} />
        <Button
          title={editGoals ? 'Ziele schließen' : 'Ziele anpassen'}
          icon="options-outline"
          variant="ghost"
          small
          onPress={() => setEditGoals(!editGoals)}
        />
        {editGoals && (
          <View style={styles.row}>
            <Labeled label="kcal">
              <NumberField value={goals.kcal} integer onChange={(v) => setGoal('kcal', v)} />
            </Labeled>
            <Labeled label="Eiweiß g">
              <NumberField value={goals.protein} integer onChange={(v) => setGoal('protein', v)} />
            </Labeled>
            <Labeled label="KH g">
              <NumberField value={goals.carbs} integer onChange={(v) => setGoal('carbs', v)} />
            </Labeled>
            <Labeled label="Fett g">
              <NumberField value={goals.fat} integer onChange={(v) => setGoal('fat', v)} />
            </Labeled>
          </View>
        )}
      </Card>

      <EnergyCard date={day} />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([
          ['suche', 'search', 'Suchen'],
          ['barcode', 'barcode-outline', 'Barcode'],
          ['foto', 'camera-outline', 'Foto'],
          ['sprache', 'mic-outline', 'Sprechen'],
        ] as const).map(([m, icon, label]) => (
          <Pressable key={m} style={{ flex: 1 }} onPress={() => router.push(`/food-add?mode=${m}&date=${day}`)}>
            <Card style={{ padding: 10, alignItems: 'center', gap: 4 }}>
              <Ionicons name={icon} size={22} color={colors.primary} />
              <Text style={[styles.text, { fontSize: 13, fontWeight: '600' }]}>{label}</Text>
            </Card>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Von Hand eintragen</SectionTitle>
      <Card>
        <View style={styles.row}>
          <Input
            value={form.name}
            onChangeText={(name) => setForm({ ...form, name })}
            placeholder="z. B. Haferflocken mit Banane"
            style={{ flex: 1 }}
          />
          <MicButton value={form.name} onChange={(name) => setForm({ ...form, name })} />
        </View>
        <View style={styles.row}>
          <Labeled label="kcal">
            <NumberField value={form.kcal} integer onChange={(kcal) => setForm({ ...form, kcal })} />
          </Labeled>
          <Labeled label="Eiweiß g">
            <NumberField value={form.protein} onChange={(protein) => setForm({ ...form, protein })} />
          </Labeled>
          <Labeled label="KH g">
            <NumberField value={form.carbs} onChange={(carbs) => setForm({ ...form, carbs })} />
          </Labeled>
          <Labeled label="Fett g">
            <NumberField value={form.fat} onChange={(fat) => setForm({ ...form, fat })} />
          </Labeled>
        </View>
        <Button
          title="Hinzufügen"
          icon="add"
          disabled={!form.name.trim()}
          onPress={() => {
            addMeal(form);
            setForm(EMPTY_FORM);
          }}
        />
        {recent.length > 0 && (
          <>
            <Text style={styles.muted}>Schnell erneut eintragen:</Text>
            <View style={styles.chipWrap}>
              {recent.map((m) => (
                <Chip key={m.id} label={`${m.name} · ${fmt(m.kcal)}`} onPress={() => addMeal(m)} />
              ))}
            </View>
          </>
        )}
      </Card>

      <SectionTitle>{isToday ? 'Heute gegessen' : 'Gegessen'}</SectionTitle>
      {meals.length === 0 ? (
        <EmptyState icon="restaurant-outline" text="Noch nichts eingetragen." />
      ) : (
        <Card>
          <ShowMore items={meals} first={8} render={(m) => (
            <SwipeRow key={m.id} radius={10} onDelete={() => removeWithUndo(`${m.name} gelöscht`, update, (d) => ({ ...d, meals: d.meals.filter((x) => x.id !== m.id) }))}>
            <View style={[styles.row, { backgroundColor: colors.card, paddingVertical: 4 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.text}>{m.name}</Text>
                <Text style={[styles.muted, { fontSize: 12 }]}>
                  E {fmt(m.protein)} g · KH {fmt(m.carbs)} g · F {fmt(m.fat)} g{m.fiber ? ` · Ballaststoffe ${fmt(m.fiber)} g` : ''}
                </Text>
              </View>
              <Text style={[styles.text, { fontWeight: '600' }]}>{fmt(m.kcal)} kcal</Text>
              <IconButton
                icon="close"
                size={18}
                onPress={() => removeWithUndo(`${m.name} gelöscht`, update, (d) => ({ ...d, meals: d.meals.filter((x) => x.id !== m.id) }))}
              />
            </View>
            </SwipeRow>
          )} />
        </Card>
      )}
    </Screen>
  );
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.muted}>{label}</Text>
        <Text style={styles.muted}>
          {fmt(value)} / {fmt(goal)} g
        </Text>
      </View>
      <ProgressBar value={value} max={goal} color={color} />
    </View>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[styles.muted, { fontSize: 12, textAlign: 'center' }]}>{label}</Text>
      {children}
    </View>
  );
}
