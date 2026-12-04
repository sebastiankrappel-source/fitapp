import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { MapTrack } from '@/components/MapTrack';
import { Button, Card, Chip, colors, confirmDelete, EmptyState, Input, Screen, Segmented, styles } from '@/components/ui';
import { climbOf, LL, leaderboard, lineDistance, routeBetween, thin, toLL, toPair } from '@/lib/geo';
import { activeSources, corridor, LAYERS, precacheAreas } from '@/components/mapLayers';
import { fmt, formatDuration } from '@/lib/format';
import { newId, useStore } from '@/lib/store';

/** Routen planen und speichern, Segmente mit eigener Bestenliste, Karten offline speichern */
export default function RoutesScreen() {
  const [tab, setTab] = useState<'routen' | 'planen' | 'segmente'>('routen');
  return (
    <Screen>
      <Segmented options={[{ value: 'routen', label: 'Routen' }, { value: 'planen', label: 'Planen' }, { value: 'segmente', label: 'Segmente' }]} value={tab} onChange={setTab} />
      {tab === 'routen' && <RouteList onPlan={() => setTab('planen')} />}
      {tab === 'planen' && <Planner onSaved={() => setTab('routen')} />}
      {tab === 'segmente' && <SegmentList />}
    </Screen>
  );
}

