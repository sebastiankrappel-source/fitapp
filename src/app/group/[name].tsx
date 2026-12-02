import { Stack, useLocalSearchParams } from 'expo-router';

import { ExerciseList } from '@/components/ExercisePicker';
import { Screen } from '@/components/ui';

/** Übungen einer Muskelgruppe (oder alle). Antippen öffnet die Übung. */
export default function GroupScreen() {
  const { name: raw } = useLocalSearchParams<{ name: string }>();
  const name = decodeURIComponent(raw ?? 'Alle');
  const all = name === 'Alle';

  return (
    <>
      <Stack.Screen options={{ title: all ? 'Alle Übungen' : name }} />
      <Screen>
        <ExerciseList group={all ? null : name} hideFilter={!all} />
      </Screen>
    </>
  );
}
