import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';

import { MapLayer, MapOverlay, useStore } from '@/lib/store';
import { activeSources, LAYERS, OVERLAYS, precacheAreas, previewTiles, TileSource } from './mapLayers';
import { tileSource } from './tileSource';
import { tap } from './motion';
import { colors } from './ui';

const SIZE = 76;

function Thumb({ sources, here, on, accent, bg, icon }: { sources: TileSource[]; here?: { lat: number; lon: number }; on: boolean; accent: string; bg: string; icon?: string }) {
  return (
    <View style={{ width: SIZE, height: SIZE, borderRadius: 14, overflow: 'hidden', borderWidth: 2.5, borderColor: on ? accent : 'transparent', backgroundColor: bg }}>
      {previewTiles(sources, here, SIZE).map((t) => (
        <Image key={t.key} source={tileSource(t.url)} style={{ position: 'absolute', left: t.x, top: t.y, width: t.size, height: t.size, opacity: t.opacity }} />
      ))}
      {icon && (
        <View style={{ position: 'absolute', right: 5, bottom: 5, width: 24, height: 24, borderRadius: 12, backgroundColor: on ? accent : 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={(on ? 'checkmark' : icon) as ComponentProps<typeof Ionicons>['name']} size={14} color="#fff" />
        </View>
      )}
    </View>
  );
}

/** Auswahl der Hintergrundkarte und der Zusatz-Ebenen (hell oder dunkel) */
export function LayerPicker({ here, dark }: { here?: { lat: number; lon: number }; dark?: boolean }) {
  const { data, update } = useStore();
  const accent = dark ? '#FC4C02' : colors.primary;
  const text = dark ? '#FFFFFF' : colors.text;
  const muted = dark ? '#9C9CA2' : colors.muted;
  const bg = dark ? '#2A2A2C' : '#E6EBE0';
  const overlays = data.mapOverlays ?? [];
  const toggle = (k: MapOverlay) =>
    update((d) => {
      const cur = d.mapOverlays ?? [];
      return { ...d, mapOverlays: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] };
    });
  const heatSample = [LAYERS.karte.tiles[0]];
  const [offline, setOffline] = useState<string>();
  const saveHere = async () => {
    if (!here || offline?.startsWith('Lade')) return;
    setOffline('Lade Karten …');
    const r = await precacheAreas([{ ...here, r: 2000 }], activeSources(data.mapLayer, data.mapOverlays), (d, t) => setOffline(`Lade Karten … ${Math.round((d / t) * 100)} %`));
    setOffline(`${r.ok} Kartenstücke gespeichert. Diese Gegend geht jetzt auch ohne Netz.`);
  };
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: muted, fontSize: 12, fontWeight: '700' }}>KARTE</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {(Object.keys(LAYERS) as MapLayer[]).map((k) => {
          const on = (data.mapLayer ?? 'karte') === k;
          return (
            <Pressable key={k} onPress={() => update((d) => ({ ...d, mapLayer: k }))} style={({ pressed }) => [{ width: '33.33%', alignItems: 'center', gap: 6 }, tap(pressed)]} accessibilityRole="button" accessibilityLabel={LAYERS[k].label} accessibilityState={{ selected: on }}>
              <Thumb sources={LAYERS[k].tiles} here={here} on={on} accent={accent} bg={bg} />
              <Text style={{ color: on ? accent : text, fontSize: 13, fontWeight: on ? '700' : '400' }}>{LAYERS[k].label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: muted, fontSize: 12, fontWeight: '700' }}>EBENEN DARÜBER</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {(Object.keys(OVERLAYS) as MapOverlay[]).map((k) => {
          const on = overlays.includes(k);
          const o = OVERLAYS[k];
          return (
            <Pressable key={k} onPress={() => toggle(k)} style={({ pressed }) => [{ width: '25%', alignItems: 'center', gap: 6 }, tap(pressed)]} accessibilityRole="switch" accessibilityLabel={o.label} accessibilityState={{ checked: on }}>
              <Thumb sources={[...heatSample, ...o.tiles]} here={here} on={on} accent={accent} bg={bg} icon={o.icon} />
              <Text style={{ color: on ? accent : text, fontSize: 12, fontWeight: on ? '700' : '400', textAlign: 'center' }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {Platform.OS === 'web' && here && (
        <Pressable onPress={saveHere} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: bg }, tap(pressed)]} accessibilityRole="button">
          <Ionicons name="cloud-download-outline" size={22} color={accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: text, fontWeight: '600' }}>Diese Gegend offline speichern</Text>
            <Text style={{ color: muted, fontSize: 12 }}>{offline ?? `Etwa 4 km rund um dich, Stil „${LAYERS[data.mapLayer ?? 'karte']?.label}“ samt Ebenen`}</Text>
          </View>
        </Pressable>
      )}
      <Text style={{ color: muted, fontSize: 12 }}>
        Ebenen lassen sich beliebig kombinieren. Pisten und Loipen sieht man nur in Skigebieten, Wanderwege nur wo welche markiert sind. Die Heatmap zeigt alle deine eigenen Strecken.
      </Text>
    </View>
  );
}
