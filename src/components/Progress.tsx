import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { bestEfforts, EFFORT_DISTANCES } from '@/lib/analysis';
import { fitnessCurve, formLabel, predictTime, RACES, vo2History, vo2Label, currentVo2 } from '@/lib/fitness';
import { dateKey, formatDuration, formatPace, formatShort } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { badges, monthChallenges, weekStreak } from '@/lib/achievements';
import { fmt } from '@/lib/format';
import { AppData, Profile, useStore, Workout } from '@/lib/store';
import { LineChart } from './charts';
import { Button, Card, colors, ProgressBar, SectionTitle, styles } from './ui';

const day = (v: number) => formatShort(dateKey(new Date(v)));

/** Fitness, Ermüdung und Form über die letzten 90 Tage */
export function FormCard({ workouts, profile }: { workouts: Workout[]; profile: Profile }) {
  const c = useMemo(() => fitnessCurve(workouts, profile, 90), [workouts, profile]);
  const l = formLabel(c.form, c.fit);
  return (
    <>
      <SectionTitle>Fitness und Form</SectionTitle>
      <Card>
        <View style={[styles.row, { justifyContent: 'space-around' }]}>
          <Val v={Math.round(c.fit)} l="Fitness" color="#2563EB" />
          <Val v={Math.round(c.fat)} l="Ermüdung" color="#DB2777" />
          <Val v={Math.round(c.form)} l="Form" color={l.color} />
        </View>
        <Text style={[styles.text, { fontWeight: '700', color: l.color }]}>{l.text}</Text>
        <Text style={styles.muted}>{l.tip}</Text>
        {c.series.length > 1 && (
          <LineChart
            points={c.series.map((p) => ({ x: p.x, y: p.fit }))}
            extra={[
              { points: c.series.map((p) => ({ x: p.x, y: p.fat })), color: '#DB2777', dashed: true },
              { points: c.series.map((p) => ({ x: p.x, y: p.form })), color: l.color },
            ]}
            color="#2563EB"
            height={150}
            formatX={day}
          />
        )}
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Blau = Fitness (Belastung der letzten 6 Wochen), Pink gestrichelt = Ermüdung (letzte 7 Tage), dritte Linie = Form
          (Fitness minus Ermüdung). Trainings ohne Puls werden aus Dauer und Sportart geschätzt.
        </Text>
      </Card>
    </>
  );
}

