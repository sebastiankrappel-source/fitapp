import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Image, PanResponder, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { MapLayer, TrackPoint, useStore } from '@/lib/store';
import { colors } from './ui';

const TILE = 256;
const esri = (s: string) => (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/${z}/${y}/${x}`;

const LAYERS: Record<MapLayer, { label: string; url: (z: number, x: number, y: number) => string; over?: ((z: number, x: number, y: number) => string)[]; credit: string }> = {
  karte: { label: 'Standard', url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, credit: '© OpenStreetMap' },
  luftbild: { label: 'Satellit', url: esri('World_Imagery'), credit: 'Luftbild © Esri, Maxar' },
  hybrid: {
    label: 'Hybrid',
    url: esri('World_Imagery'),
    over: [esri('Reference/World_Transportation'), esri('Reference/World_Boundaries_and_Places')],
    credit: 'Luftbild und Beschriftung © Esri, Maxar',
  },
};

/** Längen-/Breitengrad → Pixel auf der Weltkarte bei Zoomstufe z */
function project(lat: number, lon: number, z: number) {
  const n = TILE * 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}
/** Pixel → Längen-/Breitengrad */
function unproject(x: number, y: number, z: number) {
  const n = TILE * 2 ** z;
  const lon = (x / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return { lat, lon };
}

type LL = { lat: number; lon: number };

/**
 * Karte (OpenStreetMap / Satellit) mit der gelaufenen Strecke.
 * Ohne Strecke zeigt sie die Umgebung um `here`.
 */
export function MapTrack({
  track, height = 200, color = colors.primary, here, live, marker, others, onExpand, interactive, onTap, progress, plan, extra, radius = 16, heatColor,
}: {
  track: TrackPoint[];
  height?: number;
  color?: string;
  here?: LL;
  /** true = aktuelle Position als blauer Punkt statt Ziel-Markierung */
  live?: boolean;
  /** Markierte Stelle (z. B. aus dem Diagramm angetippt) */
  marker?: LL | null;
  /** Weitere Strecken, dünn gezeichnet (Karte mit allen Läufen) */
  others?: TrackPoint[][];
  /** Knopf zum Vergrößern */
  onExpand?: () => void;
  /** Verschieben und Zoomen erlaubt */
  interactive?: boolean;
  /** Tippen auf die Karte (z. B. Routenplaner) */
  onTap?: (p: LL) => void;
  /** Wiedergabe: nur bis zu diesem Anteil zeichnen (0–1) */
  progress?: number;
  /** Geplante Route (gestrichelt) */
  plan?: LL[];
  /** Markierte Teilstrecke (z. B. Segment) */
  extra?: LL[];
  radius?: number;
  heatColor?: string;
}) {
  const [width, setWidth] = useState(0);
  const [dz, setDz] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef({ x: 0, y: 0, moved: false });
  const view = useRef<{ left: number; top: number; z: number } | null>(null);
  const { data, update } = useStore();
  const layer = LAYERS[data.mapLayer] ?? LAYERS.karte;
  const own = track.length ? track : here ? [{ ...here, t: 0, seg: 0 }] : [];
  const pts: LL[] = [...own, ...(others?.length ? others.flat() : []), ...(plan ?? []), ...(extra ?? [])];

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
      onPanResponderGrant: () => (drag.current.moved = false),
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) + Math.abs(g.dy) > 6) drag.current.moved = true;
        if (interactiveRef.current) setPan({ x: drag.current.x + g.dx, y: drag.current.y + g.dy });
      },
      onPanResponderRelease: (e, g) => {
        if (!drag.current.moved && tapRef.current && view.current) {
          const { locationX, locationY } = e.nativeEvent;
          const v = view.current;
          tapRef.current(unproject(v.left + locationX, v.top + locationY, v.z));
        }
        drag.current.x += interactiveRef.current ? g.dx : 0;
        drag.current.y += interactiveRef.current ? g.dy : 0;
      },
    }),
  ).current;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const tapRef = useRef(onTap);
  tapRef.current = onTap;

  let content = null;
  if (width > 0) {
    const fit = pts.length ? pts : [{ lat: 51.16, lon: 10.45 }];
    const lats = fit.map((p) => p.lat);
    const lons = fit.map((p) => p.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const pad = 24;

    // Größte Zoomstufe, bei der die ganze Strecke hineinpasst
    let z0 = 17;
    for (; z0 > 3; z0--) {
      const a = project(maxLat, minLon, z0);
      const b = project(minLat, maxLon, z0);
      if (b.x - a.x <= width - 2 * pad && b.y - a.y <= height - 2 * pad) break;
    }
    if (pts.length === 1) z0 = 16;
    if (!pts.length) z0 = 5;
    const z = Math.max(2, Math.min(19, z0 + dz));
    const c0 = project((minLat + maxLat) / 2, (minLon + maxLon) / 2, z);
    const left = c0.x - width / 2 - pan.x;
    const top = c0.y - height / 2 - pan.y;
    view.current = { left, top, z };

    const tiles: { key: string; x: number; y: number; url: string }[] = [];
    const max = 2 ** z;
    const urls = [layer.url, ...(layer.over ?? [])];
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
        if (ty < 0 || ty >= max) continue;
        const wx = ((tx % max) + max) % max;
        urls.forEach((u, li) => tiles.push({ key: `${li}-${tx}-${ty}`, x: tx * TILE - left, y: ty * TILE - top, url: u(z, wx, ty) }));
      }
    }

    const toPx = (p: LL) => {
      const q = project(p.lat, p.lon, z);
      return { x: q.x - left, y: q.y - top };
    };
    const lines = (tr: (LL & { seg?: number })[]) => {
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
    const shown = progress === undefined ? own : own.slice(0, Math.max(1, Math.round(own.length * progress)));
    const segments = lines(shown);
    const ghost = progress !== undefined ? lines(own) : [];
    const first = own.length ? toPx(own[0]) : null;
    const last = shown.length ? toPx(shown[shown.length - 1]) : null;
    const planLine = plan && plan.length > 1 ? lines(plan)[0] : null;
    const extraLine = extra && extra.length > 1 ? lines(extra)[0] : null;

    content = (
      <>
        {tiles.map((t) => (
          <Image key={t.key} source={{ uri: t.url }} style={{ position: 'absolute', left: t.x, top: t.y, width: TILE, height: TILE }} />
        ))}
        <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
          {otherLines.map((s, i) => (
            <Polyline key={`o${i}`} points={s} fill="none" stroke={heatColor ?? color} strokeOpacity={0.35} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {planLine && <Polyline points={planLine} fill="none" stroke="#4F46E5" strokeWidth={4} strokeDasharray="8,6" strokeLinejoin="round" strokeLinecap="round" />}
          {ghost.map((s, i) => (
            <Polyline key={`g${i}`} points={s} fill="none" stroke={color} strokeOpacity={0.3} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {track.length > 1 &&
            segments.map((s, i) => (
              <Polyline key={i} points={s} fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
            ))}
          {extraLine && <Polyline points={extraLine} fill="none" stroke="#F59E0B" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />}
          {plan && plan.map((p, i) => {
            const q = toPx(p);
            return i === 0 || i === plan.length - 1 ? <Circle key={`p${i}`} cx={q.x} cy={q.y} r={6} fill={i ? '#DC2626' : '#15803D'} stroke="#fff" strokeWidth={2} /> : null;
          })}
          {track.length > 1 && first && <Circle cx={first.x} cy={first.y} r={6} fill="#15803D" stroke="#fff" strokeWidth={2} />}
          {!last ? null : live || track.length < 2 || progress !== undefined ? (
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

  const btn = { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center' as const, justifyContent: 'center' as const };
  const zoom = (d: number) => {
    const f = 2 ** d;
    setDz(dz + d);
    drag.current.x *= f;
    drag.current.y *= f;
    setPan({ x: drag.current.x, y: drag.current.y });
  };
  const handlers = interactive || onTap ? responder.panHandlers : {};

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: '#DDE3D6' }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} {...handlers}>
        {content}
      </View>
      {!pts.length && !onTap && (
        <Text pointerEvents="none" style={{ position: 'absolute', top: height / 2 - 10, width: '100%', textAlign: 'center', color: '#5B6070' }}>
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
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? '#4F46E5' : 'transparent' }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: on ? '#fff' : '#333' }}>{LAYERS[k].label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ position: 'absolute', right: 8, top: 8, gap: 8 }}>
        {onExpand && (
          <Pressable onPress={onExpand} style={btn} accessibilityLabel="Karte vergrößern">
            <Ionicons name="expand" size={18} color="#222" />
          </Pressable>
        )}
        {interactive && (
          <>
            <Pressable onPress={() => zoom(1)} style={btn} accessibilityLabel="Hineinzoomen"><Ionicons name="add" size={20} color="#222" /></Pressable>
            <Pressable onPress={() => zoom(-1)} style={btn} accessibilityLabel="Herauszoomen"><Ionicons name="remove" size={20} color="#222" /></Pressable>
            <Pressable onPress={() => { setDz(0); setPan({ x: 0, y: 0 }); drag.current.x = 0; drag.current.y = 0; }} style={btn} accessibilityLabel="Zentrieren"><Ionicons name="locate" size={18} color="#222" /></Pressable>
          </>
        )}
      </View>
      <Text pointerEvents="none" style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 10, color: '#333', backgroundColor: 'rgba(255,255,255,0.7)', paddingHorizontal: 4, borderRadius: 4 }}>
        {layer.credit}
      </Text>
    </View>
  );
}
