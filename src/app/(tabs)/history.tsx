import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { RouteShape } from '@/components/charts';
import { ShowMore } from '@/components/Daily';
import { PhotoThumb } from '@/components/Photos';
import { SportIcon } from '@/components/SportIcon';
import { actionSheet, removeWithUndo, SwipeRow } from '@/components/feedback';
import { tap } from '@/components/motion';
import { Button, Card, Chip, colors, EmptyState, NumberField, ProgressBar, Screen, Segmented, styles, Pager } from '@/components/ui';
import { activeSeconds, bestEfforts, distanceOf, hrStats } from '@/lib/analysis';
import { dateKey, fmt, formatDuration, formatPace } from '@/lib/format';
import { SPORT_ORDER, SPORTS } from '@/lib/sports';
import { SportType, useStore, Workout } from '@/lib/store';
import { useFinishedWorkouts, workoutVolume } from '@/lib/workouts';

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export default function HistoryScreen() {
  const { data } = useStore();
  const done = useFinishedWorkouts(data.workouts);
  const [view, setView] = useState<'liste' | 'kalender'>('liste');
  const [filter, setFilter] = useState<SportType | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const used = SPORT_ORDER.filter((t) => done.some((w) => w.type === t));
  const list = useMemo(() => done.filter((w) => (!filter || w.type === filter) && (!day || dateKey(new Date(w.startedAt)) === day)), [done, filter, day]);
  const prs = usePrs(done);

  return (
    <Screen>
      <Segmented options={[{ value: 'liste', label: 'Liste' }, { value: 'kalender', label: 'Kalender' }]} value={view} onChange={(v) => { setView(v); setDay(null); }} />
      {view === 'kalender' && <Calendar workouts={done} day={day} onDay={setDay} />}
      {view === 'liste' && used.length > 1 && (
        <View style={styles.chipWrap}>
          <Chip label="Alle" active={!filter} onPress={() => setFilter(null)} />
          <ShowMore items={used} first={5} render={(t) => <Chip key={t} label={SPORTS[t].label} active={filter === t} onPress={() => setFilter(t)} />} />
        </View>
      )}
      {done.length === 0 && <EmptyState icon="time-outline" text="Noch keine Trainings aufgezeichnet." />}
      {(view === 'liste' || day) && <ShowMore items={list} first={15} render={(w) => <WorkoutCard key={w.id} w={w} pr={prs[w.id]} />} />}
    </Screen>
  );
}

/** Bestzeiten: bei welchem Training wurde eine neue Bestzeit gelaufen? */
function usePrs(done: Workout[]) {
  return useMemo(() => {
    const best: Record<number, number> = {};
    const out: Record<string, string> = {};
    for (const w of [...done].reverse()) {
      if (!SPORTS[w.type].pace || w.track.length < 10) continue;
      for (const e of bestEfforts(w.track)) {
        if (!best[e.m] || e.seconds < best[e.m]) {
          if (best[e.m]) out[w.id] = `Neue Bestzeit ${e.label}`;
          best[e.m] = e.seconds;
        }
      }
    }
    return out;
  }, [done]);
}

