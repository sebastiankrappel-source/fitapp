import { MapLayer, MapOverlay } from '@/lib/store';

type Url = (z: number, x: number, y: number) => string;
/** Eine Kachel-Quelle. zplus: eine Zoomstufe mehr laden und halb so groß zeichnen (scharf auf dem iPhone). */
export type TileSource = { url: Url; zplus?: boolean; max: number; opacity?: number };

const esri = (s: string): Url => (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/${z}/${y}/${x}`;
/** CARTO-Kacheln in doppelter Auflösung (@2x) */
const carto = (s: string): Url => (z, x, y) => `https://basemaps.cartocdn.com/rastertiles/${s}/${z}/${x}/${y}@2x.png`;
const abc = (z: number, x: number) => 'abc'[(x + z) % 3];

export const LAYERS: Record<MapLayer, { label: string; tiles: TileSource[]; credit: string; dark?: boolean }> = {
  karte: { label: 'Modern', tiles: [{ url: carto('voyager'), max: 20 }], credit: '© OpenStreetMap © CARTO' },
  hell: { label: 'Minimal', tiles: [{ url: carto('light_all'), max: 20 }], credit: '© OpenStreetMap © CARTO' },
  dunkel: { label: 'Dunkel', tiles: [{ url: carto('dark_all'), max: 20 }], credit: '© OpenStreetMap © CARTO', dark: true },
  luftbild: { label: 'Satellit', tiles: [{ url: esri('World_Imagery'), zplus: true, max: 19 }], credit: 'Luftbild © Esri, Maxar', dark: true },
  hybrid: {
    label: 'Hybrid',
    tiles: [
      { url: esri('World_Imagery'), zplus: true, max: 19 },
      { url: esri('Reference/World_Transportation'), max: 19 },
      { url: esri('Reference/World_Boundaries_and_Places'), max: 19 },
    ],
    credit: 'Luftbild und Beschriftung © Esri, Maxar',
    dark: true,
  },
  topo: { label: 'Gelände', tiles: [{ url: (z, x, y) => `https://${abc(z, x)}.tile.opentopomap.org/${z}/${x}/${y}.png`, zplus: true, max: 17 }], credit: '© OpenStreetMap, SRTM · © OpenTopoMap (CC-BY-SA)' },
  outdoor: { label: 'Outdoor', tiles: [{ url: esri('World_Topo_Map'), zplus: true, max: 19 }], credit: '© Esri, HERE, Garmin, OpenStreetMap' },
  rad: { label: 'Rad', tiles: [{ url: (z, x, y) => `https://${abc(z, x)}.tile-cyclosm.openstreetmap.fr/cyclosm/${z}/${x}/${y}.png`, zplus: true, max: 20 }], credit: '© OpenStreetMap · CyclOSM' },
  osm: { label: 'Klassisch', tiles: [{ url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, max: 19 }], credit: '© OpenStreetMap' },
};

export const OVERLAYS: Record<MapOverlay, { label: string; icon: string; tiles: TileSource[]; credit?: string }> = {
  wandern: { label: 'Wanderwege', icon: 'walk-outline', tiles: [{ url: (z, x, y) => `https://tile.waymarkedtrails.org/hiking/${z}/${x}/${y}.png`, max: 18 }], credit: 'Wanderwege © waymarkedtrails.org' },
  winter: { label: 'Pisten und Loipen', icon: 'snow-outline', tiles: [{ url: (z, x, y) => `https://tiles.opensnowmap.org/pistes/${z}/${x}/${y}.png`, max: 18 }], credit: 'Pisten © OpenSnowMap' },
  relief: { label: 'Relief', icon: 'triangle-outline', tiles: [{ url: esri('Elevation/World_Hillshade'), zplus: true, max: 16, opacity: 0.45 }], credit: 'Relief © Esri' },
  heatmap: { label: 'Meine Heatmap', icon: 'flame-outline', tiles: [] },
};

export const TILE = 256;

/** Kacheln einer Quelle für einen Ausschnitt (Pixel bei Zoomstufe z). */
export function tilesFor(src: TileSource, z: number, left: number, top: number, width: number, height: number, li: number) {
  const zt = Math.max(0, Math.min(z + (src.zplus ? 1 : 0), src.max));
  const ts = TILE * 2 ** (z - zt);
  const max = 2 ** zt;
  const out: { key: string; x: number; y: number; size: number; url: string; opacity?: number }[] = [];
  for (let tx = Math.floor(left / ts); tx <= Math.floor((left + width) / ts); tx++) {
    for (let ty = Math.floor(top / ts); ty <= Math.floor((top + height) / ts); ty++) {
      if (ty < 0 || ty >= max) continue;
      const wx = ((tx % max) + max) % max;
      out.push({ key: `${li}-${zt}-${tx}-${ty}`, x: tx * ts - left, y: ty * ts - top, size: ts, url: src.url(zt, wx, ty), opacity: src.opacity });
    }
  }
  return out;
}

/** Längen-/Breitengrad → Pixel auf der Weltkarte bei Zoomstufe z */
export function project(lat: number, lon: number, z: number) {
  const n = TILE * 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}

/** Vorschaubild (Kacheln für ein size×size-Feld) einer Karte oder Ebene rund um einen Ort */
export function previewTiles(sources: TileSource[], p: { lat: number; lon: number } | undefined, size: number, z = 14) {
  const q = project(p?.lat ?? 51.16, p?.lon ?? 10.45, z);
  return sources.flatMap((s, i) => tilesFor(s, z, q.x - size / 2, q.y - size / 2, size, size, i));
}
