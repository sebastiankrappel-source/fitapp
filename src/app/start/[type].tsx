import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChosenProgram, IntervalPicker } from '@/components/Intervals';
import { MapTrack } from '@/components/MapTrack';
import { SensorCard } from '@/components/SensorCard';
import { SportIcon } from '@/components/SportIcon';
import {
  DarkRow, ExpandedStats, K, LayersSheet, RoundBtn, SensorSheet, SettingsSheet, Sheet, StatCard, useRunValues,
} from '@/components/StravaRun';
import { Button, Card, confirmAction, EmptyState, Screen, styles } from '@/components/ui';
import { gpsLabel, useGpsPreview } from '@/lib/gpsPreview';
import { useRecorder } from '@/lib/recorder';
import { useSensors } from '@/lib/sensors';
import { SPORTS } from '@/lib/sports';
import { requestMotionPermission } from '@/lib/cadence';
import { PRESETS } from '@/lib/intervals';
import { SportType, useStore } from '@/lib/store';
import { toLL } from '@/lib/geo';
import { fmt } from '@/lib/format';

type SheetName = null | 'layers' | 'settings' | 'sensor' | 'interval' | 'shoe' | 'route' | 'sport';

/** Vor dem Start, aufgebaut wie in der Strava-App: Karte über den ganzen Bildschirm, Werte-Karte, unten Sportart · Start · Route. */
export default function StartScreen() {
  const { type, iv, note, route } = useLocalSearchParams<{ type: SportType; iv?: string; note?: string; route?: string }>();
  const { data } = useStore();
  const preset = PRESETS.find((p) => p.id === iv);
  const [program, setProgram] = useState<ChosenProgram>(preset ? { name: preset.name, steps: preset.steps } : null);
  const shoes = data.shoes.filter((x) => !x.retired);
  const [shoeId, setShoeId] = useState<string | undefined>(data.defaultShoe);
  const [routeId, setRouteId] = useState<string | undefined>(route);
  const chosen = data.routes.find((r) => r.id === routeId);
  const sport = SPORTS[type as SportType];
  const rec = useRecorder();
  const sensors = useSensors();
  const gps = useGpsPreview(!!sport?.gps && !rec.active, sensors.demo);
  const v = useRunValues(null, (sport ? type : 'run') as SportType);
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [H, setH] = useState(winH);
  const [bottomH, setBottomH] = useState(300);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [reset, setReset] = useState(0);
  // „GPS-Ortung erfolgreich“ kurz grün zeigen, sobald das Signal gut ist (wie Strava)
  const [okFlash, setOkFlash] = useState(false);
  const wasOk = useRef(false);
  useEffect(() => {
    if (gps.state === 'ok' && !wasOk.current) {
      wasOk.current = true;
      setOkFlash(true);
      const t = setTimeout(() => setOkFlash(false), 4000);
      return () => clearTimeout(t);
    }
  }, [gps.state]);

  // Blatt unten: nach oben wischen zeigt mehr Optionen, nach unten wieder weniger
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_, g) => {
        if (g.dy < -20) setMore(true);
        else if (g.dy > 20) setMore(false);
      },
    }),
  ).current;

  if (!sport) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" text="Diese Sportart gibt es nicht." />
      </Screen>
    );
  }

  const go = () => rec.start(type as SportType, undefined, { replace: true, interval: program ?? undefined, shoeId, routeId });
  const start = () => {
    // iPhone fragt beim ersten Mal nach dem Bewegungssensor (für die Schrittfrequenz)
    if (sport.pace) void requestMotionPermission();
    if (rec.active) return router.replace('/record');
    if (sport.gps && gps.state !== 'ok' && !sensors.demo) {
      confirmAction(
        'GPS noch nicht bereit',
        'Ohne gutes GPS-Signal fehlen am Anfang Strecke und Tempo. Trotzdem starten?',
        'Starten',
        go,
      );
    } else go();
  };

  // Indoor-Sportarten: keine Karte, nur Puls und Zeit
  if (!sport.gps) {
    return (
      <>
        <Stack.Screen options={{ title: sport.label }} />
        <Screen>
          <View style={[styles.row, { gap: 12 }]}>
            <SportIcon type={type as SportType} size={28} />
            <Text style={[styles.muted, { flex: 1 }]}>Indoor: Es werden Zeit und Puls aufgezeichnet.</Text>
          </View>
          {note ? (
            <Card>
              <Text style={styles.h2}>Heute laut Plan</Text>
              <Text style={styles.text}>{note}</Text>
            </Card>
          ) : null}
          <SensorCard compact />
          <Button title={rec.active ? 'Zum laufenden Training' : 'Start'} icon="play" onPress={start} style={{ paddingVertical: 18 }} />
        </Screen>
      </>
    );
  }

  const label = gpsLabel(gps.state, gps.fix?.acc);
  const title =
    rec.active ? 'Training läuft'
    : gps.state === 'ok' ? (okFlash ? 'GPS-Ortung erfolgreich' : sport.label)
    : gps.state === 'weak' ? `GPS ungenau (±${Math.round(gps.fix?.acc ?? 0)} m)`
    : label.text;
  const titleColor = gps.state === 'ok' ? (okFlash ? K.green : K.text) : gps.state === 'weak' || gps.state === 'searching' ? K.yellow : K.red;
  const shoe = shoes.find((x) => x.id === shoeId);
  const gpsSports = (Object.keys(SPORTS) as SportType[]).filter((t) => SPORTS[t].gps);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/training'));
  const mapTop = insets.top + 10;

  return (
    <View style={{ flex: 1, backgroundColor: K.bg }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
        <MapTrack
          track={[]}
          here={gps.fix ?? undefined}
          height={H}
          color={sport.color}
          live
          follow
          bare
          interactive
          radius={0}
          centerY={Math.max(120, (H - bottomH) / 2 + 20)}
          zoomDelta={zoom}
          resetKey={reset}
          creditTop={mapTop + 52}
          plan={chosen?.points.map(toLL)}
        />
      </View>

      {/* oben links: zurück; rechts: Kartentypen, Zoom, Position */}
      <View style={{ position: 'absolute', left: 14, top: mapTop }}>
        <RoundBtn icon="chevron-back" label="Zurück" onPress={back} />
      </View>
      {note ? (
        <View style={{ position: 'absolute', left: 66, right: 66, top: mapTop, backgroundColor: 'rgba(24,24,26,0.92)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ color: K.muted, fontSize: 11, fontWeight: '700' }}>HEUTE LAUT PLAN</Text>
          <Text style={{ color: K.text, fontSize: 13 }} numberOfLines={2}>{note}</Text>
        </View>
      ) : null}
      <View style={{ position: 'absolute', right: 14, top: mapTop, gap: 10 }}>
        <RoundBtn icon="layers-outline" label="Kartentypen" onPress={() => setSheet('layers')} />
        <RoundBtn icon="add" label="Hineinzoomen" onPress={() => setZoom(Math.min(3, zoom + 1))} />
        <RoundBtn icon="remove" label="Herauszoomen" onPress={() => setZoom(Math.max(-6, zoom - 1))} />
        <RoundBtn icon="locate" label="Zu meiner Position" onPress={() => { setZoom(0); setReset(reset + 1); }} />
      </View>

      {/* Werte-Karte und Blatt unten */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} onLayout={(e) => setBottomH(e.nativeEvent.layout.height)} pointerEvents="box-none">
        <View style={{ marginHorizontal: 10, marginBottom: 10 }}>
          <StatCard v={v} title={title} titleColor={titleColor} onExpand={() => setExpanded(true)} />
        </View>
        <View {...swipe.panHandlers} style={{ backgroundColor: K.sheet, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingBottom: insets.bottom + 10 }}>
          <Pressable onPress={() => setMore(!more)} accessibilityLabel={more ? 'Weniger Optionen' : 'Mehr Optionen'} style={{ alignItems: 'center', paddingVertical: 9 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: '#48484A' }} />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-around', paddingHorizontal: 12 }}>
            <BarBtn label={sport.label} onPress={() => setSheet('sport')} badge>
              <MaterialCommunityIcons name={sport.icon} size={26} color={K.orange} />
            </BarBtn>
            <Pressable onPress={start} accessibilityRole="button" accessibilityLabel="Start" style={{ alignItems: 'center', gap: 6, width: 100 }}>
              <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: K.orange, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="play" size={34} color="#fff" style={{ marginLeft: 4 }} />
              </View>
              <Text style={{ color: K.orange, fontWeight: '700', fontSize: 13 }}>{rec.active ? 'Zum Training' : 'Start'}</Text>
            </Pressable>
            <BarBtn label={chosen ? chosen.name : 'Route hinzufügen'} onPress={() => setSheet('route')} active={!!chosen}>
              <MaterialCommunityIcons name="map-marker-path" size={26} color={chosen ? K.orange : K.text} />
            </BarBtn>
          </View>
          {more && (
            <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
              {sport.pace && (
                <DarkRow icon="timer-outline" title="Intervalle" sub="Freier Lauf oder Intervall-Programm" value={program ? program.name : 'Freier Lauf'} onPress={() => setSheet('interval')} />
              )}
              {sport.pace && shoes.length > 0 && (
                <DarkRow icon="footsteps-outline" title="Schuh" sub="Kilometer werden dem Schuh gutgeschrieben" value={shoe ? shoe.name : 'Kein Schuh'} onPress={() => setSheet('shoe')} />
              )}
              <DarkRow
                icon="heart-outline"
                title="Sensor hinzufügen"
                sub="Pulsgurt verbinden"
                value={sensors.status === 'connected' ? sensors.deviceName ?? 'Verbunden' : 'Kein Sensor'}
                onPress={() => setSheet('sensor')}
              />
              <DarkRow icon="settings-outline" title="Einstellungen" sub="Audio-Hinweise, Auto-Pause, Pulszone, Routenwarnungen" onPress={() => setSheet('settings')} />
            </View>
          )}
        </View>
      </View>

      {expanded && <ExpandedStats v={v} onCollapse={() => setExpanded(false)} />}

      <LayersSheet open={sheet === 'layers'} onClose={() => setSheet(null)} here={gps.fix ?? undefined} />
      <SettingsSheet open={sheet === 'settings'} onClose={() => setSheet(null)} onSensor={() => setSheet('sensor')} onRoute={() => setSheet('route')} hasRoute={!!chosen} />
      <SensorSheet open={sheet === 'sensor'} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'interval'} onClose={() => setSheet(null)} title="Intervalle">
        <IntervalPicker value={program} onChange={setProgram} />
      </Sheet>
      <Sheet open={sheet === 'shoe'} onClose={() => setSheet(null)} title="Schuh">
        <View>
          <DarkRow icon="close-circle-outline" title="Kein Schuh" onPress={() => { setShoeId(undefined); setSheet(null); }} right={!shoeId ? <Ionicons name="checkmark" size={20} color={K.orange} /> : <View />} />
          {shoes.map((x) => (
            <DarkRow key={x.id} icon="footsteps-outline" title={x.name} onPress={() => { setShoeId(x.id); setSheet(null); }} right={shoeId === x.id ? <Ionicons name="checkmark" size={20} color={K.orange} /> : <View />} />
          ))}
        </View>
      </Sheet>
      <Sheet open={sheet === 'route'} onClose={() => setSheet(null)} title="Route hinzufügen">
        {data.routes.length === 0 ? (
          <Text style={{ color: K.muted }}>Du hast noch keine Routen. Lege zuerst im Routenplaner eine Route an, dann kannst du ihr hier folgen.</Text>
        ) : (
          <View>
            <DarkRow icon="close-circle-outline" title="Ohne Route" onPress={() => { setRouteId(undefined); setSheet(null); }} right={!routeId ? <Ionicons name="checkmark" size={20} color={K.orange} /> : <View />} />
            {data.routes.map((r) => (
              <DarkRow
                key={r.id}
                icon="git-branch-outline"
                title={r.name}
                sub={`${fmt(Math.round(r.dist / 100) / 10)} km`}
                onPress={() => { setRouteId(r.id); setSheet(null); }}
                right={routeId === r.id ? <Ionicons name="checkmark" size={20} color={K.orange} /> : <View />}
              />
            ))}
          </View>
        )}
        <Text style={{ color: K.muted, fontSize: 12 }}>Die Route ist auf der Karte gestrichelt. Weichst du mehr als 50 m ab, sagt die App Bescheid.</Text>
      </Sheet>
      <Sheet open={sheet === 'sport'} onClose={() => setSheet(null)} title="Wähle eine Sportart aus">
        <View>
          {gpsSports.map((t) => (
            <Pressable
              key={t}
              onPress={() => { setSheet(null); router.setParams({ type: t }); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: K.line }}
            >
              <MaterialCommunityIcons name={SPORTS[t].icon} size={22} color={K.text} />
              <Text style={{ flex: 1, color: K.text, fontSize: 15 }}>{SPORTS[t].label}</Text>
              {t === type && <Ionicons name="checkmark" size={20} color={K.orange} />}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

/** Runder Knopf in der unteren Leiste (Sportart, Route) */
function BarBtn({ label, onPress, children, badge, active }: { label: string; onPress: () => void; children: React.ReactNode; badge?: boolean; active?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ alignItems: 'center', gap: 6, width: 100, paddingTop: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: K.raised, alignItems: 'center', justifyContent: 'center' }}>
        {children}
        {badge && (
          <View style={{ position: 'absolute', right: -2, top: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: K.orange, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: K.sheet }}>
            <Ionicons name="checkmark" size={12} color="#fff" />
          </View>
        )}
      </View>
      <Text style={{ color: active ? K.orange : K.text, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}
