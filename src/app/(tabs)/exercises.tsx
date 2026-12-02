import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { BodyFigure, muscleFills } from '@/components/BodyFigure';
import { colors, Screen, styles } from '@/components/ui';
import { LIBRARY, MUSCLE_GROUPS, MuscleGroup, Region } from '@/lib/exerciseLibrary';

const GROUP_FIGURE: Record<MuscleGroup, { regions: Region[]; side: 'vorne' | 'hinten' }> = {
  Brust: { regions: ['brust'], side: 'vorne' },
  Rücken: { regions: ['ruecken', 'nacken'], side: 'hinten' },
  Beine: { regions: ['beine', 'adduktoren', 'waden'], side: 'vorne' },
  Schultern: { regions: ['sch'], side: 'vorne' },
  Bizeps: { regions: ['bizeps'], side: 'vorne' },
  Trizeps: { regions: ['trizeps'], side: 'hinten' },
  Bauch: { regions: ['bauch'], side: 'vorne' },
  Po: { regions: ['po'], side: 'hinten' },
};

export default function ExercisesScreen() {
  return (
    <Screen>
      <Pressable
        onPress={() => router.push('/group/Alle')}
        style={({ pressed }) => [styles.input, styles.row, { backgroundColor: colors.card, paddingVertical: 13, opacity: pressed ? 0.7 : 1 }]}
      >
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={[styles.muted, { fontSize: 15 }]}>Alle {LIBRARY.length} Übungen durchsuchen</Text>
      </Pressable>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {MUSCLE_GROUPS.map((g) => {
          const fig = GROUP_FIGURE[g];
          const count = LIBRARY.filter((e) => e.group === g).length;
          return (
            <Pressable
              key={g}
              onPress={() => router.push(`/group/${encodeURIComponent(g)}`)}
              style={({ pressed }) => [
                styles.card,
                { flexBasis: '45%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.h2}>{g}</Text>
                <Text style={[styles.muted, { fontSize: 12 }]}>{count} Übungen</Text>
              </View>
              <BodyFigure fills={muscleFills(fig.regions)} side={fig.side} height={96} />
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
