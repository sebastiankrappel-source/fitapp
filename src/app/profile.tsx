import { router } from 'expo-router';
import { ReactNode, useEffect, useState } from 'react';
import { Platform, Switch, Text, View } from 'react-native';

import { SensorCard } from '@/components/SensorCard';
import { Button, Card, Chip, colors, confirmAction, NumberField, Screen, SectionTitle, Segmented, styles, MenuList } from '@/components/ui';
import { pickBackup, restorePhotos, saveBackup, useBackupPhotos } from '@/lib/backup';
import { listSnapshots, loadSnapshot, Snapshot } from '@/lib/db';
import { parseBackup } from '@/lib/backup';
import { customZones, effectiveProfile, maxHrOf, ZONES, zoneStarts } from '@/lib/analysis';
import { dateKey, fmt, formatDay } from '@/lib/format';
import { Profile, useStore, WeekGoals } from '@/lib/store';

export default function ProfileScreen() {
  const { data, update } = useStore();
  const p = data.profile;
  const maxHr = maxHrOf(p);
  const starts = zoneStarts(p);
  const ownZones = p.hrZones !== undefined;
  const zonesValid = !ownZones || customZones(p);
  const weight = effectiveProfile(data).weightKg;
  const hasBodyWeight = data.bodyWeights.length > 0;

  const g = data.weekGoals;
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const photos = useBackupPhotos();
  const [snaps, setSnaps] = useState<Omit<Snapshot, 'json'>[]>([]);
  useEffect(() => {
    if (Platform.OS === 'web') listSnapshots().then(setSnaps).catch(() => {});
  }, []);

  const restoreSnap = (date: string, workouts: number) =>
    confirmAction(
      'Tageskopie zurückholen?',
      `Stand vom ${formatDay(date)} mit ${workouts} Trainings. Alles, was du seitdem eingetragen hast, geht dabei verloren.`,
      'Zurückholen',
      async () => {
        const s = await loadSnapshot(date);
        if (!s) return setBackupMsg('Kopie nicht gefunden.');
        const r = parseBackup(s.json);
        update(() => r.data);
        setBackupMsg(`Stand vom ${formatDay(date)} wiederhergestellt.`);
      },
      true,
    );

  const doBackup = async () => {
    try {
      if (await saveBackup(data, photos)) {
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
        `Das Backup enthält ${restored.data.workouts.length} Trainings${Object.keys(restored.photos).length ? ` und ${Object.keys(restored.photos).length} Fotos` : ''}. Deine aktuellen Daten auf diesem Gerät werden dadurch ersetzt.`,
        'Laden',
        async () => {
          update(() => restored.data);
          await restorePhotos(restored.photos).catch(() => {});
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

      <MenuList
        title="Daten holen"
        items={[
          { icon: 'walk-outline', title: 'Apple Health importieren', sub: 'Schritte, Schlaf, Ruhepuls, HRV, Gewicht', onPress: () => router.push('/steps') },
          { icon: 'watch-outline', title: 'Zepp (Amazfit) importieren', sub: 'Export-Datei aus der Zepp-App', onPress: () => router.push('/zepp') },
        ]}
      />
      <MenuList
        title="Körper und Ausrüstung"
        items={[
          { icon: 'body-outline', title: 'Gewicht und Maße', onPress: () => router.push('/body') },
          { icon: 'heart-outline', title: 'Erholung messen', sub: 'HRV mit dem Pulsgurt', onPress: () => router.push('/recovery') },
          { icon: 'footsteps-outline', title: 'Laufschuhe', onPress: () => router.push('/shoes') },
        ]}
      />
      <MenuList
        title="Einstellungen"
        items={[
          { icon: 'grid-outline', title: 'Startseite anpassen', onPress: () => router.push('/home-edit') },
          { icon: 'sparkles-outline', title: 'KI (Gemini)', right: data.geminiKey ? 'eingerichtet ✓' : undefined, onPress: () => router.push('/ai-key') },
        ]}
      />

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
          Letztes Backup: {data.lastBackup ? formatDay(dateKey(new Date(data.lastBackup))) : 'noch keins'}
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
        <Text style={[styles.muted, { fontSize: 12 }]}>Das Backup enthält alle Daten und Fotos.</Text>
        {snaps.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>TAGESKOPIEN AUF DIESEM HANDY</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>Die App legt jeden Tag automatisch eine Kopie an und behält die letzten 7. Damit kannst du ein Versehen rückgängig machen. Ein Backup in iCloud ersetzen sie nicht.</Text>
            {snaps.map((x) => (
              <View key={x.date} style={[styles.row, { justifyContent: 'space-between' }]}>
                <Text style={styles.text}>{formatDay(x.date)} · {x.workouts} {x.workouts === 1 ? 'Training' : 'Trainings'}</Text>
                <Button title="Zurückholen" small variant="ghost" onPress={() => restoreSnap(x.date, x.workouts)} />
              </View>
            ))}
          </View>
        )}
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
        <Segmented
          options={[
            { value: 'auto', label: 'Automatisch' },
            { value: 'own', label: 'Eigene Zonen' },
          ]}
          value={ownZones ? 'own' : 'auto'}
          onChange={(v) => set({ hrZones: v === 'own' ? [...starts] : undefined })}
        />
        {ZONES.map((z, i) => (
          <View key={z.name} style={styles.row}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: z.color }} />
            <Text style={[styles.text, { flex: 1 }]}>
              {z.name} · {z.label}
            </Text>
            {ownZones ? (
              <View style={[styles.row, { gap: 6 }]}>
                <Text style={styles.muted}>ab</Text>
                <View style={{ width: 70 }}>
                  <NumberField
                    value={p.hrZones![i] ?? 0}
                    integer
                    onChange={(bpm) => set({ hrZones: ZONES.map((_, k) => (k === i ? bpm : p.hrZones![k] ?? 0)) })}
                  />
                </View>
                <Text style={styles.muted}>bpm</Text>
              </View>
            ) : (
              <Text style={styles.text}>
                {starts[i]}–{i < ZONES.length - 1 ? starts[i + 1] - 1 : maxHr} bpm
              </Text>
            )}
          </View>
        ))}
        <Text style={[styles.muted, { fontSize: 12, color: zonesValid ? colors.muted : colors.danger }]}>
          {!ownZones
            ? 'Berechnet aus deinem Maximalpuls (50, 60, 70, 80 und 90 %). Mit „Eigene Zonen“ legst du selbst fest, ab welchem Puls jede Zone beginnt, z. B. aus einem Leistungstest.'
            : zonesValid
              ? 'Deine Werte gelten für alle Auswertungen und den Pulszonen-Hinweis beim Laufen.'
              : 'Die Werte müssen von Zone 1 bis Zone 5 ansteigen. Bis dahin rechnet die App mit den automatischen Zonen.'}
        </Text>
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
