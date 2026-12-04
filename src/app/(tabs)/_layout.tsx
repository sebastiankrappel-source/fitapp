import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { ComponentProps } from 'react';
import { ColorValue, Pressable, View } from 'react-native';

import { colors } from '@/components/ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={(color ?? colors.muted) as string} />
  );

/** Oben rechts: Suche und rundes Profil-Symbol → Profil & Einstellungen */
function ProfileButton() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    <Pressable onPress={() => router.push('/search')} accessibilityLabel="Suchen" hitSlop={6} style={({ pressed }) => ({ width: 38, height: 38, marginRight: 6, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name="search" size={22} color={colors.text} />
    </Pressable>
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
    </View>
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
      <Tabs.Screen name="plus" options={{ title: '', href: null }} />
      <Tabs.Screen name="history" options={{ title: 'Verlauf', tabBarIcon: icon('list') }} />
      <Tabs.Screen name="stats" options={{ title: 'Fortschritt', tabBarIcon: icon('stats-chart') }} />
      <Tabs.Screen name="nutrition" options={{ title: 'Essen', tabBarIcon: icon('restaurant') }} />
      {/* Ohne eigenen Tab, über „Training“ erreichbar */}
      <Tabs.Screen name="exercises" options={{ title: 'Übungen', href: null }} />
      <Tabs.Screen name="plans" options={{ title: 'Workouts', href: null }} />
    </Tabs>
  );
}
