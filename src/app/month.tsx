import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useState } from 'react';

import { SecLabel } from '@/components/Daily';
import { SportIcon } from '@/components/SportIcon';
import { Card, colors, EmptyState, Screen, styles } from '@/components/ui';
import { activeSeconds, bestEfforts, distanceOf } from '@/lib/analysis';
import { dayStrain, recoveryForDay } from '@/lib/daily';
import { dateKey, fmt, formatDay, formatDuration } from '@/lib/format';
import { SPORTS } from '@/lib/sports';
import { AppData, useStore } from '@/lib/store';
import { countedSets } from '@/lib/workouts';

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Monatsbericht mit Vergleich zum Vormonat */
export default function MonthScreen() {
  const { data } = useStore();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const shift = (d: number) => setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));
  const isNow = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const cur = monthStats(data, ym.y, ym.m);
  const pm = ym.m === 0 ? { y: ym.y - 1, m: 11 } : { y: ym.y, m: ym.m - 1 };
  const prev = monthStats(data, pm.y, pm.m);

  const rows: { label: string; a: number | null; b: number | null; show: (v: number) => string; better: 'up' | 'down' | null }[] = [
    { label: 'Trainings', a: cur.count, b: prev.count, show: (v) => String(v), better: 'up' },
    { label: 'Trainingszeit', a: cur.hours, b: prev.hours, show: (v) => `${fmt(Math.round(v * 10) / 10)} h`, better: 'up' },
    { label: 'Strecke', a: cur.km, b: prev.km, show: (v) => `${fmt(Math.round(v * 10) / 10)} km`, better: 'up' },
    { label: 'Aktive Tage', a: cur.days, b: prev.days, show: (v) => String(v), better: 'up' },
    { label: 'Krafttraining (Sätze)', a: cur.sets, b: prev.sets, show: (v) => String(v), better: 'up' },
    { label: 'Ø Belastung pro Tag', a: cur.strain, b: prev.strain, show: (v) => fmt(Math.round(v * 10) / 10), better: null },
    { label: 'Ø Erholung', a: cur.recovery, b: prev.recovery, show: (v) => `${Math.round(v)} %`, better: 'up' },
    { label: 'Ø Schlaf', a: cur.sleep, b: prev.sleep, show: (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} h`, better: 'up' },
    { label: 'Ø Schritte', a: cur.steps, b: prev.steps, show: (v) => fmt(Math.round(v)), better: 'up' },
    { label: 'Gewicht (Monatsende)', a: cur.weight, b: prev.weight, show: (v) => `${fmt(v)} kg`, better: null },
  ];

  const summary = (() => {
    if (!cur.count) return isNow ? 'Diesen Monat noch kein Training. Der Monat ist noch jung!' : 'In diesem Monat gab es kein Training.';
    const d = prev.hours ? Math.round(((cur.hours - prev.hours) / prev.hours) * 100) : null;
    const t = d === null ? `${cur.count} Trainings in ${MONTHS[ym.m]}.` : d >= 10 ? `${d} % mehr Trainingszeit als im ${MONTHS[pm.m]}. Stark!` : d <= -10 ? `${Math.abs(d)} % weniger Trainingszeit als im ${MONTHS[pm.m]}${isNow ? ', der Monat läuft aber noch' : ''}.` : `Ungefähr so viel wie im ${MONTHS[pm.m]}. Schön beständig.`;
    return t + (cur.prs ? ` Dazu ${cur.prs} neue Bestzeit${cur.prs > 1 ? 'en' : ''}.` : '');
  })();

  return (
    <Screen>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Pressable onPress={() => shift(-1)} hitSlop={10} accessibilityLabel="Voriger Monat"><Ionicons name="chevron-back" size={24} color={colors.primary} /></Pressable>
        <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>{MONTHS[ym.m]} {ym.y}</Text>
        <Pressable onPress={() => !isNow && shift(1)} hitSlop={10} accessibilityLabel="Nächster Monat"><Ionicons name="chevron-forward" size={24} color={isNow ? colors.border : colors.primary} /></Pressable>
      </View>
      <View style={{ backgroundColor: colors.primarySoft, borderRadius: 14, padding: 12 }}>
        <Text style={{ color: colors.primaryText, fontWeight: '600', lineHeight: 21 }}>{summary}</Text>
      </View>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <View style={[styles.row, { paddingVertical: 6 }]}>
          <Text style={[styles.muted, { flex: 1, fontSize: 12 }]} />
          <Text style={[styles.muted, { width: 80, textAlign: 'right', fontSize: 12 }]}>{MONTHS[ym.m].slice(0, 3)}</Text>
          <Text style={[styles.muted, { width: 72, textAlign: 'right', fontSize: 12 }]}>{MONTHS[pm.m].slice(0, 3)}</Text>
          <View style={{ width: 52 }} />
        </View>
        {rows.filter((r) => r.a !== null || r.b !== null).map((r, i) => {
          const diff = r.a !== null && r.b !== null && r.b !== 0 ? Math.round(((r.a - r.b) / Math.abs(r.b)) * 100) : null;
          const good = diff === null || r.better === null || diff === 0 ? null : (diff > 0) === (r.better === 'up');
          return (
            <View key={r.label} style={[styles.row, { paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Text style={[styles.text, { flex: 1 }]}>{r.label}</Text>
              <Text style={[styles.text, { width: 80, textAlign: 'right', fontWeight: '700' }]}>{r.a !== null ? r.show(r.a) : '–'}</Text>
              <Text style={[styles.muted, { width: 72, textAlign: 'right' }]}>{r.b !== null ? r.show(r.b) : '–'}</Text>
              <Text style={{ width: 52, textAlign: 'right', fontSize: 12, fontWeight: '700', color: good === null ? colors.muted : good ? colors.success : colors.danger }}>
                {diff === null || diff === 0 ? '' : `${diff > 0 ? '+' : '−'}${Math.abs(diff)} %`}
              </Text>
            </View>
          );
        })}
      </Card>

      {cur.sports.length > 0 && (
        <Card>
          <SecLabel>Sportarten</SecLabel>
          {cur.sports.map((s) => (
            <View key={s.type} style={[styles.row, { gap: 8 }]}>
              <SportIcon type={s.type} size={16} />
              <Text style={[styles.text, { flex: 1 }]}>{SPORTS[s.type].label}</Text>
              <Text style={styles.muted}>{s.count}× · {formatDuration(Math.round(s.secs))}</Text>
            </View>
          ))}
        </Card>
      )}

      {cur.top.length > 0 ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          <SecLabel>Größte Einheiten</SecLabel>
          {cur.top.map((w, i) => (
            <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)} style={[styles.row, { paddingVertical: 9, gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }]}>
              <SportIcon type={w.type} size={16} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.text, { fontWeight: '600' }]} numberOfLines={1}>{w.name}</Text>
                <Text style={[styles.muted, { fontSize: 12 }]}>{formatDay(dateKey(new Date(w.startedAt)))}</Text>
              </View>
              <Text style={styles.muted}>{formatDuration(activeSeconds(w))}</Text>
            </Pressable>
          ))}
        </Card>
      ) : (
        <EmptyState icon="calendar-outline" text="Keine Trainings in diesem Monat." />
      )}
      <Pressable onPress={() => router.push('/year')}>
        <Text style={{ color: colors.primary, textAlign: 'center', fontWeight: '600' }}>Zum Jahresrückblick ›</Text>
      </Pressable>
    </Screen>
  );
}

function monthStats(data: AppData, y: number, m: number) {
  const inMonth = (d: string) => d.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`);
  const ws = data.workouts.filter((w) => w.finishedAt && inMonth(dateKey(new Date(w.startedAt))));
  const today = dateKey();
  const daysIn = new Date(y, m + 1, 0).getDate();
  const keys = Array.from({ length: daysIn }, (_, i) => dateKey(new Date(y, m, i + 1))).filter((k) => k <= today);
  const avg = (a: number[]) => (a.length ? a.reduce((x, z) => x + z, 0) / a.length : null);
  const sports: Record<string, { type: (typeof ws)[number]['type']; count: number; secs: number }> = {};
  ws.forEach((w) => {
    const s = (sports[w.type] ??= { type: w.type, count: 0, secs: 0 });
    s.count++;
    s.secs += activeSeconds(w);
  });
  // neue Bestzeiten in diesem Monat
  let prs = 0;
  const best: Record<number, number> = {};
  for (const w of data.workouts.filter((x) => x.finishedAt && SPORTS[x.type].pace && x.track.length > 10).sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const mine = inMonth(dateKey(new Date(w.startedAt)));
    let pr = false;
    for (const e of bestEfforts(w.track)) {
      if (best[e.m] !== undefined && e.seconds < best[e.m] && mine) pr = true;
      best[e.m] = Math.min(best[e.m] ?? Infinity, e.seconds);
    }
    if (pr) prs++;
  }
  const weights = data.bodyWeights.filter((b) => inMonth(b.date));
  return {
    count: ws.length,
    hours: ws.reduce((s, w) => s + activeSeconds(w), 0) / 3600,
    km: ws.reduce((s, w) => s + distanceOf(w), 0) / 1000,
    days: new Set(ws.map((w) => dateKey(new Date(w.startedAt)))).size,
    sets: ws.reduce((s, w) => s + w.exercises.reduce((a, e) => a + countedSets(e.sets).length, 0), 0),
    strain: keys.length ? avg(keys.map((k) => dayStrain(data, k))) : null,
    recovery: avg(keys.map((k) => recoveryForDay(data, k)?.score).filter((v): v is number => typeof v === 'number')),
    sleep: avg(data.sleep.filter((s) => inMonth(s.date)).map((s) => s.asleepMin)),
    steps: avg(Object.entries(data.steps).filter(([d]) => inMonth(d)).map(([, v]) => v)),
    weight: weights.length ? weights[weights.length - 1].kg : null,
    sports: Object.values(sports).sort((a, b) => b.secs - a.secs),
    top: [...ws].sort((a, b) => activeSeconds(b) - activeSeconds(a)).slice(0, 5),
    prs,
  };
}
