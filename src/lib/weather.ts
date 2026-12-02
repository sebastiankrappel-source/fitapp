import { Weather, Workout } from './store';

/** Wetter zur Startzeit vom kostenlosen Dienst Open-Meteo (ohne Konto, ohne Schlüssel). */
export async function fetchWeather(w: Workout): Promise<Weather | null> {
  const p = w.track[0];
  if (!p) return null;
  const start = Date.parse(w.startedAt);
  const daysAgo = Math.ceil((Date.now() - start) / 86400000);
  if (daysAgo > 90) return null;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}` +
    `&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=UTC` +
    `&past_days=${Math.max(1, daysAgo)}&forecast_days=1`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const j = await res.json();
  const times: string[] = j?.hourly?.time ?? [];
  if (!times.length) return null;
  // Stunde, die am nächsten an der Startzeit liegt
  let best = 0;
  let diff = Infinity;
  times.forEach((t, i) => {
    const d = Math.abs(Date.parse(t + 'Z') - start);
    if (d < diff) { diff = d; best = i; }
  });
  if (diff > 2 * 3600000) return null;
  const h = j.hourly;
  return {
    temp: Math.round(h.temperature_2m[best]),
    hum: Math.round(h.relative_humidity_2m[best]),
    wind: Math.round(h.wind_speed_10m[best]),
    code: h.weather_code[best],
  };
}

/** WMO-Wettercode → Text und Symbol (Ionicons) */
export function weatherLabel(code: number): { text: string; icon: string } {
  if (code === 0) return { text: 'Klar', icon: 'sunny-outline' };
  if (code <= 2) return { text: 'Leicht bewölkt', icon: 'partly-sunny-outline' };
  if (code === 3) return { text: 'Bedeckt', icon: 'cloudy-outline' };
  if (code <= 48) return { text: 'Nebel', icon: 'cloudy-outline' };
  if (code <= 57) return { text: 'Niesel', icon: 'rainy-outline' };
  if (code <= 67) return { text: 'Regen', icon: 'rainy-outline' };
  if (code <= 77) return { text: 'Schnee', icon: 'snow-outline' };
  if (code <= 82) return { text: 'Regenschauer', icon: 'rainy-outline' };
  if (code <= 86) return { text: 'Schneeschauer', icon: 'snow-outline' };
  return { text: 'Gewitter', icon: 'thunderstorm-outline' };
}
