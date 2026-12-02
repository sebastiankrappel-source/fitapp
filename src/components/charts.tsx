import { useState } from 'react';
import { View } from 'react-native';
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
}) {
  const [width, setWidth] = useState(0);
  const left = 38;
  const bottom = 20;
  const top = 8;

  if (points.length < 2) return <View style={{ height }} />;

  let minY = Infinity;
  let maxY = -Infinity;
  points.forEach((p) => {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  });
  const pad = Math.max((maxY - minY) * 0.1, 1);
  minY -= pad;
  maxY += pad;
  const minX = points[0].x;
  const maxX = points[points.length - 1].x || 1;

  const w = Math.max(1, width - left - 4);
  const h = height - bottom - top;
  const sx = (x: number) => left + ((x - minX) / (maxX - minX || 1)) * w;
  const sy = (y: number) => {
    const f = (y - minY) / (maxY - minY || 1);
    return top + (invert ? f : 1 - f) * h;
  };
  const clampY = (y: number) => Math.min(top + h, Math.max(top, y));

  const yTicks = [minY + pad, (minY + maxY) / 2, maxY - pad];
  const xTicks = [minX, (minX + maxX) / 2, maxX];

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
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
        </Svg>
      )}
    </View>
  );
}

/** Zeichnet die gelaufene Strecke (ohne Karte im Hintergrund). */
export function RouteShape({ track, color = colors.primary, height = 220 }: {
  track: TrackPoint[];
  color?: string;
  height?: number;
}) {
  const [width, setWidth] = useState(0);
  if (track.length < 2) return null;

  const lat0 = track[0].lat;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = track.map((p) => p.lon * k);
  const ys = track.map((p) => p.lat);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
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
