import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { SportIcon } from '@/components/SportIcon';
import { BarChart, Button, Card, colors, EmptyState, ProgressBar, Screen, Segmented, styles } from '@/components/ui';
import { activeSeconds, bestEfforts, distanceOf, effectiveProfile, elevation, EFFORT_DISTANCES, haversine } from '@/lib/analysis';
import { currentVo2, fitnessAge } from '@/lib/fitness';
import { dateKey, fmt, formatDay, formatDuration } from '@/lib/format';
import { shareYearImage } from '@/lib/geo';
import { SPORTS } from '@/lib/sports';
import { SportType, useStore, Workout } from '@/lib/store';
import { countedSets, oneRepMax, workoutVolume } from '@/lib/workouts';

const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const WDAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Jahresrückblick: Zahlen, Monate, Highlights, Bestwerte, Teilen-Bild */
export default function YearScreen() {
  const { data } = useStore();
  const now = new Date().getFullYear();
  const [year, setYear] = useState(now);
  const [metric, setMetric] = useState<'std' | 'km' | 'anz'>('std');
  const profile = effectiveProfile(data);
  const r = useMemo(() => review(data.workouts, year), [data.workouts, year]);
  const prev = useMemo(() => review(data.workouts, year - 1), [data.workouts, year]);
  const years = [...new Set(data.workouts.filter((w) => w.finishedAt).map((w) => new Date(w.startedAt).getFullYear()))];
  const minYear = Math.min(now, ...years);

  const sleepYear = data.sleep.filter((s) => s.date.startsWith(String(year)));
  const avgSleep = sleepYear.length ? sleepYear.reduce((a, s) => a + s.asleepMin, 0) / sleepYear.length : null;
  const stepsYear = Object.entries(data.steps).filter(([d]) => d.startsWith(String(year))).reduce((a, [, v]) => a + v, 0);
  const vo2 = currentVo2(data.workouts, profile, year === now ? Date.now() : new Date(year, 11, 31).getTime());
  const fAge = vo2 ? fitnessAge(vo2, profile) : null;

  const vs = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  const share = () =>
    shareYearImage({
      year,
      stats: [
        [String(r.count), 'Trainings'],
        [`${fmt(Math.round(r.hours))} h`, 'in Bewegung'],
        [`${fmt(Math.round(r.km))} km`, 'Strecke'],
        [String(r.days), 'aktive Tage'],
      ],
      lines: [
        r.longest ? `Längste Tour: ${fmt(Math.round(r.longest.km * 10) / 10)} km` : '',
        r.streak > 1 ? `Längste Serie: ${r.streak} Tage am Stück` : '',
        r.prs.length ? `${r.prs.length} neue Bestzeiten` : '',
        r.topSport ? `Lieblingssport: ${SPORTS[r.topSport].label}` : '',
      ].filter(Boolean),
      tracks: r.tracks,
      color: '#F97316',
    });

  return (
    <Screen>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Pressable onPress={() => setYear(year - 1)} disabled={year <= minYear} hitSlop={10} accessibilityLabel="Voriges Jahr">
          <Ionicons name="chevron-back" size={24} color={year <= minYear ? colors.border : colors.primary} />
        </Pressable>
        <Text style={{ fontSize: 30, fontWeight: '800', color: colors.text }}>{year}</Text>
        <Pressable onPress={() => setYear(year + 1)} disabled={year >= now} hitSlop={10} accessibilityLabel="Nächstes Jahr">
          <Ionicons name="chevron-forward" size={24} color={year >= now ? colors.border : colors.primary} />
        </Pressable>
      </View>

      {r.count === 0 ? (
        <EmptyState icon="calendar-outline" text={`In ${year} gibt es noch keine Trainings.`} />
      ) : (
        <>
          <View style={{ backgroundColor: '#1E1B4B', borderRadius: 20, padding: 18, gap: 14 }}>
            <Text style={{ color: '#A5B4FC', fontWeight: '700', letterSpacing: 1 }}>MEIN JAHR{year === now ? ' BIS HEUTE' : ''}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
              <Hero v={String(r.count)} l="Trainings" d={vs(r.count, prev.count)} />
              <Hero v={`${fmt(Math.round(r.hours))} h`} l="in Bewegung" d={vs(r.hours, prev.hours)} />
              <Hero v={`${fmt(Math.round(r.km))} km`} l="Strecke" d={vs(r.km, prev.km)} />
              <Hero v={String(r.days)} l="aktive Tage" d={vs(r.days, prev.days)} />
              {r.up > 0 && <Hero v={`${fmt(Math.round(r.up))} m`} l="bergauf" />}
              {r.volume > 0 && <Hero v={`${fmt(Math.round(r.volume / 1000))} t`} l="gehoben" />}
            </View>
            {prev.count > 0 && <Text style={{ color: '#A5B4FC', fontSize: 12 }}>Prozent = Vergleich mit {year - 1}{year === now ? ' (ganzes Jahr)' : ''}</Text>}
            {Platform.OS === 'web' && <Button title="Als Bild teilen" icon="share-outline" onPress={share} />}
          </View>

          <Card>
            <SecLabel>Monat für Monat</SecLabel>
            <Segmented options={[{ value: 'std', label: 'Stunden' }, { value: 'km', label: 'km' }, { value: 'anz', label: 'Anzahl' }]} value={metric} onChange={setMetric} />
            <BarChart data={r.months.map((m, i) => ({ label: MON[i], value: metric === 'std' ? Math.round(m.hours * 10) / 10 : metric === 'km' ? Math.round(m.km) : m.count }))} height={120} />
            {r.bestMonth !== null && <Text style={styles.text}>Stärkster Monat: <Text style={{ fontWeight: '700' }}>{MONTHS[r.bestMonth]}</Text> mit {fmt(Math.round(r.months[r.bestMonth].hours * 10) / 10)} Stunden.</Text>}
          </Card>

          <Card>
            <SecLabel>Deine Sportarten</SecLabel>
            {r.sports.map((s) => (
              <View key={s.type} style={{ gap: 4 }}>
                <View style={[styles.row, { gap: 8 }]}>
                  <SportIcon type={s.type} size={16} />
                  <Text style={[styles.text, { flex: 1 }]}>{SPORTS[s.type].label}</Text>
                  <Text style={styles.muted}>{s.count}× · {fmt(Math.round(s.hours * 10) / 10)} h{s.km > 0 ? ` · ${fmt(Math.round(s.km))} km` : ''}</Text>
                </View>
                <ProgressBar value={s.hours} max={r.sports[0].hours} color={SPORTS[s.type].color} />
              </View>
            ))}
          </Card>

          <Card>
            <SecLabel>Highlights</SecLabel>
            {r.longest && <Highlight icon="trail-sign-outline" title="Längste Tour" text={`${fmt(Math.round(r.longest.km * 10) / 10)} km · ${r.longest.w.name}`} sub={formatDay(dateKey(new Date(r.longest.w.startedAt)))} id={r.longest.w.id} />}
            {r.longestTime && <Highlight icon="time-outline" title="Längstes Training" text={`${formatDuration(r.longestTime.s)} · ${r.longestTime.w.name}`} sub={formatDay(dateKey(new Date(r.longestTime.w.startedAt)))} id={r.longestTime.w.id} />}
            {r.climb && r.climb.up >= 50 && <Highlight icon="trending-up-outline" title="Meiste Höhenmeter" text={`${fmt(Math.round(r.climb.up))} m · ${r.climb.w.name}`} sub={formatDay(dateKey(new Date(r.climb.w.startedAt)))} id={r.climb.w.id} />}
            {r.streak > 1 && <Highlight icon="flame-outline" title="Längste Serie" text={`${r.streak} Tage am Stück trainiert`} sub={r.streakEnd ? `bis ${formatDay(r.streakEnd)}` : ''} />}
            {r.topWeekday !== null && <Highlight icon="calendar-outline" title="Lieblingstag" text={`${WDAY[r.topWeekday]}`} sub={`Meistens ${r.topTime}`} />}
            {r.heaviest && <Highlight icon="barbell-outline" title="Stärkster Satz" text={`${r.heaviest.name}: ${fmt(r.heaviest.weight)} kg × ${r.heaviest.reps}`} sub={`geschätztes Maximum ${fmt(Math.round(r.heaviest.orm))} kg`} />}
          </Card>

          {r.prs.length > 0 && (
            <Card>
              <SecLabel>Bestzeiten {year}</SecLabel>
              {r.prs.map((p) => (
                <Pressable key={p.m} onPress={() => router.push(`/workout/${p.id}`)} style={styles.row}>
                  <Text style={[styles.text, { width: 120, fontWeight: '600' }]}>{p.allTime ? '🏆 ' : ''}{p.label}</Text>
                  <Text style={[styles.text, { flex: 1, fontVariant: ['tabular-nums'] }]}>{formatDuration(Math.round(p.s))}</Text>
                  <Text style={[styles.muted, { fontSize: 12 }]}>{formatDay(dateKey(new Date(p.date)))}</Text>
                </Pressable>
              ))}
              <Text style={[styles.muted, { fontSize: 12 }]}>🏆 = auch deine Bestzeit überhaupt.</Text>
            </Card>
          )}

          {(avgSleep !== null || stepsYear > 0 || fAge !== null) && (
            <Card>
              <SecLabel>Körper und Alltag</SecLabel>
              {stepsYear > 0 && <Text style={styles.text}>👣 {fmt(stepsYear)} Schritte, also etwa {fmt(Math.round(stepsYear * 0.00075))} km zu Fuß im Alltag.</Text>}
              {avgSleep !== null && <Text style={styles.text}>😴 Im Schnitt {Math.floor(avgSleep / 60)} h {Math.round(avgSleep % 60)} min Schlaf pro Nacht ({sleepYear.length} Nächte erfasst).</Text>}
              {fAge !== null && <Text style={styles.text}>💪 Fitnessalter {fAge} Jahre{fAge < data.profile.age ? `, ${data.profile.age - fAge} Jahre jünger als du bist` : ''}.</Text>}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

function Hero({ v, l, d }: { v: string; l: string; d?: number | null }) {
  return (
    <View style={{ width: '50%' }}>
      <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>{v}</Text>
      <Text style={{ color: '#A5B4FC', fontSize: 13 }}>
        {l}
        {d != null && d !== 0 ? <Text style={{ color: d > 0 ? '#86EFAC' : '#FCA5A5', fontWeight: '700' }}>  {d > 0 ? '+' : ''}{d} %</Text> : null}
      </Text>
    </View>
  );
}

function Highlight({ icon, title, text, sub, id }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; sub?: string; id?: string }) {
  return (
    <Pressable disabled={!id} onPress={() => id && router.push(`/workout/${id}`)} style={[styles.row, { gap: 12, paddingVertical: 4 }]}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.muted, { fontSize: 12 }]}>{title}</Text>
        <Text style={[styles.text, { fontWeight: '600' }]} numberOfLines={1}>{text}</Text>
        {sub ? <Text style={[styles.muted, { fontSize: 12 }]}>{sub}</Text> : null}
      </View>
      {id && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}

/** Alle Zahlen eines Jahres */
function review(all: Workout[], year: number) {
  const done = all.filter((w) => w.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const ws = done.filter((w) => new Date(w.startedAt).getFullYear() === year);
  const months = Array.from({ length: 12 }, () => ({ hours: 0, km: 0, count: 0 }));
  const bySport: Partial<Record<SportType, { count: number; hours: number; km: number }>> = {};
  const days = new Set<string>();
  const wday = Array(7).fill(0);
  const tod = { morgens: 0, mittags: 0, abends: 0 };
  let hours = 0, km = 0, up = 0, volume = 0;
  let longest: { w: Workout; km: number } | null = null;
  let longestTime: { w: Workout; s: number } | null = null;
  let climb: { w: Workout; up: number } | null = null;
  let heaviest: { name: string; weight: number; reps: number; orm: number } | null = null;
  const tracks: { lat: number; lon: number }[][] = [];
  for (const w of ws) {
    const d = new Date(w.startedAt);
    const s = activeSeconds(w);
    const k = distanceOf(w) / 1000;
    hours += s / 3600;
    km += k;
    const m = months[d.getMonth()];
    m.hours += s / 3600;
    m.km += k;
    m.count++;
    const b = (bySport[w.type] ??= { count: 0, hours: 0, km: 0 });
    b.count++;
    b.hours += s / 3600;
    b.km += k;
    days.add(dateKey(d));
    wday[d.getDay()]++;
    const h = d.getHours();
    if (h < 11) tod.morgens++;
    else if (h < 16) tod.mittags++;
    else tod.abends++;
    if (k > 0 && (!longest || k > longest.km)) longest = { w, km: k };
    if (!longestTime || s > longestTime.s) longestTime = { w, s };
    if (SPORTS[w.type].gps && w.track.length > 10) {
      const el = elevation(w.track, w.dem);
      if (el) {
        up += el.up;
        if (!climb || el.up > climb.up) climb = { w, up: el.up };
      }
      tracks.push(w.track);
    }
    if (SPORTS[w.type].sets) {
      volume += workoutVolume(w);
      for (const e of w.exercises)
        for (const st of countedSets(e.sets)) {
          const orm = oneRepMax(st.weight, st.reps);
          if (st.weight > 0 && (!heaviest || orm > heaviest.orm)) heaviest = { name: e.name, weight: st.weight, reps: st.reps, orm };
        }
    }
  }
  // Serie: aufeinanderfolgende Tage mit Training
  let streak = 0, cur = 0, streakEnd: string | null = null, last = '';
  for (const dk of [...days].sort()) {
    const prevDay = last ? new Date(new Date(last + 'T12:00').getTime() + 86400000) : null;
    cur = prevDay && dateKey(prevDay) === dk ? cur + 1 : 1;
    if (cur > streak) {
      streak = cur;
      streakEnd = dk;
    }
    last = dk;
  }
  // Bestzeiten des Jahres und ob sie auch Allzeit-Bestzeiten sind
  const bestYear: Record<number, { s: number; id: string; date: string }> = {};
  const bestBefore: Record<number, number> = {};
  for (const w of done) {
    if (!SPORTS[w.type].pace || w.track.length < 10) continue;
    const y = new Date(w.startedAt).getFullYear();
    for (const e of bestEfforts(w.track)) {
      if (y === year && (!bestYear[e.m] || e.seconds < bestYear[e.m].s)) bestYear[e.m] = { s: e.seconds, id: w.id, date: w.startedAt };
      if (y < year) bestBefore[e.m] = Math.min(bestBefore[e.m] ?? Infinity, e.seconds);
    }
  }
  const prs = EFFORT_DISTANCES.filter((d) => bestYear[d.m]).map((d) => ({ ...d, ...bestYear[d.m], allTime: !(bestBefore[d.m] <= bestYear[d.m].s) }));
  const sports = (Object.entries(bySport) as [SportType, { count: number; hours: number; km: number }][])
    .map(([type, v]) => ({ type, ...v }))
    .sort((a, b) => b.hours - a.hours);
  const bestMonth = months.some((m) => m.hours > 0) ? months.reduce((bi, m, i) => (m.hours > months[bi].hours ? i : bi), 0) : null;
  const topWeekday = ws.length ? wday.indexOf(Math.max(...wday)) : null;
  const topTime = (Object.entries(tod).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'morgens');
  // Heatmap fürs Bild: nur die Gegend, in der die meisten Wege starten
  const home = tracks.length ? tracks[Math.floor(tracks.length / 2)][0] : null;
  const near = home ? tracks.filter((t) => haversine(t[0], home) < 40000) : [];
  return {
    count: ws.length, hours, km, up, volume, days: days.size, months, sports, longest, longestTime, climb, heaviest, streak, streakEnd, prs,
    bestMonth, topWeekday, topTime, topSport: sports[0]?.type, tracks: near,
  };
}
