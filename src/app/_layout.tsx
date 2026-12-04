import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { FeedbackHost } from '@/components/feedback';
import { EdgeSwipeBack } from '@/components/gestures';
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
              <Stack.Screen name="exercises" options={{ title: 'Übungen' }} />
              <Stack.Screen name="plans" options={{ title: 'Workouts' }} />
              <Stack.Screen name="plan/[id]" options={{ title: 'Workout' }} />
              <Stack.Screen name="plan/edit/[id]" options={{ title: 'Workout bearbeiten' }} />
              <Stack.Screen name="group/[name]" options={{ title: 'Übungen' }} />
              <Stack.Screen name="exercise/[name]" options={{ title: 'Übung' }} />
              <Stack.Screen name="profile" options={{ title: 'Profil & Einstellungen' }} />
              <Stack.Screen name="recovery" options={{ title: 'Erholung' }} />
              <Stack.Screen name="heatmap" options={{ title: 'Alle Strecken' }} />
              <Stack.Screen name="runplan" options={{ title: 'Trainingsplan' }} />
              <Stack.Screen name="shoes" options={{ title: 'Laufschuhe' }} />
              <Stack.Screen name="steps" options={{ title: 'Apple Health' }} />
              <Stack.Screen name="sleep" options={{ title: 'Schlaf' }} />
              <Stack.Screen name="strain" options={{ title: 'Belastung' }} />
              <Stack.Screen name="trend/[id]" options={{ title: 'Trend' }} />
              <Stack.Screen name="home-edit" options={{ title: 'Startseite anpassen' }} />
              <Stack.Screen name="diary" options={{ title: 'Tagebuch' }} />
              <Stack.Screen name="diary-questions" options={{ title: 'Fragen auswählen' }} />
              <Stack.Screen name="add" options={{ title: 'Eintragen', presentation: 'modal' }} />
              <Stack.Screen name="workout-add" options={{ title: 'Training nachtragen' }} />
              <Stack.Screen name="map/[id]" options={{ title: 'Karte' }} />
              <Stack.Screen name="intake" options={{ title: 'Koffein und Alkohol' }} />
              <Stack.Screen name="calendar" options={{ title: 'Trainingskalender' }} />
              <Stack.Screen name="zepp" options={{ title: 'Zepp importieren' }} />
              <Stack.Screen name="route-ideas" options={{ title: 'Laufrunden-Vorschläge' }} />
              <Stack.Screen name="month" options={{ title: 'Monatsbericht' }} />
              <Stack.Screen name="mobility" options={{ title: 'Mobility' }} />
              <Stack.Screen name="year" options={{ title: 'Jahresrückblick' }} />
              <Stack.Screen name="routes" options={{ title: 'Routen und Segmente' }} />
              <Stack.Screen name="generator" options={{ title: 'Workout-Generator' }} />
              <Stack.Screen name="body" options={{ title: 'Gewicht und Maße' }} />
              <Stack.Screen name="cycle" options={{ title: 'Zyklus' }} />
              <Stack.Screen name="ai-key" options={{ title: 'KI (Gemini)' }} />
              <Stack.Screen name="food-add" options={{ title: 'Essen hinzufügen' }} />
              <Stack.Screen name="search" options={{ title: 'Suche' }} />
            </Stack>
            <FeedbackHost />
            <EdgeSwipeBack />
          </ThemeProvider>
        </RecorderProvider>
      </SensorProvider>
    </DataProvider>
  );
}
