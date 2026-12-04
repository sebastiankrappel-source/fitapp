import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Polyline } from 'react-native-svg';

import { TrackPoint, useStore } from '@/lib/store';
import { openSheet } from './feedback';
import { LayerPicker } from './LayerPicker';
import { LAYERS, OVERLAYS, project, TILE, tilesFor } from './mapLayers';
import { tileSource } from './tileSource';
import Ionicons2 from '@expo/vector-icons/Ionicons';
import { anim } from './motion';
import { FIXED } from './fixed';
import { colors } from './ui';

export { LAYERS, OVERLAYS } from './mapLayers';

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
export const MapTrack = memo(function MapTrack({
  track, height = 200, color = colors.primary, here, live, marker, others, onExpand, interactive, onTap, progress, plan, extra, radius = 16, heatColor,
  bare, follow, centerY, zoomBy, resetKey, creditTop = 4,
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
  /** Ohne eigene Knöpfe (Kartenart, Zoom) – die Laufansicht hat eigene, schwebende Knöpfe */
  bare?: boolean;
  /** Der aktuellen Position folgen (wie Strava), statt die ganze Strecke einzupassen */
  follow?: boolean;
  /** Wo die Position senkrecht liegen soll (Pixel von oben), z. B. über der Werte-Karte */
  centerY?: number;
  /** Zoom-Befehl von außen (eigene Knöpfe): d = +1 näher, −1 weiter; n zählt hoch, damit jeder Druck wirkt */
  zoomBy?: { d: number; n: number };
  /** Ändert sich der Wert, springt die Karte zurück zur Position */
  resetKey?: number;
  /** Abstand des Kartennachweises von oben (nur bei bare) */
  creditTop?: number;
}) {
  const [width, setWidth] = useState(0);
  const [dz, setDz] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef({ x: 0, y: 0, moved: false });
  const view = useRef<{ left: number; top: number; z: number } | null>(null);
  const [anchor, setAnchor] = useState<LL | null>(null);
  const anchorRef = useRef<LL | null>(null);
  const followRef = useRef<LL | null>(null);
  const { data, update } = useStore();
  const layer = LAYERS[data.mapLayer] ?? LAYERS.karte;
  const overlays = (data.mapOverlays ?? []).filter((k) => OVERLAYS[k]);
  const showHeat = overlays.includes('heatmap');
  const heatTracks = useMemo(
    () => (showHeat ? data.workouts.filter((w) => w.finishedAt && w.track.length > 1).map((w) => w.track) : []),
    [showHeat, data.workouts],
  );
  const own = useMemo(() => (track.length ? track : here ? [{ ...here, t: 0, seg: 0 }] : []), [track, here?.lat, here?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ausschnitt einmal pro Strecke berechnen (ohne riesige Arrays zu kopieren)
  const box = useMemo(() => {
    let n = 0, minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    const add = (arr: LL[] | undefined) => {
      if (!arr) return;
      for (const p of arr) {
        n++;
        if (p.lat < minLat) minLat = p.lat;
        if (p.lat > maxLat) maxLat = p.lat;
        if (p.lon < minLon) minLon = p.lon;
        if (p.lon > maxLon) maxLon = p.lon;
      }
    };
    add(own);
    others?.forEach(add);
    add(plan);
    add(extra);
    return n ? { n, minLat, maxLat, minLon, maxLon } : null;
  }, [own, others, plan, extra]);
  const pts = { length: box?.n ?? 0 };

  // iPhone-App: zwei Finger auseinander/zusammen = zoomen (im Browser übernimmt das der Effekt weiter unten)
  const origin = useRef({ x: 0, y: 0 });
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const nativePinch = (touches: readonly { pageX: number; pageY: number }[]) => {
    if (Platform.OS === 'web' || !interactiveRef.current || touches.length < 2) return false;
    const o = origin.current;
    const a = { x: touches[0].pageX - o.x, y: touches[0].pageY - o.y };
    const b = { x: touches[1].pageX - o.x, y: touches[1].pageY - o.y };
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const p = pinch.current;
    if (!p) {
      pinch.current = { d0: d, fx: mx, fy: my, k: 1, tx: 0, ty: 0 };
      pinched.current = true;
      setPinchView({ k: 1, fx: mx, fy: my, tx: 0, ty: 0 });
      return true;
    }
    p.k = Math.max(1 / 16, Math.min(16, d / p.d0));
    p.tx = mx - p.fx;
    p.ty = my - p.fy;
    setPinchView({ k: p.k, fx: p.fx, fy: p.fy, tx: p.tx, ty: p.ty });
    return true;
  };
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        drag.current.moved = false;
        pinched.current = false;
        // iPhone-App: Lage der Karte auf dem Bildschirm merken (für zwei Finger)
        if (Platform.OS !== 'web') (rootRef.current as Measurable | null)?.measure?.((_x, _y, _w, _h, px, py) => (origin.current = { x: px, y: py }));
        // Beim Verschieben bleibt die Karte stehen, statt weiter der Position zu folgen
        if (interactiveRef.current && followRef.current && !anchorRef.current) setAnchor(followRef.current);
      },
      onPanResponderTerminationRequest: () => !pinch.current,
      onPanResponderMove: (e, g) => {
        if (Math.abs(g.dx) + Math.abs(g.dy) > 6) drag.current.moved = true;
        if (nativePinch(e.nativeEvent.touches)) return;
        if (pinch.current || pinched.current) return;
        if (interactiveRef.current) setPan({ x: drag.current.x + g.dx, y: drag.current.y + g.dy });
      },
      onPanResponderRelease: (e, g) => {
        if (pinch.current && Platform.OS !== 'web') {
          const p = pinch.current;
          pinch.current = null;
          const l = Math.log2(p.k);
          const d = l > 0 ? Math.floor(l + 0.65) : -Math.floor(-l + 0.65);
          applyRef.current(d, p.fx + p.tx, p.fy + p.ty, p.tx, p.ty);
          setPinchView(null);
          return;
        }
        if (pinched.current) return;
        // iPhone-App: zweimal tippen = näher heran
        if (Platform.OS !== 'web' && interactiveRef.current && !drag.current.moved) {
          const now = Date.now();
          const x = e.nativeEvent.pageX - origin.current.x, y = e.nativeEvent.pageY - origin.current.y;
          if (now - lastTap.current.t < 300 && Math.hypot(x - lastTap.current.x, y - lastTap.current.y) < 30) {
            lastTap.current = { t: 0, x: 0, y: 0 };
            applyRef.current(1, x, y);
            return;
          }
          lastTap.current = { t: now, x, y };
        }
        if (!drag.current.moved && !tapRef.current && !interactiveRef.current && openRef.current) {
          openRef.current();
          return;
        }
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
  useEffect(() => {
    if (resetKey === undefined) return;
    drag.current.x = 0;
    drag.current.y = 0;
    setPan({ x: 0, y: 0 });
    setDz(0);
    setAnchor(null);
  }, [resetKey]);
  const zd = dz;
  const geomRef = useRef({ w: 0, cy: 0, dz: 0 });
  geomRef.current = { w: width, cy: centerY ?? height / 2, dz };
  /**
   * Zoomen um einen Punkt (fx, fy) auf der Karte, so dass dieser Ort unter dem Finger bleibt.
   * tx/ty: zusätzliche Verschiebung (zwei Finger bewegt).
   */
  const applyZoom = (d: number, fx: number, fy: number, tx = 0, ty = 0) => {
    const g = geomRef.current;
    const nd = Math.max(-10, Math.min(6, g.dz + d));
    const f = 2 ** (nd - g.dz);
    const px = drag.current.x + tx, py = drag.current.y + ty;
    drag.current.x = (fx - g.w / 2) * (1 - f) + px * f;
    drag.current.y = (fy - g.cy) * (1 - f) + py * f;
    setDz(nd);
    setPan({ x: drag.current.x, y: drag.current.y });
  };
  const applyRef = useRef(applyZoom);
  applyRef.current = applyZoom;
  // Knöpfe von außen
  useEffect(() => {
    if (!zoomBy || !zoomBy.n) return;
    if (follow && !anchorRef.current && followRef.current) setAnchor(followRef.current);
    applyRef.current(zoomBy.d, geomRef.current.w / 2, geomRef.current.cy);
  }, [zoomBy?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zwei Finger: zoomen (und verschieben). Doppeltippen: näher. Mausrad/Trackpad am Computer: zoomen.
  const rootRef = useRef<unknown>(null);
  const pinch = useRef<{ d0: number; fx: number; fy: number; k: number; tx: number; ty: number } | null>(null);
  const pinched = useRef(false);
  const [pinchView, setPinchView] = useState<{ k: number; fx: number; fy: number; tx: number; ty: number } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !interactive) return;
    const el = rootRef.current as unknown as HTMLElement | null;
    if (!el || !el.addEventListener) return;
    el.style.touchAction = 'none';
    const at = (t: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    };
    const hold = () => {
      if (followRef.current && !anchorRef.current) setAnchor(followRef.current);
    };
    let lastTap = { t: 0, x: 0, y: 0 };
    let wheelAt = 0;
    const two = (e: TouchEvent) => {
      const a = at(e.touches[0]), b = at(e.touches[1]);
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        const m = two(e);
        pinch.current = { d0: m.d, fx: m.mx, fy: m.my, k: 1, tx: 0, ty: 0 };
        pinched.current = true;
        hold();
        setPinchView({ k: 1, fx: m.mx, fy: m.my, tx: 0, ty: 0 });
      } else if (e.touches.length === 1) {
        const p = at(e.touches[0]);
        const now = Date.now();
        if (now - lastTap.t < 300 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) {
          e.preventDefault();
          hold();
          applyRef.current(1, p.x, p.y);
          lastTap = { t: 0, x: 0, y: 0 };
        } else lastTap = { t: now, x: p.x, y: p.y };
      }
    };
    const onMove = (e: TouchEvent) => {
      const p = pinch.current;
      if (!p) return;
      e.preventDefault();
      if (e.touches.length < 2) return;
      const m = two(e);
      p.k = Math.max(1 / 16, Math.min(16, m.d / p.d0));
      p.tx = m.mx - p.fx;
      p.ty = m.my - p.fy;
      setPinchView({ k: p.k, fx: p.fx, fy: p.fy, tx: p.tx, ty: p.ty });
    };
    const onEnd = (e: TouchEvent) => {
      const p = pinch.current;
      if (!p || e.touches.length >= 2) return;
      pinch.current = null;
      const l = Math.log2(p.k);
      const d = l > 0 ? Math.floor(l + 0.65) : -Math.floor(-l + 0.65);
      applyRef.current(d, p.fx + p.tx, p.fy + p.ty, p.tx, p.ty);
      setPinchView(null);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = Date.now();
      if (now - wheelAt < 250 || Math.abs(e.deltaY) < 2) return;
      wheelAt = now;
      const p = at(e);
      hold();
      applyRef.current(e.deltaY < 0 ? 1 : -1, p.x, p.y);
    };
    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [interactive, width]);
  const liveAt = follow && own.length ? own[own.length - 1] : null;
  const followAt = anchor ?? liveAt;
  followRef.current = liveAt;
  anchorRef.current = anchor;
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  // Kleine Karte antippen → groß mit Zoom (oder onExpand, z. B. eigene Kartenseite)
  const [full, setFull] = useState(false);
  const [fullH, setFullH] = useState(0);
  const openRef = useRef<(() => void) | null>(null);
  openRef.current = bare || interactive || onTap ? null : onExpand ?? (() => setFull(true));

  // Zoomstufe, Ursprung und Linien nur neu rechnen, wenn sich Strecke, Größe oder Zoom ändern – nicht beim Verschieben
  const geo = useMemo(() => {
    if (width <= 0) return null;
    const minLat = box?.minLat ?? 51.16, maxLat = box?.maxLat ?? 51.16, minLon = box?.minLon ?? 10.45, maxLon = box?.maxLon ?? 10.45;
    const pad = 24;
    // Größte Zoomstufe, bei der die ganze Strecke hineinpasst
    let z0 = 17;
    for (; z0 > 3; z0--) {
      const a = project(maxLat, minLon, z0);
      const b = project(minLat, maxLon, z0);
      if (b.x - a.x <= width - 2 * pad && b.y - a.y <= height - 2 * pad) break;
    }
    if (box?.n === 1 || followAt) z0 = 16;
    if (!box) z0 = 5;
    const z = Math.max(2, Math.min(20, z0 + zd));
    const c0 = followAt ? project(followAt.lat, followAt.lon, z) : project((minLat + maxLat) / 2, (minLon + maxLon) / 2, z);
    const ox = c0.x - width / 2;
    const oy = c0.y - (centerY ?? height / 2);
    const toPx = (p: LL) => {
      const q = project(p.lat, p.lon, z);
      return { x: q.x - ox, y: q.y - oy };
    };
    /** Linien in Pixeln; Punkte, die weniger als `minPx` vom letzten entfernt sind, fallen weg (je nach Zoom) */
    const lines = (tr: (LL & { seg?: number })[], minPx = 1.2) => {
      const out: string[] = [];
      let lx = 0, ly = 0;
      tr.forEach((p, i) => {
        const q = toPx(p);
        const isLast = i === tr.length - 1 || tr[i + 1].seg !== p.seg;
        if (i === 0 || p.seg !== tr[i - 1].seg) {
          out.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`);
          lx = q.x; ly = q.y;
        } else if (isLast || Math.abs(q.x - lx) + Math.abs(q.y - ly) >= minPx) {
          out[out.length - 1] += ` ${q.x.toFixed(1)},${q.y.toFixed(1)}`;
          lx = q.x; ly = q.y;
        }
      });
      return out;
    };
    return { z, ox, oy, toPx, lines, otherLines: (others ?? []).flatMap((tr) => lines(tr, 2)) };
  }, [width, height, box, zd, others, followAt?.lat, followAt?.lon, centerY]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownLines = useMemo(() => (geo ? geo.lines(own) : []), [geo, own]);
  const planLine = useMemo(() => (geo && plan && plan.length > 1 ? geo.lines(plan)[0] : null), [geo, plan]);
  const heatLines = useMemo(() => (geo && heatTracks.length ? heatTracks.flatMap((tr) => geo.lines(tr, 2)) : []), [geo, heatTracks]);
  const extraLine = useMemo(() => (geo && extra && extra.length > 1 ? geo.lines(extra)[0] : null), [geo, extra]);

  let content = null;
  if (geo) {
    const { z, toPx } = geo;
    const left = geo.ox - pan.x;
    const top = geo.oy - pan.y;
    view.current = { left, top, z };

    const sources = [...layer.tiles, ...overlays.flatMap((k) => OVERLAYS[k].tiles)];
    const tiles = sources.flatMap((src, li) => tilesFor(src, z, left, top, width, height, li));

    const mk = marker ? toPx(marker) : null;
    const shownN = progress === undefined ? own.length : Math.max(1, Math.round(own.length * progress));
    const segments = progress === undefined ? ownLines : geo.lines(own.slice(0, shownN));
    const ghost = progress !== undefined ? ownLines : [];
    const first = own.length ? toPx(own[0]) : null;
    const last = shownN ? toPx(own[shownN - 1]) : null;

    content = (
      <>
        {tiles.map((t) => (
          <Image key={t.key} source={tileSource(t.url)} style={{ position: 'absolute', left: t.x, top: t.y, width: t.size, height: t.size, opacity: t.opacity }} />
        ))}
        <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
          <G transform={`translate(${pan.x},${pan.y})`}>
          {heatLines.map((s, i) => (
            <Polyline key={`h${i}`} points={s} fill="none" stroke="#FC4C02" strokeOpacity={0.4} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {geo.otherLines.map((s, i) => (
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
          </G>
        </Svg>
      </>
    );
  }

  const btn = { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center' as const, justifyContent: 'center' as const };
  const zoom = (d: number) => applyZoom(d, width / 2, centerY ?? height / 2);
  const handlers = interactive || onTap || openRef.current ? responder.panHandlers : {};

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: '#DDE3D6' }}
    >
      <View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#E6EBE0' }, anim.shimmer]} />
      <View ref={rootRef as never} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} {...handlers}>
        <View
          style={{
            position: 'absolute', left: 0, top: 0, right: 0, bottom: 0,
            transform: pinchView
              ? [
                  { translateX: (pinchView.fx - width / 2) * (1 - pinchView.k) + pinchView.tx },
                  { translateY: (pinchView.fy - height / 2) * (1 - pinchView.k) + pinchView.ty },
                  { scale: pinchView.k },
                ]
              : undefined,
          }}
        >
          {content}
        </View>
      </View>
      {!pts.length && !onTap && (
        <Text pointerEvents="none" style={{ position: 'absolute', top: (centerY ?? height / 2) - 10, width: '100%', textAlign: 'center', color: '#5B6070' }}>
          Warte auf GPS …
        </Text>
      )}
      {!bare && (
        <Pressable onPress={() => openSheet('Kartentypen', <LayerPicker here={here ?? (own.length ? own[own.length - 1] : undefined)} />)} style={{ position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 12, height: 34 }} accessibilityRole="button" accessibilityLabel="Kartentypen">
          <Ionicons name="layers-outline" size={17} color="#222" />
          <Text style={{ fontSize: 12, fontWeight: '600', color: '#222' }}>{layer.label}{overlays.length ? ` +${overlays.length}` : ''}</Text>
        </Pressable>
      )}
      {!bare && <View style={{ position: 'absolute', right: 8, top: 8, gap: 8 }}>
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
      </View>}
      <Text numberOfLines={1} pointerEvents="none" style={{ position: 'absolute', ...(bare ? { left: 6, top: creditTop } : { right: 6, bottom: 4 }), maxWidth: Math.max(120, width - (bare ? 70 : 12)), fontSize: 10, color: '#333', backgroundColor: 'rgba(255,255,255,0.7)', paddingHorizontal: 4, borderRadius: 4 }}>
        {[layer.credit, ...overlays.map((k) => OVERLAYS[k].credit).filter(Boolean)].join(' · ')}
      </Text>
      {full && (
        <FullLayer onClose={() => setFull(false)}>
        <View style={{ position: FIXED, left: 0, right: 0, top: 0, bottom: 0, zIndex: 2500, backgroundColor: '#000' }}>
          <View style={[{ flex: 1 }, anim.fadeIn]} onLayout={(e) => setFullH(e.nativeEvent.layout.height)}>
            {fullH > 0 && (
              <MapTrack track={track} color={color} here={here} live={live} marker={marker} others={others} plan={plan} extra={extra} heatColor={heatColor} progress={progress} height={fullH} radius={0} interactive />
            )}
          </View>
          <Pressable
            onPress={() => setFull(false)}
            accessibilityLabel="Karte schließen"
            style={{ position: 'absolute', right: 14, bottom: 34, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(24,24,26,0.92)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons2 name="close" size={26} color="#fff" />
          </Pressable>
        </View>
        </FullLayer>
      )}
    </View>
  );
});

type Measurable = { measure?: (cb: (x: number, y: number, w: number, h: number, px: number, py: number) => void) => void };

/** Vollbild-Karte: im Browser eine feste Ebene, in der iPhone-App ein eigenes Fenster über allem. */
function FullLayer({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  if (Platform.OS === 'web') return <>{children}</>;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait']}>
      {children}
    </Modal>
  );
}
