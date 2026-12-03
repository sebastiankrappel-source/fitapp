import { useState } from 'react';
import { Platform, Text } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { Button, Card, colors, Screen, styles } from '@/components/ui';
import { importZepp, pickFiles } from '@/lib/zepp';
import { useStore } from '@/lib/store';

/** Daten aus der Zepp-App (Amazfit) übernehmen */
export default function ZeppScreen() {
  const { update } = useStore();
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setMsg(undefined);
    const files = await pickFiles();
    if (!files.length) return;
    setBusy(true);
    try {
      const r = await importZepp(files);
      let added = 0;
      update((d) => {
        const near = (iso: string) => d.workouts.some((w) => Math.abs(Date.parse(w.startedAt) - Date.parse(iso)) < 10 * 60000);
        const newW = r.workouts.filter((w) => !near(w.startedAt));
        added = newW.length;
        const sleep = d.sleep.filter((x) => x.source === 'manual' || !r.sleep.some((y) => y.date === x.date));
        for (const e of r.sleep) if (!sleep.some((x) => x.date === e.date)) sleep.push(e);
        const vitals = { ...d.vitals };
        for (const [k, v] of Object.entries(r.rhr)) vitals[k] = { ...vitals[k], rhr: vitals[k]?.rhr ?? v };
        return {
          ...d,
          steps: { ...r.steps, ...d.steps, ...Object.fromEntries(Object.entries(r.steps).filter(([k]) => !d.steps[k] || r.steps[k] > d.steps[k])) },
          sleep: sleep.sort((a, b) => a.date.localeCompare(b.date)),
          vitals,
          workouts: [...d.workouts, ...newW].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
          bodyWeights: [...d.bodyWeights.filter((x) => !r.weights.some((y) => y.date === x.date)), ...r.weights].sort((a, b) => a.date.localeCompare(b.date)),
        };
      });
      setMsg({
        ok: true,
        text: [
          `${Object.keys(r.steps).length} Tage Schritte`,
          `${r.sleep.length} Nächte Schlaf`,
          `${Object.keys(r.rhr).length} Tage Ruhepuls`,
          `${r.workouts.length} Trainings (${added} neu)`,
          `${r.weights.length} Gewichtswerte`,
        ].join(', ') + ` übernommen. Gelesen: ${r.files.join(', ')}.`,
      });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        <SecLabel>Weg 1: Über Apple Health (am einfachsten)</SecLabel>
        <Text style={[styles.text, { lineHeight: 22 }]}>
          1. In der Zepp-App: Profil › Apps verbinden (oder „Drittanbieter“) › Apple Health einschalten und alles erlauben.{'\n'}
          2. Zepp schreibt dann Schritte, Schlaf, Puls und Trainings laufend in Apple Health.{'\n'}
          3. Hier unter Profil › Apple Health importieren den Health-Export einlesen.
        </Text>
      </Card>
      <Card>
        <SecLabel>Weg 2: Zepp-Datenexport direkt</SecLabel>
        <Text style={[styles.text, { lineHeight: 22 }]}>
          1. In der Zepp-App: Profil › Einstellungen › Konto › Daten exportieren (je nach Version auch unter „Datenschutz“).{'\n'}
          2. Zepp schickt dir eine ZIP-Datei per Mail, meist mit Passwort.{'\n'}
          3. Mit Passwort: ZIP in der Dateien-App sichern, lange drücken › Entpacken, Passwort eingeben. Dann hier die CSV-Dateien wählen (mehrere auf einmal geht).{'\n'}
          4. Ohne Passwort: einfach die ZIP-Datei wählen.
        </Text>
        <Button title={busy ? 'Lese …' : 'Dateien wählen'} icon="document-outline" onPress={run} disabled={busy || Platform.OS !== 'web'} />
        {msg && <Text style={{ color: msg.ok ? colors.success : colors.danger, fontWeight: '600' }}>{msg.text}</Text>}
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Gelesen werden Schritte, Schlaf mit Phasen, Ruhepuls (aus den Nachtwerten), Trainings (Dauer und Strecke, ohne GPS-Spur) und Gewicht. Doppelte Trainings werden erkannt. Alles bleibt auf deinem Handy.
        </Text>
      </Card>
    </Screen>
  );
}