function RouteList({ onPlan }: { onPlan: () => void }) {
  const { data, update } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [offline, setOffline] = useState<string>();
  const home = data.workouts.slice().reverse().find((w) => w.track.length)?.track[0];

  const style = LAYERS[data.mapLayer]?.label ?? 'Modern';
  const save = async (areas: { lat: number; lon: number; r: number }[], what: string) => {
    setOffline('Lade Karten …');
    const r = await precacheAreas(areas, activeSources(data.mapLayer, data.mapOverlays), (d, t) => setOffline(`Lade Karten … ${Math.round((d / t) * 100)} %`));
    setOffline(`${r.ok} von ${r.total} Kartenstücken ${what} gespeichert (Stil „${style}“). Sie funktionieren jetzt auch ohne Netz.`);
  };
  const saveOffline = () => (home ? save([{ ...home, r: 2000 }], 'rund um deinen Startpunkt') : setOffline('Erst nach dem ersten Lauf mit GPS möglich.'));
  const saveRoutes = () =>
    data.routes.length ? save(data.routes.flatMap((r) => corridor(r.points.map(toLL))), 'entlang deiner Routen') : setOffline('Noch keine Route gespeichert.');

  return (
    <>
      {data.routes.length === 0 && <EmptyState icon="map-outline" text="Noch keine Routen. Plane eine unter „Planen“ oder speichere einen Lauf als Route (⋯ in der Auswertung)." />}
      {data.routes.map((r) => (
        <Card key={r.id}>
          <Pressable onPress={() => setOpen(open === r.id ? null : r.id)} style={[styles.row, { justifyContent: 'space-between' }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.h2}>{r.name}</Text>
              <Text style={styles.muted}>{fmt(Math.round(r.dist / 100) / 10)} km{r.up ? ` · ${r.up} m bergauf` : ''}</Text>
            </View>
            <Ionicons name={open === r.id ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
          </Pressable>
          {open === r.id && (
            <>
              <MapTrack track={[]} plan={r.points.map(toLL)} height={220} />
              <View style={styles.row}>
                <Button title="Laufen" icon="walk-outline" small onPress={() => router.push(`/start/run?route=${r.id}`)} style={{ flex: 1 }} />
                <Button title="Radfahren" icon="bicycle-outline" small variant="secondary" onPress={() => router.push(`/start/ride?route=${r.id}`)} style={{ flex: 1 }} />
              </View>
              <Button title="Route löschen" variant="ghost" small onPress={() => confirmDelete('Route löschen?', r.name, () => update((d) => ({ ...d, routes: d.routes.filter((x) => x.id !== r.id) })))} />
            </>
          )}
        </Card>
      ))}
      <Button title="Neue Route planen" icon="add" variant="secondary" onPress={onPlan} />
      <Button title="Runde vorschlagen lassen" icon="compass-outline" variant="secondary" onPress={() => router.push('/route-ideas')} />
      {Platform.OS === 'web' && (
        <Card>
          <SecLabel>Karten offline</SecLabel>
          <Text style={styles.muted}>Speichert die Karte im gewählten Stil „{style}“ samt Ebenen, damit sie auch ohne Netz angezeigt wird. Einmal angesehene Karten bleiben ohnehin gespeichert. Den Stil wählst du auf jeder Karte über das Ebenen-Symbol.</Text>
          <Button title="Meine Gegend speichern (etwa 4 km)" icon="download-outline" small variant="secondary" onPress={saveOffline} />
          <Button title="Entlang meiner Routen speichern" icon="git-branch-outline" small variant="secondary" onPress={saveRoutes} />
          {offline && <Text style={styles.text}>{offline}</Text>}
        </Card>
      )}
    </>
  );
}

function Planner({ onSaved }: { onSaved: () => void }) {
  const { data, update } = useStore();
  const [mode, setMode] = useState<'foot' | 'bike' | 'gerade'>('foot');
  const [parts, setParts] = useState<LL[][]>([]);
  const [anchors, setAnchors] = useState<LL[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string>();
  const home = data.workouts.slice().reverse().find((w) => w.track.length)?.track[0];
  const line = parts.flat();
  const dist = lineDistance(line);

  const tap = async (p: LL) => {
    if (busy) return;
    setMsg(undefined);
    if (!anchors.length) {
      setAnchors([p]);
      setParts([[p]]);
      return;
    }
    const last = anchors[anchors.length - 1];
    setBusy(true);
    try {
      const seg = mode === 'gerade' ? [last, p] : await routeBetween(last, p, mode);
      setAnchors([...anchors, p]);
      setParts([...parts, seg]);
    } catch (e) {
      setMsg(`${e instanceof Error ? e.message : 'Fehler'} Ich verbinde gerade.`);
      setAnchors([...anchors, p]);
      setParts([...parts, [last, p]]);
    } finally {
      setBusy(false);
    }
  };
  const undo = () => {
    setAnchors(anchors.slice(0, -1));
    setParts(parts.slice(0, -1));
  };
  const backHome = () => anchors.length > 1 && tap(anchors[0]);
  const save = async () => {
    if (line.length < 2) return;
    setBusy(true);
    const up = await climbOf(line);
    update((d) => ({
      ...d,
      routes: [...d.routes, { id: newId(), name: name.trim() || `Route ${d.routes.length + 1}`, points: thin(line, 400).map(toPair), dist: Math.round(dist), up: up ?? undefined, created: new Date().toISOString() }],
    }));
    setBusy(false);
    onSaved();
  };

  return (
    <>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Chip label="Zu Fuß" active={mode === 'foot'} onPress={() => setMode('foot')} />
        <Chip label="Rad" active={mode === 'bike'} onPress={() => setMode('bike')} />
        <Chip label="Gerade Linie" active={mode === 'gerade'} onPress={() => setMode('gerade')} />
      </View>
      <MapTrack track={[]} here={home} plan={line.length > 1 ? line : undefined} extra={anchors.length === 1 ? [anchors[0], anchors[0]] : undefined} height={420} interactive onTap={tap} />
      <Text style={styles.muted}>
        {anchors.length === 0 ? 'Tippe auf die Karte, um den Start zu setzen. Dann tippe die nächsten Punkte, die App folgt den Wegen.' : `${fmt(Math.round(dist / 100) / 10)} km · ${anchors.length} Punkte${busy ? ' · suche Weg …' : ''}`}
      </Text>
      {msg && <Text style={{ color: colors.danger }}>{msg}</Text>}
      <View style={styles.row}>
        <Button title="Zurück" icon="arrow-undo-outline" small variant="secondary" onPress={undo} disabled={!anchors.length} style={{ flex: 1 }} />
        <Button title="Zum Start" icon="refresh" small variant="secondary" onPress={backHome} disabled={anchors.length < 2} style={{ flex: 1 }} />
        <Button title="Leeren" small variant="ghost" onPress={() => { setAnchors([]); setParts([]); }} disabled={!anchors.length} />
      </View>
      {line.length > 1 && (
        <Card>
          <Input value={name} onChangeText={setName} placeholder="Name der Route" />
          <Button title={busy ? 'Speichere …' : 'Route speichern'} icon="bookmark-outline" onPress={save} disabled={busy} />
        </Card>
      )}
      <Text style={[styles.muted, { fontSize: 11 }]}>Wege: routing.openstreetmap.de (© OpenStreetMap), Höhe: Open-Meteo.</Text>
    </>
  );
}

function SegmentList() {
  const { data, update } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  if (!data.segments.length)
    return <EmptyState icon="flag-outline" text="Noch keine Segmente. Öffne einen Lauf, tippe auf ⋯ › Segment anlegen und wähle das Stück aus, z. B. einen Anstieg." />;
  return (
    <>
      {data.segments.map((s) => {
        const lb = open === s.id ? leaderboard(data, s) : [];
        return (
          <Card key={s.id}>
            <Pressable onPress={() => setOpen(open === s.id ? null : s.id)} style={[styles.row, { justifyContent: 'space-between' }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.h2}>{s.name}</Text>
                <Text style={styles.muted}>{fmt(Math.round(s.dist / 10) / 100)} km</Text>
              </View>
              <Ionicons name={open === s.id ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
            </Pressable>
            {open === s.id && (
              <>
                <MapTrack track={[]} extra={s.points.map(toLL)} height={180} />
                <SecLabel>Deine Bestenliste</SecLabel>
                {lb.slice(0, 10).map((x, i) => (
                  <Pressable key={x.w.id} onPress={() => router.push(`/workout/${x.w.id}`)} style={styles.row}>
                    <Text style={[styles.text, { width: 34, fontWeight: '800' }]}>{i === 0 ? '🏆' : `${i + 1}.`}</Text>
                    <Text style={[styles.text, { flex: 1 }]}>{new Date(x.w.startedAt).toLocaleDateString('de-DE')}</Text>
                    <Text style={[styles.text, { fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{formatDuration(Math.round(x.e.seconds))}</Text>
                  </Pressable>
                ))}
                {!lb.length && <Text style={styles.muted}>Noch kein Lauf über dieses Stück erkannt.</Text>}
                <Button title="Segment löschen" variant="ghost" small onPress={() => confirmDelete('Segment löschen?', s.name, () => update((d) => ({ ...d, segments: d.segments.filter((x) => x.id !== s.id) })))} />
              </>
            )}
          </Card>
        );
      })}
    </>
  );
}
