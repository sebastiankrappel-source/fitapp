import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import type { Region } from '@/lib/exerciseLibrary';
import { colors } from './ui';

/** Farbe je Körperbereich. Nicht genannte Bereiche bekommen die Grundfarbe. */
export type Fills = Partial<Record<Region, string>>;

/** Hauptmuskeln kräftig, Hilfsmuskeln heller. */
export function muscleFills(primary: Region[], secondary: Region[] = []): Fills {
  const f: Fills = {};
  secondary.forEach((r) => (f[r] = colors.hi2));
  primary.forEach((r) => (f[r] = colors.hi));
  return f;
}

/** Vereinfachte Körperfigur (vorne oder hinten) mit eingefärbten Muskeln. */
export function BodyFigure({ fills, side = 'vorne', height = 180 }: { fills: Fills; side?: 'vorne' | 'hinten'; height?: number }) {
  const c = (r: Region) => fills[r] ?? colors.base;
  const base = colors.base;
  const width = height / 2;

  return (
    <Svg width={width} height={height} viewBox="0 0 100 200">
      <Circle cx={50} cy={15} r={9} fill={base} />
      <Rect x={46} y={22} width={8} height={9} rx={3} fill={base} />
      <Path d="M30 36 Q50 30 70 36 L71 100 Q50 108 29 100 Z" fill={base} />
      {side === 'vorne' ? (
        <>
          <Ellipse cx={28} cy={42} rx={9} ry={8} fill={c('sch')} />
          <Ellipse cx={72} cy={42} rx={9} ry={8} fill={c('sch')} />
          <Ellipse cx={41} cy={52} rx={10} ry={8} fill={c('brust')} />
          <Ellipse cx={59} cy={52} rx={10} ry={8} fill={c('brust')} />
          <Rect x={41} y={63} width={18} height={34} rx={5} fill={c('bauch')} />
          <Rect x={16} y={49} width={10} height={30} rx={5} fill={c('bizeps')} />
          <Rect x={74} y={49} width={10} height={30} rx={5} fill={c('bizeps')} />
          <Rect x={13} y={81} width={9} height={30} rx={4} fill={c('unterarm')} />
          <Rect x={78} y={81} width={9} height={30} rx={4} fill={c('unterarm')} />
          <Path d="M30 99 Q50 110 70 99 L68 112 Q50 118 32 112 Z" fill={base} />
          <Rect x={33} y={110} width={14} height={46} rx={7} fill={c('beine')} />
          <Rect x={53} y={110} width={14} height={46} rx={7} fill={c('beine')} />
          <Rect x={45} y={112} width={10} height={22} rx={5} fill={c('adduktoren')} />
          <Rect x={34} y={160} width={11} height={34} rx={5} fill={c('waden')} />
          <Rect x={55} y={160} width={11} height={34} rx={5} fill={c('waden')} />
        </>
      ) : (
        <>
          <Path d="M38 34 Q50 28 62 34 L56 50 L44 50 Z" fill={c('nacken')} />
          <Ellipse cx={28} cy={42} rx={9} ry={8} fill={c('sch')} />
          <Ellipse cx={72} cy={42} rx={9} ry={8} fill={c('sch')} />
          <Path d="M32 50 L46 54 L46 92 L35 86 Z" fill={c('ruecken')} />
          <Path d="M68 50 L54 54 L54 92 L65 86 Z" fill={c('ruecken')} />
          <Rect x={16} y={49} width={10} height={30} rx={5} fill={c('trizeps')} />
          <Rect x={74} y={49} width={10} height={30} rx={5} fill={c('trizeps')} />
          <Rect x={13} y={81} width={9} height={30} rx={4} fill={c('unterarm')} />
          <Rect x={78} y={81} width={9} height={30} rx={4} fill={c('unterarm')} />
          <Ellipse cx={41} cy={108} rx={10} ry={9} fill={c('po')} />
          <Ellipse cx={59} cy={108} rx={10} ry={9} fill={c('po')} />
          <Rect x={33} y={120} width={14} height={38} rx={7} fill={c('beinhinten')} />
          <Rect x={53} y={120} width={14} height={38} rx={7} fill={c('beinhinten')} />
          <Rect x={34} y={162} width={11} height={32} rx={5} fill={c('waden')} />
          <Rect x={55} y={162} width={11} height={32} rx={5} fill={c('waden')} />
        </>
      )}
    </Svg>
  );
}

/** Welche Seite der Figur zeigt die Muskelgruppe am besten? */
export function bestSide(regions: Region[]): 'vorne' | 'hinten' {
  const back: Region[] = ['ruecken', 'nacken', 'trizeps', 'po', 'beinhinten'];
  return regions.some((r) => back.includes(r)) ? 'hinten' : 'vorne';
}
