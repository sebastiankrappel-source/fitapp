import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { MapTrack } from '@/components/MapTrack';
import { Button, Card, Chip, colors, Screen, styles } from '@/components/ui';
import { climbOf, LL, loopSuggestion, thin, toPair } from '@/lib/geo';
import { fmt } from '@/lib/format';
import { newId, useStore } from '@/lib/store';

type Idea = { deg: number; line: LL[]; dist: number; up: number | null };
const DIRS: [number, string][] = [[0, 'Norden'], [120, 'Südosten'], [240, 'Südwesten']];

/** Rundkurse in der Nähe nach Wunschlänge vorschlagen (kostenlos über OpenStreetMap) */
export default function RouteIdeasScreen() {
  const { data, update } = useStore();
  const [km, setKm] = useState(5);
  const [mode, setMode] = useState<'foot' | 'bike'>('foot');
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();
  const last = data.workouts.slice().reverse().find((w) => w.track.length)?.track[0];

  const here = (): Promise<LL | null> =>
    new Promise((res) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { timeout: 8000, maximumAge: 120000 });
    });

  const go = async () => {
    setBusy(true);
    setMsg('Suche deinen Standort …');
    setIdeas([]);
    const start = (await here()) ?? (last ? { lat: last.lat, lon: last.lon } : null);
    if (!start) {
      setBusy(false);
      return setMsg('Kein Standort. Erlaube den Standort oder lauf einmal mit GPS, dann nimmt die App deinen letzten Startpunkt.');
    }
    setMsg('Plane Runden …');
    const out: Idea[] = [];
    for (const [deg] of DIRS) {
      try {
        const r = await loopSuggestion(start, km * 1000, deg, mode);
        out.push({ deg, line: r.line, dist: r.dist, up: await climbOf(r.line) });
        setIdeas([...out]);
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        setMsg(/fetch|network|load/i.test(m) ? 'Keine Verbindung zum Wege-Dienst (routing.openstreetmap.de). Prüf das Internet und versuch es gleich noch einmal.' : m);
      }
    }
    setBusy(false);
    if (out.length) setMsg(undefined);
  };

  const save = (it: Idea, run: boolean) => {
    const id = newId();
    const dir = DIRS.find((d) => d[0] === it.deg)?.[1] ?? '';
    update((d) => ({ ...d, routes: [...d.routes, { id, name: `${fmt(Math.round(it.dist / 100) / 10)} km Runde ${dir}`, points: thin(it.line, 400).map(toPair), dist: Math.round(it.dist), up: it.up ?? undefined, created: new Date().toISOString() }] }));
    if (run) router.push(`/start/${mode === 'foot' ? 'run' : 'ride'}?route=${id}`);
    else setMsg('Gespeichert unter Training › Routen.');
  };

  return (
    <Screen>
      <Card>
        <Text style={styles.text}>Wie lang soll deine Runde sein?</Text>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {(mode === 'foot' ? [3, 5, 8, 10, 15, 21] : [20, 30, 50, 75]).map((k) => <Chip key={k} label={`${k} km`} active={km === k} onPress={() => setKm(k)} />)}
        </View>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          <Chip label="Laufen" active={mode === 'foot'} onPress={() => { setMode('foot'); setKm(5); }} />
          <Chip label="Rad" active={mode === 'bike'} onPress={() => { setMode('bike'); setKm(30); }} />
        </View>
        <Button title={busy ? 'Plane …' : 'Runden vorschlagen'} icon="compass-outline" onPress={go} disabled={busy} />
        <Text style={[styles.muted, { fontSize: 12 }]}>Start und Ziel sind dein aktueller Standort. Die App schlägt 3 Runden in verschiedene Richtungen vor, entlang von Wegen aus OpenStreetMap.</Text>
      </Card>
      {msg && <Text style={[styles.text, { color: colors.primaryText }]}>{msg}</Text>}
      {ideas.map((it) => (
        <Card key={it.deg}>
          <MapTrack track={[]} plan={it.line} height={220} />
          <Text style={styles.h2}>{fmt(Math.round(it.dist / 100) / 10)} km Richtung {DIRS.find((d) => d[0] === it.deg)?.[1]}</Text>
          {it.up !== null && <Text style={styles.muted}>{it.up} m bergauf</Text>}
          <View style={styles.row}>
            <Button title="Jetzt laufen" icon="play" small onPress={() => save(it, true)} style={{ flex: 1 }} />
            <Button title="Speichern" icon="bookmark-outline" small variant="secondary" onPress={() => save(it, false)} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}
      <Text style={[styles.muted, { fontSize: 11 }]}>Wege: routing.openstreetmap.de (© OpenStreetMap), Höhe: Open-Meteo.</Text>
    </Screen>
  );
}
