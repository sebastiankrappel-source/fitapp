// Routen, Segmente und Teilen-Bild. Alles kostenlos: Routing über routing.openstreetmap.de (OSRM),
// Höhe über Open-Meteo. Gespeichert wird nur auf dem Gerät.

import { cumulativeDistance, haversine } from './analysis';
import { AppData, Segment, TrackPoint, Workout } from './store';

export type LL = { lat: number; lon: number };
export const toLL = (p: [number, number]): LL => ({ lat: p[0], lon: p[1] });
export const toPair = (p: LL): [number, number] => [Math.round(p.lat * 1e6) / 1e6, Math.round(p.lon * 1e6) / 1e6];

export function lineDistance(pts: LL[]) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += haversine(pts[i - 1], pts[i]);
  return d;
}

/** Höchstens n Punkte, gleichmäßig verteilt */
export function thin<T>(pts: T[], n = 300): T[] {
  if (pts.length <= n) return pts;
  return Array.from({ length: n }, (_, k) => pts[Math.round((k * (pts.length - 1)) / (n - 1))]);
}

/** Weg zwischen zwei Punkten entlang von Wegen und Straßen (zu Fuß oder Rad) */
export async function routeBetween(a: LL, b: LL, mode: 'foot' | 'bike'): Promise<LL[]> {
  const url = `https://routing.openstreetmap.de/routed-${mode}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Der Routenplaner ist gerade nicht erreichbar.');
  const j = await res.json();
  const c: [number, number][] | undefined = j?.routes?.[0]?.geometry?.coordinates;
  if (!c?.length) throw new Error('Kein Weg gefunden.');
  return c.map(([lon, lat]) => ({ lat, lon }));
}

/** Anstieg in Metern über das Geländemodell */
export async function climbOf(pts: LL[]): Promise<number | null> {
  if (pts.length < 2) return null;
  const s = thin(pts, 100);
  const lat = s.map((p) => p.lat.toFixed(5)).join(',');
  const lon = s.map((p) => p.lon.toFixed(5)).join(',');
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`);
    const alt: number[] = (await res.json())?.elevation;
    if (!Array.isArray(alt)) return null;
    let up = 0;
    for (let i = 1; i < alt.length; i++) up += Math.max(0, alt[i] - alt[i - 1]);
    return Math.round(up);
  } catch {
    return null;
  }
}

/** Abstand eines Punkts zur Linie (grob: zum nächsten Stützpunkt, Linie vorher verdichtet) */
export function distanceToLine(p: LL, line: LL[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    // Projektion in ebener Näherung
    const kx = Math.cos((p.lat * Math.PI) / 180) * 111320, ky = 110540;
    const ax = a.lon * kx, ay = a.lat * ky, bx = b.lon * kx, by = b.lat * ky, px = p.lon * kx, py = p.lat * ky;
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < best) best = d;
  }
  return line.length === 1 ? haversine(p, line[0]) : best;
}

/** Wie schnell wurde ein Segment in diesem Training gelaufen? (Sekunden oder null) */
export function segmentEffort(track: TrackPoint[], seg: Segment): { seconds: number; i0: number; i1: number } | null {
  if (track.length < 5) return null;
  const pts = seg.points.map(toLL);
  const start = pts[0], end = pts[pts.length - 1], mid = pts[Math.floor(pts.length / 2)];
  const cum = cumulativeDistance(track);
  let best: { seconds: number; i0: number; i1: number } | null = null;
  for (let i = 0; i < track.length; i++) {
    if (haversine(track[i], start) > 30) continue;
    // nächsten Punkt am Startbereich nehmen
    while (i + 1 < track.length && haversine(track[i + 1], start) < haversine(track[i], start)) i++;
    for (let j = i + 1; j < track.length; j++) {
      const along = cum[j] - cum[i];
      if (along > seg.dist * 1.3) break;
      if (along < seg.dist * 0.8 || haversine(track[j], end) > 30) continue;
      // Mitte muss auch passen
      const passesMid = track.slice(i, j).some((q) => haversine(q, mid) < 40);
      if (!passesMid) break;
      const seconds = track[j].t - track[i].t;
      if (seconds > 0 && (!best || seconds < best.seconds)) best = { seconds, i0: i, i1: j };
      break;
    }
  }
  return best;
}