const WorkoutCard = memo(function WorkoutCard({ w, pr }: { w: Workout; pr?: string }) {
  const hr = hrStats(w.hr);
  const secs = activeSeconds(w);
  const dist = distanceOf(w);
  const d = new Date(w.startedAt);
  const when = `${WD[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}. · ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
  const stats: [string, string][] = [];
  if (dist > 0) stats.push([`${fmt(Math.round(dist / 10) / 100)} km`, 'Distanz']);
  if (dist > 0 && SPORTS[w.type].pace) stats.push([formatPace(secs / (dist / 1000)), 'Ø /km']);
  else if (dist > 0) stats.push([`${fmt(Math.round((dist / 1000 / (secs / 3600)) * 10) / 10)}`, 'km/h']);
  stats.push([formatDuration(secs), 'Zeit']);
  if (SPORTS[w.type].sets) stats.push([`${fmt(workoutVolume(w))} kg`, 'bewegt']);
  if (hr && stats.length < 4) stats.push([`${hr.avg}`, 'Ø Puls']);
  const { update } = useStore();
  const remove = () => removeWithUndo('Training gelöscht', update, (d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== w.id) }));
  const more = () =>
    actionSheet(w.name, [
      { label: 'Öffnen', icon: 'open-outline', onPress: () => router.push(`/workout/${w.id}`) },
      ...(w.track.length > 1 ? [{ label: 'Karte groß anzeigen', icon: 'map-outline' as const, onPress: () => router.push(`/map/${w.id}`) }] : []),
      ...(!SPORTS[w.type].sets ? [{ label: 'Nochmal starten', icon: 'play-outline' as const, onPress: () => router.push(`/start/${w.type}`) }] : []),
      { label: 'Löschen', icon: 'trash-outline', destructive: true, onPress: remove },
    ]);
  return (
    <SwipeRow onDelete={remove}>
    <Pressable onPress={() => router.push(`/workout/${w.id}`)} onLongPress={more} delayLongPress={450} style={({ pressed }) => tap(pressed, 0.985)}>
      <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        {(w.track.length > 10 || !!w.photos?.length) && (
          <View style={{ backgroundColor: colors.bg, flexDirection: 'row' }}>
            {w.track.length > 10 && <View style={{ flex: 1 }}><RouteShape track={w.track} color={SPORTS[w.type].color} height={130} /></View>}
            {!!w.photos?.length && <View style={{ flex: 1 }}><PhotoThumb id={w.photos[0]} /></View>}
          </View>
        )}
        <View style={{ padding: 12, gap: 8 }}>

          <View style={[styles.row, { gap: 10 }]}>
            <SportIcon type={w.type} size={18} />
            <View style={{ flex: 1 }}>
              <Text style={styles.h2} numberOfLines={1}>{w.name}</Text>
              <Text style={[styles.muted, { fontSize: 12 }]}>{when}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </View>
          <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap' }}>
            {stats.slice(0, 4).map(([v, l]) => (
              <View key={l}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{v}</Text>
                <Text style={[styles.muted, { fontSize: 11 }]}>{l}</Text>
              </View>
            ))}
          </View>
          {SPORTS[w.type].sets && w.exercises.length > 0 && (
            <Text style={[styles.muted, { fontSize: 12 }]} numberOfLines={1}>{w.exercises.map((e) => e.name).join(', ')}</Text>
          )}
          {w.note ? <Text style={[styles.text, { fontStyle: 'italic', fontSize: 14 }]} numberOfLines={2}>„{w.note}“</Text> : null}
          {pr && <Text style={{ fontSize: 12, fontWeight: '700', color: colors.warn }}>🏆 {pr}</Text>}
        </View>
      </Card>
    </Pressable>
    </SwipeRow>
  );
});

/** Monatskalender: Trainingstage farbig, Jahresziel in km */
function Calendar({ workouts, day, onDay }: { workouts: Workout[]; day: string | null; onDay: (d: string | null) => void }) {
  const { data, update } = useStore();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const first = new Date(ym.y, ym.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysIn = new Date(ym.y, ym.m + 1, 0).getDate();
  const byDay: Record<string, Workout[]> = {};
  workouts.forEach((w) => (byDay[dateKey(new Date(w.startedAt))] ??= []).push(w));
  const cells = [...Array(offset).fill(null), ...Array.from({ length: daysIn }, (_, i) => dateKey(new Date(ym.y, ym.m, i + 1)))];
  const monthW = workouts.filter((w) => { const d = new Date(w.startedAt); return d.getFullYear() === ym.y && d.getMonth() === ym.m; });
  const monthKm = monthW.reduce((s, w) => s + distanceOf(w), 0) / 1000;
  const yearKm = workouts.filter((w) => new Date(w.startedAt).getFullYear() === ym.y).reduce((s, w) => s + distanceOf(w), 0) / 1000;
  const activeDays = new Set(monthW.map((w) => dateKey(new Date(w.startedAt)))).size;
  const goal = data.yearGoalKm;
  const dayOfYear = (Date.now() - new Date(ym.y, 0, 1).getTime()) / 86400000;
  const expected = ym.y === now.getFullYear() ? (goal * dayOfYear) / 365 : goal;
  const [editGoal, setEditGoal] = useState(false);
  const shift = (d: number) => { onDay(null); setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 })); };
  return (
    <>
      <Card>
        <Pager title={`${MON[ym.m]} ${ym.y}`} label="Monat" onPrev={() => shift(-1)} onNext={() => shift(1)} />
        <View style={{ flexDirection: 'row' }}>
          {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => <Text key={d} style={[styles.muted, { flex: 1, textAlign: 'center', fontSize: 12 }]}>{d}</Text>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            const ws = d ? byDay[d] ?? [] : [];
            const sel = d === day;
            return (
              <Pressable key={i} disabled={!d} onPress={() => d && onDay(sel ? null : d)} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
                {d && (
                  <View style={{
                    flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 2,
                    backgroundColor: ws.length ? SPORTS[ws[0].type].color : 'transparent',
                    borderWidth: sel ? 2 : d === dateKey() ? 1 : 0, borderColor: sel ? colors.text : colors.primary,
                  }}>
                    <Text style={{ fontSize: 13, fontWeight: ws.length ? '700' : '400', color: ws.length ? '#fff' : colors.text }}>{Number(d.slice(8))}</Text>
                    {ws.length > 1 && <Text style={{ fontSize: 8, color: '#fff' }}>{'●'.repeat(Math.min(3, ws.length))}</Text>}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.muted}>{activeDays} aktive Tage · {monthW.length} Trainings · {fmt(Math.round(monthKm * 10) / 10)} km</Text>
        <Button title="Monatsbericht" icon="document-text-outline" variant="secondary" small onPress={() => router.push('/month')} />
      </Card>
      <Card>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={styles.h2}>Jahresziel {ym.y}</Text>
          <Button title={goal ? 'Ändern' : 'Ziel setzen'} variant="ghost" small onPress={() => setEditGoal(!editGoal)} />
        </View>
        {editGoal && (
          <View style={styles.row}>
            <Text style={styles.text}>Kilometer im Jahr:</Text>
            <NumberField value={goal} onChange={(v) => update((d) => ({ ...d, yearGoalKm: Math.round(v) }))} integer style={{ flex: 1 }} />
          </View>
        )}
        {goal > 0 ? (
          <>
            <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text }}>{fmt(Math.round(yearKm))} <Text style={styles.muted}>von {fmt(goal)} km</Text></Text>
            <ProgressBar value={yearKm} max={goal} color={yearKm >= expected ? colors.success : colors.primary} />
            <Text style={styles.muted}>
              {yearKm >= goal ? 'Ziel erreicht!' : yearKm >= expected ? `Du liegst ${fmt(Math.round(yearKm - expected))} km vor dem Plan.` : `Noch ${fmt(Math.round(expected - yearKm))} km hinter dem Plan. Pro Woche brauchst du jetzt etwa ${fmt(Math.round(((goal - yearKm) / Math.max(1, (365 - dayOfYear) / 7)) * 10) / 10)} km.`}
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>{fmt(Math.round(yearKm))} km in diesem Jahr. Setz dir ein Ziel, z. B. 500 oder 1.000 km.</Text>
        )}
      </Card>
      {day && !(byDay[day]?.length) && <Text style={styles.muted}>An diesem Tag kein Training.</Text>}
    </>
  );
}
