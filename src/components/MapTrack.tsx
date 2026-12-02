import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { MapLayer, TrackPoint, useStore } from '@/lib/store';
import { colors } from './ui';

const TILE = 256;

const LAYERS: Record<MapLayer, { label: string; url: (z: number, x: number, y: number) => string; credit: string }> = {
  karte: { label: 'Karte', url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, credit: '© OpenStreetMap' },
  luftbild: {
    label: 'Luftbild',
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    credit: 'Luftbild © Esri, Maxar, Earthstar Geographics',
  },
};

/** Längen-/Breitengrad → Pixel auf der Weltkarte bei Zoomstufe z */
function project(lat: number, lon: number, z: number) {
  const n = TILE * 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}

/**
 * Karte (OpenStreetMap) mit der gelaufenen Strecke.
 * Ohne Strecke zeigt sie die Umgebung um `here`.
 */
export function MapTrack({ track, height = 200, color = colors.primary, here, live, marker, others }: {
  track: TrackPoint[];
  height?: number;
  color?: string;
  here?: { lat: number; lon: number };
  /** true = aktuelle Position als blauer Punkt statt Ziel-Markierung */
  live?: boolean;
  /** Markierte Stelle (z. B. aus dem Diagramm angetippt) */
  marker?: { lat: number; lon: number } | null;
  /** Weitere Strecken, dünn gezeichnet (Karte mit allen Läufen) */
  others?: TrackPoint[][];
}) {
  const [width, setWidth] = useState(0);
  const { data, update } = useStore();
  const layer = LAYERS[data.mapLayer] ?? LAYERS.karte;
  const own = track.length ? track : here ? [{ ...here, t: 0, seg: 0 }] : [];
  const pts = others?.length ? [...own, ...others.flat()] : own;

  let content = null;
  if (width > 0 && pts.length) {
    const lats = pts.map((p) => p.lat);
    const lons = pts.map((p) => p.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const pad = 24;

    // Größte Zoomstufe, bei der die ganze Strecke hineinpasst
    let z = 17;
    for (; z > 3; z--) {
      const a = project(maxLat, minLon, z);
      const b = project(minLat, maxLon, z);
      if (b.x - a.x <= width - 2 * pad && b.y - a.y <= height - 2 * pad) break;
    }
    if (pts.length === 1) z = 16;
    const c = project((minLat + maxLat) / 2, (minLon + maxLon) / 2, z);
    const left = c.x - width / 2;
    const top = c.y - height / 2;

    const tiles: { key: string; x: number; y: number; url: string }[] = [];
    const max = 2 ** z;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
        if (ty < 0 || ty >= max) continue;
        const wx = ((tx % max) + max) % max;
        tiles.push({ key: `${tx}-${ty}`, x: tx * TILE - left, y: ty * TILE - top, url: layer.url(z, wx, ty) });
      }
    }

    const toPx = (p: { lat: number; lon: number }) => {
      const q = project(p.lat, p.lon, z);
      return { x: q.x - left, y: q.y - top };
    };
    const lines = (tr: TrackPoint[]) => {
      const out: string[] = [];
      tr.forEach((p, i) => {
        const q = toPx(p);
        const s = `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
        if (i === 0 || p.seg !== tr[i - 1].seg) out.push(s);
        else out[out.length - 1] += ` ${s}`;
      });
      return out;
    };
    const otherLines = (others ?? []).flatMap((tr) => lines(tr.filter((_, i) => i % 3 === 0)));
    const mk = marker ? toPx(marker) : null;
    const px = own.map((p) => {
      const q = project(p.lat, p.lon, z);
      return { x: q.x - left, y: q.y - top, seg: p.seg };
    });
    const segments: string[] = [];
    px.forEach((p, i) => {
      const s = `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      if (i === 0 || p.seg !== px[i - 1].seg) segments.push(s);
      else segments[segments.length - 1] += ` ${s}`;
    });
    const first = px[0];
    const last = px[px.length - 1];

    content = (
      <>
        {tiles.map((t) => (
          <Image key={t.key} source={{ uri: t.url }} style={{ position: 'absolute', left: t.x, top: t.y, width: TILE, height: TILE }} />
        ))}
        <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
          {otherLines.map((s, i) => (
            <Polyline key={`o${i}`} points={s} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {track.length > 1 &&
            segments.map((s, i) => (
              <Polyline key={i} points={s} fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
            ))}
          {track.length > 1 && <Circle cx={first.x} cy={first.y} r={6} fill="#15803D" stroke="#fff" strokeWidth={2} />}
          {!last ? null : live || track.length < 2 ? (
            <>
              <Circle cx={last.x} cy={last.y} r={13} fill="#4F8CFF" opacity={0.3} />
              <Circle cx={last.x} cy={last.y} r={7} fill="#4F8CFF" stroke="#fff" strokeWidth={3} />
            </>
          ) : (
            <Circle cx={last.x} cy={last.y} r={6} fill="#DC2626" stroke="#fff" strokeWidth={2} />
          )}
          {mk && <Circle cx={mk.x} cy={mk.y} r={8} fill="#111827" stroke="#fff" strokeWidth={3} />}
        </Svg>
      </>
    );
  }

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, borderRadius: 16, overflow: 'hidden', backgroundColor: '#DDE3D6' }}
    >
      {content}
      {!pts.length && (
        <Text style={{ position: 'absolute', top: height / 2 - 10, width: '100%', textAlign: 'center', color: '#5B6070' }}>
          Warte auf GPS …
        </Text>
      )}
      <View style={{ position: 'absolute', left: 8, top: 8, flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, padding: 3 }}>
        {(Object.keys(LAYERS) as MapLayer[]).map((k) => {
          const on = (data.mapLayer ?? 'karte') === k;
          return (
            <Pressable
              key={k}
              onPress={() => update((d) => ({ ...d, mapLayer: k }))}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? '#4F46E5' : 'transparent' }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#fff' : '#333' }}>{LAYERS[k].label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 10, color: '#333', backgroundColor: 'rgba(255,255,255,0.7)', paddingHorizontal: 4, borderRadius: 4 }}>
        {layer.credit}
      </Text>
    </View>
  );
}
