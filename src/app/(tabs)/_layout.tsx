import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { ComponentProps } from 'react';
import { ColorValue, Pressable } from 'react-native';

import { colors } from '@/components/ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={(color ?? colors.muted) as string} />
  );

/** Rundes Profil-Symbol oben rechts → Profil & Einstellungen */
function ProfileButton() {
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      accessibilityLabel="Profil und Einstellungen"
      hitSlop={6}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 19,
        marginRight: 14,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name="person" size={20} color={colors.primaryText} />
    </Pressable>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        headerTitleStyle: { color: colors.text, fontWeight: '700', fontSize: 20 },
        headerRight: () => <ProfileButton />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Heute', tabBarIcon: icon('pulse') }} />
      <Tabs.Screen name="training" options={{ title: 'Training', tabBarIcon: icon('barbell') }} />
      <Tabs.Screen name="exercises" options={{ title: 'Übungen', tabBarIcon: icon('body') }} />
      <Tabs.Screen name="stats" options={{ title: 'Fortschritt', tabBarIcon: icon('stats-chart') }} />
      {/* Ohne eigenen Tab, aber weiter erreichbar */}
      <Tabs.Screen name="history" options={{ title: 'Alle Trainings', href: null }} />
      <Tabs.Screen name="nutrition" options={{ title: 'Ernährung', href: null }} />
      <Tabs.Screen name="plans" options={{ title: 'Workouts', href: null }} />
    </Tabs>
  );
}
