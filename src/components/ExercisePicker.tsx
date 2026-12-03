import Ionicons from '@expo/vector-icons/Ionicons';
import { VoiceInput } from './Mic';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { findExercise, LIBRARY, MUSCLE_GROUPS } from '@/lib/exerciseLibrary';
import { useStore } from '@/lib/store';
import { allExerciseNames } from '@/lib/workouts';
import { ExerciseThumb } from './ExerciseDemo';
import { Button, Chip, colors, Input, styles } from './ui';

type Props = {
  /** Mit onPick: Liste zum Auswählen (+). Ohne: Antippen öffnet die Übung. */
  onPick?: (name: string) => void;
  /** Bereits ausgewählte Übungen (bekommen einen Haken) */
  selected?: string[];
  /** Vorausgewählte Muskelgruppe */
  group?: string | null;
  /** Filterleiste ausblenden (z. B. wenn die Gruppe schon feststeht) */
  hideFilter?: boolean;
};

/** Übungsliste mit Bild links und Name rechts, Filter nach Muskelgruppe und Suche. */
export function ExerciseList({ onPick, selected = [], group = null, hideFilter }: Props) {
  const { data } = useStore();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<string | null>(group);

  const query = text.trim().toLowerCase();
  const custom = allExerciseNames(data.workouts, data.plans).filter((n) => !findExercise(n));
  const items = [
    ...LIBRARY.map((e) => ({ name: e.name, sub: `${e.gear} · ${e.group}`, group: e.group as string })),
    ...custom.map((n) => ({ name: n, sub: 'Eigene Übung', group: 'Eigene' })),
  ].filter((i) => (!filter || i.group === filter) && (!query || i.name.toLowerCase().includes(query)));

  const exact = items.some((i) => i.name.toLowerCase() === query);

  return (
    <View style={{ gap: 10 }}>
      <VoiceInput value={text} onChangeText={setText} placeholder={`${LIBRARY.length} Übungen durchsuchen`} />
      {!hideFilter && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="Alle" active={!filter} onPress={() => setFilter(null)} />
          {[...MUSCLE_GROUPS, 'Eigene'].map((g) => (
            <Chip key={g} label={g} active={filter === g} onPress={() => setFilter(filter === g ? null : g)} />
          ))}
        </ScrollView>
      )}

      {onPick && query && !exact && (
        <Button title={`„${text.trim()}“ als eigene Übung hinzufügen`} icon="add" variant="secondary" small onPress={() => { onPick(text.trim()); setText(''); }} />
      )}

      {items.length === 0 && <Text style={styles.muted}>Keine Übung gefunden.</Text>}

      {items.map((i) => {
        const isOn = selected.includes(i.name);
        return (
          <Pressable
            key={i.name}
            onPress={() => (onPick ? !isOn && onPick(i.name) : router.push(`/exercise/${encodeURIComponent(i.name)}`))}
            style={({ pressed }) => [styles.row, { gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}
          >
            <ExerciseThumb name={i.name} size={50} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.text, { fontWeight: '600' }]}>{i.name}</Text>
              <Text style={[styles.muted, { fontSize: 13 }]}>{i.sub}</Text>
            </View>
            {onPick ? (
              <View
                style={{
                  width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
                  borderColor: isOn ? colors.primary : colors.border, backgroundColor: isOn ? colors.primary : 'transparent',
                }}
              >
                <Ionicons name={isOn ? 'checkmark' : 'add'} size={22} color={isOn ? colors.onPrimary : colors.text} />
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
