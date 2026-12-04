import { useMemo, useRef, useState } from 'react';
import { minMax } from '@/lib/format';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import type { Point } from '@/lib/analysis';
import type { TrackPoint } from '@/lib/store';
import { colors } from './ui';

type Guide = { y: number; color: string };

/** Liniendiagramm (z. B. Puls oder Tempo über die Zeit). */
export function LineChart({
  points,
  color = colors.primary,
  height = 170,
  formatY = (v) => String(Math.round(v)),
  formatX = (v) => String(Math.round(v)),
  invert = false,
  guides = [],
  bands = [],
  extra = [],
  cursorX,
  onScrub,
  xRange,
}: {
  points: Point[];
  color?: string;
  height?: number;
  formatY?: (v: number) => string;
  formatX?: (v: number) => string;
  /** Kleine Werte oben (für Tempo: schneller = oben) */
  invert?: boolean;
  guides?: Guide[];
  /** Farbige Hintergrund-Bereiche, z. B. Pulszonen */
  bands?: { from: number; to: number; color: string }[];
  /** Weitere Linien im selben Diagramm (gleiche Achsen) */
  extra?: { points: Point[]; color: string; dashed?: boolean }[];
  /** Senkrechte Markierung an dieser x-Stelle */
  cursorX?: number | null;
  /** Antippen/Ziehen meldet die x-Stelle */
  onScrub?: (x: number) => void;
  /** Gemeinsamer x-Bereich für mehrere Diagramme untereinander */
  xRange?: [number, number];
}) {
  const [width, setWidth] = useState(0);
  // Ohne eigenes onScrub: Finger über die Kurve → Wert und Stelle direkt anzeigen
  const [touch, setTouch] = useState<number | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const left = 38;
  const bottom = 20;
  const top = 8;

  if (points.length < 2) return <View style={{ height }} />;

  let minY = Infinity;
  let maxY = -Infinity;
  [...points, ...extra.flatMap((e) => e.points)].forEach((p) => {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  });
  const pad = Math.max((maxY - minY) * 0.1, 1);
  minY -= pad;
  maxY += pad;
  const minX = xRange ? xRange[0] : points[0].x;
  const maxX = xRange ? xRange[1] : points[points.length - 1].x || 1;

  const w = Math.max(1, width - left - 4);
  const h = height - bottom - top;
  const sx = (x: number) => left + ((x - minX) / (maxX - minX || 1)) * w;
  const sy = (y: number) => {
    const f = (y - minY) / (maxY - minY || 1);
    return top + (invert ? f : 1 - f) * h;
  };
  const clampY = (y: number) => Math.min(top + h, Math.max(top, y));

  const scrub = (px: number) => {
    const f = Math.min(1, Math.max(0, (px - left) / w));
    const x = minX + f * (maxX - minX);
    if (onScrub) onScrub(x);
    else {
      if (hide.current) clearTimeout(hide.current);
      setTouch(x);
    }
  };
  const release = () => {
    if (onScrub) return;
    hide.current = setTimeout(() => setTouch(null), 1500);
  };
  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderGrant: (e: { nativeEvent: { locationX: number } }) => scrub(e.nativeEvent.locationX),
    onResponderMove: (e: { nativeEvent: { locationX: number } }) => scrub(e.nativeEvent.locationX),
    onResponderRelease: release,
    onResponderTerminate: release,
    onResponderTerminationRequest: () => !onScrub,
  };
  const cur = cursorX ?? touch;
  const cursorPoint =
    cur !== undefined && cur !== null && cur >= minX && cur <= maxX
      ? points.reduce((b, p) => (Math.abs(p.x - cur) < Math.abs(b.x - cur) ? p : b), points[0])
      : null;

  const yTicks = [minY + pad, (minY + maxY) / 2, maxY - pad];
  const xTicks = [minX, (minX + maxX) / 2, maxX];

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }} {...responder}>
      {width > 0 && (
        <Svg width={width} height={height} pointerEvents="none">
          {bands.map((b, i) => {
            const y1 = clampY(sy(b.to));
            const y2 = clampY(sy(b.from));
            const yTop = Math.min(y1, y2);
            const hBand = Math.abs(y2 - y1);
            return hBand > 0 ? (
              <Rect key={i} x={left} y={yTop} width={w} height={hBand} fill={b.color} opacity={0.12} />
            ) : null;
          })}
          {yTicks.map((v, i) => (
            <SvgText key={i} x={left - 6} y={sy(v) + 4} fontSize={10} fill={colors.muted} textAnchor="end">
              {formatY(v)}
            </SvgText>
          ))}
          {xTicks.map((v, i) => (
            <SvgText
              key={i}
              x={sx(v)}
              y={height - 4}
              fontSize={10}
              fill={colors.muted}
              textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
            >
              {formatX(v)}
            </SvgText>
          ))}
          {guides.map((g, i) => (
            <Line key={i} x1={left} x2={left + w} y1={sy(g.y)} y2={sy(g.y)} stroke={g.color} strokeDasharray="4 4" />
          ))}
          <Line x1={left} x2={left + w} y1={top + h} y2={top + h} stroke={colors.border} />
          <Polyline
            points={points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {extra.map((e, i) =>
            e.points.length > 1 ? (
              <Polyline
                key={`x${i}`}
                points={e.points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')}
                fill="none"
                stroke={e.color}
                strokeWidth={2}
                strokeDasharray={e.dashed ? '5 4' : undefined}
                strokeLinejoin="round"
              />
            ) : null,
          )}
          {cursorPoint && (
            <>
              <Line x1={sx(cursorPoint.x)} x2={sx(cursorPoint.x)} y1={top} y2={top + h} stroke={colors.text} strokeWidth={1} opacity={0.5} />
              <Circle cx={sx(cursorPoint.x)} cy={sy(cursorPoint.y)} r={4} fill={color} stroke="#fff" strokeWidth={2} />
            </>
          )}
        </Svg>
      )}
      {!onScrub && cursorPoint && width > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', top: 0, left: Math.min(Math.max(sx(cursorPoint.x) - 60, left), width - 124), width: 120,
            backgroundColor: colors.text, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, alignItems: 'center',
          }}
        >
          <Text style={{ color: colors.card, fontWeight: '800', fontSize: 14 }}>{formatY(cursorPoint.y)}</Text>
          <Text style={{ color: colors.card, fontSize: 11, opacity: 0.8 }}>{formatX(cursorPoint.x)}</Text>
        </View>
      )}
    </View>
  );
}

