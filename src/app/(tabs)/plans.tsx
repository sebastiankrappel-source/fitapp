import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, colors, EmptyState, Screen, styles } from '@/components/ui';
import { newId, Plan, useStore } from '@/lib/store';

export default function PlansScreen() {
  const { data, update } = useStore();

  const createPlan = () => {
    const plan: Plan = { id: newId(), name: 'Neuer Plan', exercises: [] };
    update((d) => ({ ...d, plans: [...d.plans, plan] }));
    router.push(`/plan/${plan.id}`);
  };

  return (
    <Screen>
      <Text style={styles.muted}>
        Ein Plan ist eine Vorlage für ein Training. Beim Start werden die Übungen automatisch eingetragen.
      </Text>

      {data.plans.length === 0 && <EmptyState icon="list-outline" text="Noch keine Pläne angelegt." />}

      {data.plans.map((plan) => (
        <Pressable key={plan.id} onPress={() => router.push(`/plan/${plan.id}`)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.h2}>{plan.name}</Text>
              <Text style={styles.muted} numberOfLines={2}>
                {plan.exercises.length
                  ? plan.exercises.map((e) => `${e.name} ${e.sets}×${e.reps}`).join(' · ')
                  : 'Noch keine Übungen'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>
      ))}

      <Button title="Neuer Plan" icon="add" onPress={createPlan} />
    </Screen>
  );
}
