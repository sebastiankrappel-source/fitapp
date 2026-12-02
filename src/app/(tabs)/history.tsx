import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SportIcon } from '@/components/SportIcon';
import { Card, Chip, colors, EmptyState, Screen, styles } from '@/components/ui';
import { activeSeconds, hrStats, trackDistance } from '@/lib/analysis';
import { dateKey, fmt, formatDay, formatDuration, formatKm } from '@/lib/format';
import { SPORT_ORDER, SPORTS } from '@/lib/sports';
import { SportType, useStore } from '@/lib/store';
import { finishedWorkouts, workoutVolume } from '@/lib/workouts';

export default function HistoryScreen() {
  const { data } = useStore();
  const [filter, setFilter] = useState<SportType | null>(null);
  const list = finishedWorkouts(data.workouts).filter((w) => !filter || w.type === filter);

  return (
    <Screen>
      <View style={styles.chipWrap}>
        <Chip label="Alle" active={!filter} onPress={() => setFilter(null)} />
        {SPORT_ORDER.map((t) => (
          <Chip key={t} label={SPORTS[t].label} active={filter === t} onPress={() => setFilter(t)} />
        ))}
      </View>

      {list.length === 0 && <EmptyState icon="time-outline" text="Noch keine Trainings aufgezeichnet." />}

      {list.map((w) => {
        const hr = hrStats(w.hr);
        const parts = [formatDuration(activeSeconds(w))];
        if (SPORTS[w.type].gps) parts.push(`${formatKm(trackDistance(w.track))} km`);
        if (SPORTS[w.type].sets) parts.push(`${fmt(workoutVolume(w))} kg`);
        if (hr) parts.push(`Ø ${hr.avg} bpm`);
        return (
          <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)}>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <SportIcon type={w.type} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.h2}>{w.name}</Text>
                <Text style={styles.muted}>{formatDay(dateKey(new Date(w.startedAt)))}</Text>
                <Text style={styles.muted}>{parts.join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
