import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { BarChart, Button, Card, colors, ProgressBar, Screen, SectionTitle, StatTile, styles } from '@/components/ui';
import { addDays, dateKey, fmt, formatShort } from '@/lib/format';
import { healthAvailable, readHealth, setHealthEnabled } from '@/lib/health';
import { healthSummary, importFromHealth, mergeHealth, pickFile } from '@/lib/healthImport';
import { useStore } from '@/lib/store';

export default function StepsScreen() {
  const { data, update } = useStore();
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string>();
  const [err, setErr] = useState<string>();

  const run = async () => {
    setErr(undefined);
    setMsg(undefined);
    const file = await pickFile('.zip,.xml,application/zip,text/xml');
    if (!file) return;
    setBusy(0);
    try {
      const r = await importFromHealth(file, (done, total) => setBusy(done / total));
      if (!Object.keys(r.steps).length && !r.sleep.length && !Object.keys(r.vitals).length) throw new Error('In der Datei wurden keine passenden Werte gefunden.');
      update((d) => mergeHealth(d, r));
      setMsg(healthSummary(r));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  // iPhone-App: direkt aus Apple Health lesen (die letzten 90 Tage)
  const readDirect = async () => {
    setErr(undefined);
    setMsg(undefined);
    setBusy(0);
    try {
      const r = await readHealth(90);
      await setHealthEnabled(true);
      update((d) => mergeHealth(d, r));
      setMsg(healthSummary(r) + ' Fertige Trainings trägt die App ab jetzt auch in Health ein.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const today = dateKey();
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const known = Object.keys(data.steps).sort();
  const lastDay = known[known.length - 1];
  const week = last14.slice(-7).map((d) => data.steps[d] ?? 0);
  const weekAvg = week.filter(Boolean).length ? week.reduce((a, b) => a + b, 0) / week.filter(Boolean).length : 0;
  const recent = known.slice(-30).map((d) => data.steps[d]);
  const best = known.length ? Math.max(...known.map((d) => data.steps[d])) : 0;

  return (
    <Screen>
      {known.length > 0 && (
        <>
          <View style={styles.tileGrid}>
            <StatTile label={`Zuletzt (${formatShort(lastDay)})`} value={fmt(data.steps[lastDay])} />
            <StatTile label="Ø letzte 7 Tage" value={fmt(Math.round(weekAvg))} />
            <StatTile label="Ø 30 Tage" value={fmt(Math.round(recent.reduce((a, b) => a + b, 0) / recent.length))} />
            <StatTile label="Bester Tag" value={fmt(best)} />
          </View>
          <Card>
            <Text style={styles.muted}>Letzte 14 Tage</Text>
            <BarChart data={last14.map((d) => ({ label: formatShort(d).slice(0, 5), value: data.steps[d] ?? 0 }))} color="#0EA5E9" height={120} />
            <View style={{ gap: 4 }}>
              <Text style={styles.muted}>Ziel 8.000 Schritte, Ø diese Woche</Text>
              <ProgressBar value={weekAvg} max={8000} color={weekAvg >= 8000 ? colors.success : colors.strain} />
            </View>
          </Card>
        </>
      )}

      {healthAvailable() && (
        <>
          <SectionTitle>Apple Health</SectionTitle>
          <Card>
            <Text style={styles.text}>Schritte, Schlaf (mit Phasen), Ruhepuls, HRV, Gewicht und Periode direkt aus Health übernehmen.</Text>
            <Text style={styles.muted}>Beim ersten Mal fragt das iPhone, was die App lesen und eintragen darf. Danach aktualisiert die App die Werte bei jedem Start von selbst.</Text>
            {busy !== null ? <Text style={styles.text}>Lese Apple Health …</Text> : <Button title="Mit Apple Health abgleichen" icon="heart-outline" onPress={readDirect} />}
            {msg && <Text style={[styles.text, { color: colors.success }]}>{msg}</Text>}
            {err && <Text style={[styles.text, { color: colors.danger }]}>{err}</Text>}
          </Card>
        </>
      )}

      {Platform.OS === 'web' && (
      <>
      <SectionTitle>Aus Apple Health importieren</SectionTitle>
      <Text style={[styles.text, { color: colors.primary }]} onPress={() => router.push('/zepp')}>Du hast eine Amazfit-Uhr? Zum Zepp-Import ›</Text>
      <Text style={styles.muted}>Übernommen werden Schritte, Schlaf (mit Phasen), Ruhepuls, HRV, Gewicht und Periode.</Text>
      <Card>
        <Text style={styles.text}>So geht’s auf dem iPhone:</Text>
        <Text style={styles.muted}>
          1. Health-App öffnen, oben rechts auf dein Profilbild tippen.{'\n'}
          2. Ganz unten „Alle Gesundheitsdaten exportieren“ wählen und bestätigen.{'\n'}
          3. Wenn der Export fertig ist: „In Dateien sichern“.{'\n'}
          4. Hier auf „Datei wählen“ tippen und die Datei export.zip auswählen.
        </Text>
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Der Export kann einige Minuten dauern und groß sein. Die Datei bleibt auf deinem Handy, nichts wird hochgeladen.
          Wiederhole den Import, wann immer du neue Werte sehen willst. Eine Web-App darf Health leider nicht direkt lesen.
        </Text>
        {busy !== null ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.text}>Lese Datei … {Math.round(busy * 100)} %</Text>
            <ProgressBar value={busy} max={1} />
          </View>
        ) : (
          <Button title="Datei wählen" icon="document-outline" onPress={run} disabled={Platform.OS !== 'web'} />
        )}
        {msg && <Text style={[styles.text, { color: colors.success }]}>{msg}</Text>}
        {err && <Text style={[styles.text, { color: colors.danger }]}>{err}</Text>}
      </Card>
      </>
      )}
    </Screen>
  );
}