/** Bestenliste eines Segments über alle eigenen Trainings */
export function leaderboard(data: AppData, seg: Segment) {
  return data.workouts
    .filter((w) => w.finishedAt && w.track.length > 5)
    .map((w) => ({ w, e: segmentEffort(w.track, seg) }))
    .filter((x): x is { w: Workout; e: NonNullable<ReturnType<typeof segmentEffort>> } => !!x.e)
    .sort((a, b) => a.e.seconds - b.e.seconds);
}

/** Teilen-Bild: Strecke + Kennzahlen als PNG (nur im Browser) */
export async function shareImage(opts: { title: string; sub: string; stats: [string, string][]; track: LL[]; color: string }) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#14151A');
  grad.addColorStop(1, '#2A2D3A');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // Strecke
  const pts = thin(opts.track, 800);
  if (pts.length > 1) {
    const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const w = (maxLon - minLon) * k || 1e-6, h = maxLat - minLat || 1e-6;
    const box = { x: 90, y: 230, w: W - 180, h: 680 };
    const s = Math.min(box.w / w, box.h / h);
    const ox = box.x + (box.w - w * s) / 2, oy = box.y + (box.h - h * s) / 2;
    g.lineWidth = 12;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = opts.color;
    g.beginPath();
    pts.forEach((p, i) => {
      const x = ox + (p.lon - minLon) * k * s, y = oy + (maxLat - p.lat) * s;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.stroke();
  }
  g.fillStyle = '#fff';
  g.font = '800 64px -apple-system, Helvetica, Arial';
  g.fillText(opts.title.slice(0, 26), 90, 130);
  g.fillStyle = '#A0A4B8';
  g.font = '500 38px -apple-system, Helvetica, Arial';
  g.fillText(opts.sub, 90, 185);
  opts.stats.slice(0, 3).forEach(([v, l], i) => {
    const x = 90 + i * 320;
    g.fillStyle = '#fff';
    g.font = '800 72px -apple-system, Helvetica, Arial';
    g.fillText(v, x, 1080);
    g.fillStyle = '#A0A4B8';
    g.font = '500 34px -apple-system, Helvetica, Arial';
    g.fillText(l, x, 1130);
  });
  g.fillStyle = '#6B6F82';
  g.font = '500 28px -apple-system, Helvetica, Arial';
  g.fillText('FitApp', 90, 1270);
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], 'training.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'training.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Karten-Kacheln der Umgebung vorab laden (Service Worker legt sie in den Zwischenspeicher) */
export async function precacheTiles(center: LL, onProgress: (done: number, total: number) => void) {
  const urls: string[] = [];
  for (let z = 12; z <= 16; z++) {
    const n = 2 ** z;
    const x = Math.floor(((center.lon + 180) / 360) * n);
    const r = (center.lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
    const rad = z <= 13 ? 2 : z === 14 ? 3 : z === 15 ? 4 : 5;
    for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) urls.push(`https://tile.openstreetmap.org/${z}/${x + dx}/${y + dy}.png`);
  }
  let done = 0;
  const cache = typeof caches !== 'undefined' ? await caches.open('fitapp-bilder') : null;
  for (let i = 0; i < urls.length; i += 6) {
    await Promise.all(
      urls.slice(i, i + 6).map(async (u) => {
        try {
          if (cache && !(await cache.match(u))) {
            const res = await fetch(u, { mode: 'cors' });
            if (res.ok) await cache.put(u, res);
          }
        } catch {}
        done++;
      }),
    );
    onProgress(done, urls.length);
  }
  return urls.length;
}

/** Teilen-Bild für den Jahresrückblick: alle Wege des Jahres als Heatmap + große Zahlen */
export async function shareYearImage(opts: { year: number; stats: [string, string][]; lines: string[]; tracks: LL[][]; color: string }) {
  const W = 1080, H = 1920;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1E1B4B');
  grad.addColorStop(1, '#0F172A');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const all = opts.tracks.flat();
  if (all.length > 1) {
    const lats = all.map((p) => p.lat), lons = all.map((p) => p.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const w = (maxLon - minLon) * k || 1e-6, h = maxLat - minLat || 1e-6;
    const box = { x: 80, y: 330, w: W - 160, h: 720 };
    const s = Math.min(box.w / w, box.h / h);
    const ox = box.x + (box.w - w * s) / 2, oy = box.y + (box.h - h * s) / 2;
    g.lineWidth = 5;
    g.lineJoin = 'round';
    g.strokeStyle = opts.color;
    g.globalAlpha = Math.max(0.15, Math.min(0.8, 6 / opts.tracks.length));
    for (const tr of opts.tracks) {
      g.beginPath();
      thin(tr, 300).forEach((p, i) => {
        const x = ox + (p.lon - minLon) * k * s, y = oy + (maxLat - p.lat) * s;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  const font = (w: number, px: number) => `${w} ${px}px -apple-system, Helvetica, Arial`;
  g.fillStyle = '#A5B4FC';
  g.font = font(700, 40);
  g.fillText('MEIN JAHR', 80, 140);
  g.fillStyle = '#fff';
  g.font = font(800, 150);
  g.fillText(String(opts.year), 80, 280);
  opts.stats.slice(0, 4).forEach(([v, l], i) => {
    const x = 80 + (i % 2) * 470, y = 1170 + Math.floor(i / 2) * 210;
    g.fillStyle = '#fff';
    g.font = font(800, 88);
    g.fillText(v, x, y);
    g.fillStyle = '#A5B4FC';
    g.font = font(500, 36);
    g.fillText(l, x, y + 52);
  });
  g.fillStyle = '#E0E7FF';
  g.font = font(500, 38);
  opts.lines.slice(0, 4).forEach((t, i) => g.fillText(t.slice(0, 44), 80, 1640 + i * 58));
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], `jahr-${opts.year}.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Weg über mehrere Punkte (Rundkurs) */
export async function routeVia(pts: LL[], mode: 'foot' | 'bike'): Promise<LL[]> {
  const coords = pts.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const res = await fetch(`https://routing.openstreetmap.de/routed-${mode}/route/v1/driving/${coords}?overview=full&geometries=geojson`);
  if (!res.ok) throw new Error('Der Routenplaner ist gerade nicht erreichbar.');
  const c: [number, number][] | undefined = (await res.json())?.routes?.[0]?.geometry?.coordinates;
  if (!c?.length) throw new Error('Kein Weg gefunden.');
  return c.map(([lon, lat]) => ({ lat, lon }));
}

/** Punkt in Entfernung (m) und Richtung (Grad) */
export function offset(p: LL, m: number, deg: number): LL {
  const r = (deg * Math.PI) / 180;
  return { lat: p.lat + (m * Math.cos(r)) / 111320, lon: p.lon + (m * Math.sin(r)) / (111320 * Math.cos((p.lat * Math.PI) / 180)) };
}

/** Rundkurs ab start mit etwa `meters` Länge in Richtung `deg` vorschlagen */
export async function loopSuggestion(start: LL, meters: number, deg: number, mode: 'foot' | 'bike' = 'foot') {
  const make = (radius: number) => {
    const center = offset(start, radius, deg);
    // drei Punkte auf dem Kreis, der durch den Start geht
    return [start, ...[100, 180, 260].map((a) => offset(center, radius, deg + a)), start];
  };
  let radius = (meters / (2 * Math.PI)) * 0.8;
  let line = await routeVia(make(radius), mode);
  let d = lineDistance(line);
  if (Math.abs(d - meters) / meters > 0.15) {
    radius *= meters / d;
    line = await routeVia(make(radius), mode);
    d = lineDistance(line);
  }
  return { line, dist: d };
}
