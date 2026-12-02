import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '@/components/ui';
import { RecorderProvider } from '@/lib/recorder';
import { SensorProvider } from '@/lib/sensors';
import { DataProvider } from '@/lib/store';

// Farben der Navigation (Kopfzeile, Tab-Leiste) – folgen Hell/Dunkel automatisch
const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.bg,
    card: colors.card,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

export default function RootLayout() {
  return (
    <DataProvider>
      <SensorProvider>
        <RecorderProvider>
          <ThemeProvider value={navTheme}>
            <StatusBar style="auto" />
            <Stack
              screenOptions={{
                headerTintColor: colors.primary,
                headerTitleStyle: { color: colors.text },
                contentStyle: { backgroundColor: colors.bg },
                headerBackTitle: 'Zurück',
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="start/[type]" options={{ title: 'Start' }} />
              <Stack.Screen name="record" options={{ title: 'Training' }} />
              <Stack.Screen name="workout/[id]" options={{ title: 'Auswertung' }} />
              <Stack.Screen name="plan/[id]" options={{ title: 'Workout' }} />
              <Stack.Screen name="plan/edit/[id]" options={{ title: 'Workout bearbeiten' }} />
              <Stack.Screen name="group/[name]" options={{ title: 'Übungen' }} />
              <Stack.Screen name="exercise/[name]" options={{ title: 'Übung' }} />
              <Stack.Screen name="profile" options={{ title: 'Profil & Einstellungen' }} />
              <Stack.Screen name="recovery" options={{ title: 'Erholung' }} />
              <Stack.Screen name="heatmap" options={{ title: 'Alle Strecken' }} />
              <Stack.Screen name="runplan" options={{ title: 'Trainingsplan' }} />
              <Stack.Screen name="shoes" options={{ title: 'Laufschuhe' }} />
              <Stack.Screen name="steps" options={{ title: 'Schritte' }} />
            </Stack>
          </ThemeProvider>
        </RecorderProvider>
      </SensorProvider>
    </DataProvider>
  );
}