/** Zeichnet die gelaufene Strecke (ohne Karte im Hintergrund). */
export function RouteShape({ track: full, color = colors.primary, height = 220 }: {
  track: TrackPoint[];
  color?: string;
  height?: number;
}) {
  const [width, setWidth] = useState(0);
  // Für die kleine Vorschau reichen ca. 300 Punkte (Pausen-Übergänge bleiben erhalten)
  const track = useMemo(() => {
    if (full.length <= 300) return full;
    const step = full.length / 300;
    return full.filter((p, i) => i % Math.ceil(step) === 0 || i === full.length - 1 || (i > 0 && p.seg !== full[i - 1].seg));
  }, [full]);
  if (track.length < 2) return null;

  const lat0 = track[0].lat;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = track.map((p) => p.lon * k);
  const ys = track.map((p) => p.lat);
  const { min: minX, max: maxX } = minMax(xs);
  const { min: minY, max: maxY } = minMax(ys);
  const margin = 14;
  const scale = Math.min(
    (width - margin * 2) / (maxX - minX || 1e-9),
    (height - margin * 2) / (maxY - minY || 1e-9),
  );
  const offX = (width - (maxX - minX) * scale) / 2;
  const offY = (height - (maxY - minY) * scale) / 2;
  const px = (i: number) => offX + (xs[i] - minX) * scale;
  const py = (i: number) => height - (offY + (ys[i] - minY) * scale);

  // Abschnitte (zwischen Pausen) getrennt zeichnen
  const segments: number[][] = [];
  track.forEach((p, i) => {
    if (i === 0 || p.seg !== track[i - 1].seg) segments.push([]);
    segments[segments.length - 1].push(i);
  });
  const last = track.length - 1;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Rect x={0} y={0} width={width} height={height} rx={12} fill={colors.bg} />
          {segments.map((seg, i) => (
            <Polyline
              key={i}
              points={seg.map((j) => `${px(j).toFixed(1)},${py(j).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={color}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          <Circle cx={px(0)} cy={py(0)} r={6} fill={colors.success} stroke="#fff" strokeWidth={2} />
          <Circle cx={px(last)} cy={py(last)} r={6} fill={colors.danger} stroke="#fff" strokeWidth={2} />
        </Svg>
      )}
    </View>
  );
}
