import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { SensorCard } from '@/components/SensorCard';
import { Button, Card, Chip, colors, confirmAction, NumberField, Screen, SectionTitle, Segmented, styles } from '@/components/ui';
import { pickBackup, saveBackup } from '@/lib/backup';
import { effectiveProfile, maxHrOf, ZONES } from '@/lib/analysis';
import { fmt, formatDay } from '@/lib/format';
import { Profile, useStore, WeekGoals } from '@/lib/store';

export default function ProfileScreen() {
  const { data, update } = useStore();
  const p = data.profile;
  const maxHr = maxHrOf(p);
  const weight = effectiveProfile(data).weightKg;
  const hasBodyWeight = data.bodyWeights.length > 0;

  const g = data.weekGoals;
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const doBackup = async () => {
    try {
      if (await saveBackup(data)) {
        update((d) => ({ ...d, lastBackup: new Date().toISOString() }));
        setBackupMsg('Backup erstellt.');
      }
    } catch (e) {
      setBackupMsg((e as Error).message);
    }
  };
  const doRestore = async () => {
    try {
      const restored = await pickBackup();
      if (!restored) return;
      confirmAction(
        'Backup laden?',
        `Das Backup enthält ${restored.workouts.length} Trainings. Deine aktuellen Daten auf diesem Gerät werden dadurch ersetzt.`,
        'Laden',
        () => {
          update(() => restored);
          setBackupMsg('Backup geladen.');
        },
        true,
      );
    } catch (e) {
      setBackupMsg((e as Error).message);
    }
  };
  const setGoal = (patch: Partial<WeekGoals>) => update((d) => ({ ...d, weekGoals: { ...d.weekGoals, ...patch } }));
  const set = (patch: Partial<Profile>) => update((d) => ({ ...d, profile: { ...d.profile, ...patch } }));

  return (
    <Screen>
      <SectionTitle>Darstellung</SectionTitle>
      <Segmented
        value={data.theme}
        onChange={(theme) => update((d) => ({ ...d, theme }))}
        options={[
          { value: 'auto', label: 'Wie System' },
          { value: 'hell', label: 'Hell' },
          { value: 'dunkel', label: 'Dunkel' },
        ]}
      />

      <SectionTitle>Wochenziele</SectionTitle>
      <Card>
        <Field label="Trainings pro Woche">
          <NumberField value={g.workouts} integer onChange={(workouts) => setGoal({ workouts })} />
        </Field>
        <Field label="davon Krafttraining">
          <NumberField value={g.strength} integer onChange={(strength) => setGoal({ strength })} />
        </Field>
        <Field label="Kilometer (Outdoor)">
          <NumberField value={g.km} onChange={(km) => setGoal({ km })} />
        </Field>
        <Field label="Aktive Minuten">
          <NumberField value={g.minutes} integer onChange={(minutes) => setGoal({ minutes })} />
        </Field>
        <Text style={[styles.muted, { fontSize: 12 }]}>0 = kein Ziel. Den Fortschritt siehst du auf „Heute“, die Woche beginnt am Montag.</Text>
      </Card>

      <SectionTitle>Mehr</SectionTitle>
      <Card style={{ gap: 4 }}>
        <Button title="Laufschuhe" icon="footsteps-outline" variant="secondary" onPress={() => router.push('/shoes')} />
        <Button title="Apple Health importieren" icon="walk-outline" variant="secondary" onPress={() => router.push('/steps')} />
        <Button title="Zepp (Amazfit) importieren" icon="watch-outline" variant="secondary" onPress={() => router.push('/zepp')} />
        <Button title="Erholung messen" icon="heart-outline" variant="secondary" onPress={() => router.push('/recovery')} />
        <Button title="Startseite anpassen" icon="grid-outline" variant="secondary" onPress={() => router.push('/home-edit')} />
        <Button title="Gewicht und Maße" icon="body-outline" variant="secondary" onPress={() => router.push('/body')} />
        <Button title="Routen und Segmente" icon="git-branch-outline" variant="secondary" onPress={() => router.push('/routes')} />
        <Button title={data.geminiKey ? 'KI (Gemini): eingerichtet ✓' : 'KI (Gemini) einrichten'} icon="sparkles-outline" variant="secondary" onPress={() => router.push('/ai-key')} />
      </Card>

      <SectionTitle>Zyklus</SectionTitle>
      <Card>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={[styles.text, { flex: 1 }]}>Zyklus verfolgen (Phase, Tipps fürs Training)</Text>
          <Switch value={data.cycle.enabled} onValueChange={(v) => update((d) => ({ ...d, cycle: { ...d.cycle, enabled: v } }))} />
        </View>
        {data.cycle.enabled && <Button title="Zyklus öffnen" small variant="secondary" onPress={() => router.push('/cycle')} />}
      </Card>

      <SectionTitle>Daten sichern</SectionTitle>
      <Card>
        <Text style={styles.text}>
          Deine Daten liegen nur auf diesem Gerät. Speichere ab und zu ein Backup, zum Beispiel in iCloud Drive oder auf
          dem PC. Damit kannst du die Daten auch auf ein anderes Gerät holen.
        </Text>
        <Text style={[styles.muted, { fontSize: 13 }]}>
          Letztes Backup: {data.lastBackup ? formatDay(data.lastBackup.slice(0, 10)) : 'noch keins'}
        </Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Button title="Backup speichern" icon="cloud-upload-outline" onPress={doBackup} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Backup laden" icon="cloud-download-outline" variant="secondary" onPress={doRestore} />
          </View>
        </View>
        {backupMsg && <Text style={[styles.text, { color: colors.primaryText }]}>{backupMsg}</Text>}
      </Card>

      <SectionTitle>Pulsgurt</SectionTitle>
      <SensorCard />

      <SectionTitle>Körper & Puls</SectionTitle>
      <Text style={styles.muted}>
        Diese Angaben brauchen wir für Pulszonen, Trainingsbelastung und Kalorien. Sie bleiben nur auf deinem Gerät, ein
        Konto gibt es nicht.
      </Text>

      <Card>
        <Field label="Alter">
          <NumberField value={p.age} integer onChange={(age) => set({ age })} />
        </Field>
        <Field label="Geschlecht">
          <View style={styles.row}>
            <Chip label="männlich" active={p.sex === 'm'} onPress={() => set({ sex: 'm' })} />
            <Chip label="weiblich" active={p.sex === 'w'} onPress={() => set({ sex: 'w' })} />
          </View>
        </Field>
        <Field label="Gewicht (kg)">
          {hasBodyWeight ? (
            <Text style={styles.text}>{fmt(weight)} kg (aus „Fortschritt“)</Text>
          ) : (
            <NumberField value={p.weightKg} onChange={(weightKg) => set({ weightKg })} />
          )}
        </Field>
        <Field label="Größe (cm)">
          <NumberField value={p.heightCm ?? 0} integer placeholder="für den Kalorienverbrauch" onChange={(heightCm) => set({ heightCm })} />
        </Field>
        <Field label="Ruhepuls">
          <NumberField value={p.restHr} integer onChange={(restHr) => set({ restHr })} />
        </Field>
        <Field label="Maximalpuls">
          <NumberField value={p.maxHr} integer placeholder={`auto (${maxHr})`} onChange={(maxHr) => set({ maxHr })} />
        </Field>
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Maximalpuls leer lassen = Schätzung aus dem Alter. Kennst du deinen echten Maximalpuls (z. B. aus einem
          Test oder der Garmin-Uhr), trag ihn ein – dann werden die Zonen genauer.
        </Text>
      </Card>

      <SectionTitle>Deine Pulszonen</SectionTitle>
      <Card>
        {ZONES.map((z, i) => (
          <View key={z.name} style={styles.row}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: z.color }} />
            <Text style={[styles.text, { flex: 1 }]}>
              {z.name} · {z.label}
            </Text>
            <Text style={styles.text}>
              {Math.round(z.from * maxHr)}–{i < ZONES.length - 1 ? Math.round(ZONES[i + 1].from * maxHr) - 1 : maxHr} bpm
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
      <View style={{ width: 170 }}>{children}</View>
    </View>
  );
}
