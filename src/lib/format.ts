// Datums- und Zahlenformatierung (deutsch)

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Datum als Schlüssel "YYYY-MM-DD" (lokale Zeit). */
export function dateKey(d: Date = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseKey(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number) {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

/** z. B. "Mo, 30.11.2026" */
export function formatDay(key: string) {
  const d = parseKey(key);
  return `${WEEKDAYS[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** z. B. "30.11." */
export function formatShort(key: string) {
  const d = parseKey(key);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
}

/** Montag 00:00 der Woche, in der das Datum liegt. */
export function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Zahl mit Komma, max. 1 Nachkommastelle, Tausenderpunkte. */
export function fmt(n: number) {
  const rounded = Math.round(n * 10) / 10;
  const [int, dec] = String(Math.abs(rounded)).split('.');
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${rounded < 0 ? '-' : ''}${withDots}${dec ? ',' + dec : ''}`;
}

/** Dauer: "45:07" oder "1:02:33" */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

/** Tempo in min/km, z. B. "5:32" */
export function formatPace(secondsPerKm: number) {
  if (!Number.isFinite(secondsPerKm) || secondsPerKm <= 0 || secondsPerKm > 60 * 60) return '–';
  let m = Math.floor(secondsPerKm / 60);
  let s = Math.round(secondsPerKm % 60);
  if (s === 60) {
    m += 1;
    s = 0;
  }
  return `${m}:${pad(s)}`;
}

/** Distanz in km mit 2 Nachkommastellen, z. B. "5,03" */
export function formatKm(meters: number) {
  return (meters / 1000).toFixed(2).replace('.', ',');
}

export function parseNum(text: string) {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** Kleinster und größter Wert. Anders als Math.min(...arr) auch bei sehr langen Listen (z. B. GPS-Punkte) sicher. */
export function minMax(arr: number[]) {
  let min = Infinity, max = -Infinity;
  for (const v of arr) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}