/** VO2max mit Verlauf und Zielzeiten */
export function Vo2Card({ workouts, profile }: { workouts: Workout[]; profile: Profile }) {
  const now = useMemo(() => currentVo2(workouts, profile), [workouts, profile]);
  const hist = useMemo(() => vo2History(workouts, profile), [workouts, profile]);
  return (
    <>
      <SectionTitle>Ausdauer (VO2max)</SectionTitle>
      <Card>
        {now === null ? (
          <Text style={styles.muted}>
            Nach einem Lauf ab 15 Minuten mit Pulsgurt schätzt die App hier deine VO2max und mögliche Wettkampfzeiten.
          </Text>
        ) : (
          <>
            <View style={[styles.row, { alignItems: 'flex-end', gap: 8 }]}>
              <Text style={{ fontSize: 40, fontWeight: '800', color: colors.text }}>{now.toFixed(1).replace('.', ',')}</Text>
              <Text style={[styles.muted, { paddingBottom: 8 }]}>ml/kg/min · {vo2Label(now, profile)}</Text>
            </View>
            {hist.length > 1 && <LineChart points={hist} color={SPORTS.run.color} height={110} formatX={day} formatY={(v) => v.toFixed(0)} />}
            <Text style={styles.h2}>Mögliche Wettkampfzeiten</Text>
            {RACES.map((r) => {
              const t = predictTime(now, r.m);
              return (
                <View key={r.m} style={styles.row}>
                  <Text style={[styles.text, { flex: 1 }]}>{r.label}</Text>
                  <Text style={[styles.text, { fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{formatDuration(t)}</Text>
                  <Text style={[styles.muted, { width: 80, textAlign: 'right' }]}>{formatPace((t / r.m) * 1000)} /km</Text>
                </View>
              );
            })}
            <Text style={[styles.muted, { fontSize: 12 }]}>
              Geschätzt aus Tempo (steigungsbereinigt) und Puls deiner Läufe der letzten 30 Tage. Die Zeiten gelten bei
              passendem Training für die Strecke. Für lange Strecken sind sie eher optimistisch.
            </Text>
          </>
        )}
      </Card>
    </>
  );
}

/** Persönliche Bestzeiten über alle Läufe */
export function RecordsCard({ workouts }: { workouts: Workout[] }) {
  const recs = useMemo(() => {
    const best: Record<number, { s: number; id: string; date: string }> = {};
    for (const w of workouts) {
      if (!w.finishedAt || !SPORTS[w.type].pace || w.track.length < 10) continue;
      for (const e of bestEfforts(w.track)) {
        if (!best[e.m] || e.seconds < best[e.m].s) best[e.m] = { s: e.seconds, id: w.id, date: w.startedAt };
      }
    }
    return EFFORT_DISTANCES.filter((d) => best[d.m]).map((d) => ({ ...d, ...best[d.m] }));
  }, [workouts]);
  if (!recs.length) return null;
  return (
    <>
      <SectionTitle>Bestzeiten</SectionTitle>
      <Card style={{ gap: 8 }}>
        {recs.map((r) => (
          <Pressable key={r.m} onPress={() => router.push(`/workout/${r.id}`)} style={styles.row}>
            <Text style={[styles.text, { width: 110, fontWeight: '600' }]}>🏆 {r.label}</Text>
            <Text style={[styles.text, { flex: 1, fontVariant: ['tabular-nums'] }]}>{formatDuration(Math.round(r.s))}</Text>
            <Text style={styles.muted}>{formatShort(dateKey(new Date(r.date)))}</Text>
          </Pressable>
        ))}
      </Card>
    </>
  );
}

function Val({ v, l, color }: { v: number; l: string; color: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 26, fontWeight: '800', color }}>{v}</Text>
      <Text style={[styles.muted, { fontSize: 12 }]}>{l}</Text>
    </View>
  );
}

/** Serie, Monats-Challenges und Abzeichen */
export function MotivationCard({ data, workouts }: { data: AppData; workouts: Workout[] }) {
  const { update } = useStore();
  const [showAll, setShowAll] = useState(false);
  const streak = useMemo(() => weekStreak(workouts), [workouts]);
  const ch = useMemo(() => monthChallenges(workouts), [workouts]);
  const list = useMemo(() => badges(workouts, data.recovery), [workouts, data.recovery]);
  const got = list.filter((b) => b.at).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  const seen = new Set(data.badgesSeen ?? []);
  // Beim allerersten Öffnen nicht alles auf einmal feiern: nur Abzeichen der letzten 14 Tage
  const fresh = got.filter((b) => !seen.has(b.id) && Date.now() - Date.parse(b.at!) < 14 * 86400000);
  const shown = showAll ? list : got.slice(0, 6);

  return (
    <>
      {fresh.length > 0 && (
        <Card style={{ borderColor: '#D97706', borderWidth: 2 }}>
          <Text style={styles.h2}>Neues Abzeichen!</Text>
          {fresh.map((b) => (
            <Text key={b.id} style={[styles.text, { fontSize: 17 }]}>
              {b.icon} <Text style={{ fontWeight: '700' }}>{b.title}</Text> · {b.text}
            </Text>
          ))}
          <Button title="Super!" small onPress={() => update((d) => ({ ...d, badgesSeen: [...(d.badgesSeen ?? []), ...fresh.map((b) => b.id)] }))} />
        </Card>
      )}
      <SectionTitle>Motivation</SectionTitle>
      <Card>
        <View style={[styles.row, { gap: 12 }]}>
          <Text style={{ fontSize: 34 }}>🔥</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.text, { fontWeight: '800', fontSize: 20 }]}>
              {streak.weeks} {streak.weeks === 1 ? 'Woche' : 'Wochen'} in Folge
            </Text>
            <Text style={styles.muted}>
              {streak.thisWeekDone ? 'Diese Woche schon trainiert. Weiter so!' : streak.weeks ? 'Trainiere diese Woche, damit die Serie hält.' : 'Trainiere jede Woche mindestens einmal, um eine Serie aufzubauen.'}
            </Text>
          </View>
        </View>
      </Card>
      <Card>
        <Text style={styles.h2}>Challenges im {ch.monthName}</Text>
        {ch.items.map((c) => (
          <View key={c.title} style={{ gap: 4 }}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={styles.text}>
                {c.icon} {c.title}
              </Text>
              <Text style={[styles.text, { fontWeight: '700' }]}>
                {c.value >= c.goal ? '✓ ' : ''}
                {fmt(Math.floor(c.value))} / {c.goal} {c.unit}
              </Text>
            </View>
            <ProgressBar value={c.value} max={c.goal} color={c.value >= c.goal ? colors.success : colors.primary} />
          </View>
        ))}
        <Text style={[styles.muted, { fontSize: 12 }]}>Noch {ch.daysLeft} Tage. Die Ziele liegen etwas über deinem Schnitt der letzten 3 Monate.</Text>
      </Card>
      <Card>
        <Text style={styles.h2}>
          Abzeichen · {got.length} von {list.length}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {shown.map((b) => (
            <View key={b.id} style={{ width: '31%', alignItems: 'center', padding: 6, opacity: b.at ? 1 : 0.35 }}>
              <Text style={{ fontSize: 30 }}>{b.icon}</Text>
              <Text style={[styles.text, { fontSize: 12, fontWeight: '700', textAlign: 'center' }]}>{b.title}</Text>
              <Text style={[styles.muted, { fontSize: 11, textAlign: 'center' }]}>{b.at ? formatShort(dateKey(new Date(b.at))) : b.text}</Text>
            </View>
          ))}
        </View>
        <Button title={showAll ? 'Weniger zeigen' : 'Alle Abzeichen'} variant="ghost" small onPress={() => setShowAll(!showAll)} />
      </Card>
    </>
  );
}
