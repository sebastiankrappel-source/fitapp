import Ionicons from '@expo/vector-icons/Ionicons';
import { CountText } from '@/components/motion';
import { plannedToday } from '@/lib/schedule';
import { overtraining } from '@/lib/overtraining';
import { sleepCoach } from '@/lib/coach';
import { energyLine } from '@/components/Energy';
import { backupDue, saveBackup, useBackupPhotos } from '@/lib/backup';
import { IntakeCard } from '@/components/Intake';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { BodyFigure, Fills } from '@/components/BodyFigure';
import { dayTitle, Delta, goTrend, Ring, SecLabel, weekdayShort } from '@/components/Daily';
import { SportIcon } from '@/components/SportIcon';
import { Button, Card, colors, ProgressBar, Screen, SectionTitle, styles } from '@/components/ui';
import { activeSeconds, distanceOf } from '@/lib/analysis';
import { dayStrain, formatHm, metricById, metricCompare, outlook, recommendedStrain, recoveryForDay, scoreColor, sleepOn, sleepScore, workoutsOn, workoutStrain,
} from '@/lib/daily';
import { findExercise, Region } from '@/lib/exerciseLibrary';
import { addDays, dateKey, fmt, formatDuration, weekStart } from '@/lib/format';
import { nextSession } from '@/lib/runPlans';
import { SPORTS } from '@/lib/sports';
import { AppData, useStore } from '@/lib/store';
import { finishedWorkouts } from '@/lib/workouts';

const ALL_REGIONS: Region[] = ['brust', 'ruecken', 'nacken', 'sch', 'bizeps', 'trizeps', 'unterarm', 'beine', 'beinhinten', 'adduktoren', 'po', 'waden', 'bauch'];


export default function TodayScreen() {
  const { data } = useStore();
  const [date, setDate] = useState(dateKey());
  const isToday = date === dateKey();
  const layout = data.homeLayout;
  const sections = layout.sections.filter((s) => !layout.hidden.includes(s));

  return (
    <Screen>
      <DayHeader date={date} setDate={setDate} />
      <Rings date={date} />
      <OverloadBanner date={date} />
      {isToday && <BackupReminder />}
      {sections.map((s) => {
        switch (s) {
          case 'werte': return <BodyValues key={s} date={date} />;
          case 'tag': return <MyDay key={s} date={date} />;
          case 'nacht': return isToday ? <Tonight key={s} date={date} /> : null;
          case 'tagebuch': return <DiaryWeek key={s} date={date} />;
          case 'dashboard': return <Dashboard key={s} date={date} />;
          case 'plan': return isToday ? <PlanTeaser key={s} /> : null;
          case 'woche': return isToday ? <WeekGoals key={s} /> : null;
          case 'muskeln': return <Muscles key={s} date={date} />;
          case 'essen': return <Food key={s} date={date} />;
          case 'genuss': return <IntakeCard key={s} date={date} />;
          case 'letzte': return isToday ? <LastWorkouts key={s} /> : null;
          default: return null;
        }
      })}
      <Button title="Startseite anpassen" icon="options-outline" variant="ghost" small onPress={() => router.push('/home-edit')} />
    </Screen>
  );
}

function DayHeader({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const today = dateKey();
  const btn = (icon: 'chevron-back' | 'chevron-forward', on: boolean, d: string, label: string) => (
    <Pressable
      onPress={() => on && setDate(d)}
      accessibilityLabel={label}
      hitSlop={8}
      style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.seg, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.3 }}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={[styles.row, { justifyContent: 'center', gap: 14, marginTop: -4 }]}>
      {btn('chevron-back', true, addDays(date, -1), 'Vortag')}
      <Pressable onPress={() => setDate(today)} accessibilityLabel="Zu heute">
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, minWidth: 150, textAlign: 'center' }}>{dayTitle(date)}</Text>
      </Pressable>
      {btn('chevron-forward', date < today, addDays(date, 1), 'Nächster Tag')}
    </View>
  );
}

function Rings({ date }: { date: string }) {
  const { data } = useStore();
  const sl = sleepScore(data, date);
  const rec = recoveryForDay(data, date);
  const strain = dayStrain(data, date);
  const target = recommendedStrain(rec?.score ?? null).max;
  const item = (label: string, path: string, ring: React.ReactNode) => (
    <Pressable onPress={() => router.push(`${path}?date=${date}` as never)} style={{ alignItems: 'center', gap: 4, flex: 1 }} accessibilityLabel={label}>
      {ring}
      <Text style={[styles.text, { fontSize: 13, fontWeight: '600' }]}>{label} ›</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {item('Schlaf', '/sleep',
        <Ring fraction={(sl?.score ?? 0) / 100} color={colors.sleep}>
          {sl ? <CountText value={sl.score} suffix=" %" style={ringNum} /> : <Text style={ringNum}>–</Text>}
        </Ring>)}
      {item('Erholung', '/recovery',
        <Ring fraction={(rec?.score ?? 0) / 100} color={scoreColor(rec?.score ?? null)}>
          {rec?.score != null ? <CountText value={rec.score} suffix=" %" style={ringNum} /> : <Text style={ringNum}>{rec ? '…' : '–'}</Text>}
        </Ring>)}
      {item('Belastung', '/strain',
        <Ring fraction={strain / 21} target={target / 21} color={colors.strain}>
          <CountText value={strain} decimals={1} style={[ringNum, { lineHeight: 26 }]} />
          <Text style={{ fontSize: 10, color: colors.muted }}>von 21</Text>
        </Ring>)}
    </View>
  );
}
const ringNum = { fontSize: 22, fontWeight: '800' as const, color: colors.text, fontVariant: ['tabular-nums' as const] };

/** Körperwerte im normalen Bereich? + Empfehlung für heute */
function BodyValues({ date }: { date: string }) {
  const { data } = useStore();
  const rec = recoveryForDay(data, date);
  const checks = ['hrv', 'rhr', 'sleep'].map((id) => {
    const m = metricById(id)!;
    const c = metricCompare(m, data, date);
    if (c.now === null || c.avg === null) return null;
    const off = (c.now - c.avg) / c.avg;
    return { label: m.label, ok: m.better === true ? off > -0.15 : m.better === false ? off < 0.08 : true };
  }).filter(Boolean) as { label: string; ok: boolean }[];
  const bad = checks.filter((c) => !c.ok);
  const r = recommendedStrain(rec?.score ?? null);
  const today = date === dateKey();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Pressable style={{ flex: 1 }} onPress={() => router.push(`/recovery?date=${date}`)}>
        <Card style={{ padding: 12, gap: 3, flex: 1 }}>
          <SecLabel>Körperwerte</SecLabel>
          {!checks.length ? (
            <>
              <Text style={[styles.text, { fontWeight: '600', fontSize: 14 }]}>{today ? 'Erholung messen' : 'Keine Werte'}</Text>
              <Text style={[styles.muted, { fontSize: 12 }]}>{today ? 'mit Pulsgurt oder aus Apple Health' : 'an diesem Tag'}</Text>
            </>
          ) : bad.length ? (
            <>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.warn }}>⚠ {bad.map((b) => b.label).join(', ')} auffällig</Text>
              <Text style={[styles.muted, { fontSize: 12 }]}>im Vergleich zu deinen 30 Tagen</Text>
            </>
          ) : (
            <>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.success }}>✓ Alles im normalen Bereich</Text>
              <Text style={[styles.muted, { fontSize: 12 }]}>{checks.map((c) => c.label).join(', ')}</Text>
            </>
          )}
        </Card>
      </Pressable>
      <Pressable style={{ flex: 1 }} onPress={() => router.push(`/strain?date=${date}`)}>
        <Card style={{ padding: 12, gap: 3, flex: 1 }}>
          <SecLabel>{today ? 'Heute empfohlen' : 'Empfohlen war'}</SecLabel>
          <Text style={[styles.text, { fontWeight: '600', fontSize: 14 }]}>Belastung bis {r.max}</Text>
          <Text style={[styles.muted, { fontSize: 12 }]}>{r.text}</Text>
        </Card>
      </Pressable>
    </View>
  );
}

function MyDay({ date }: { date: string }) {
  const { data } = useStore();
  const ws = workoutsOn(data, date);
  const sl = sleepOn(data, date);
  const sess = date === dateKey() ? nextSession(data.runPlan, data.workouts) : null;
  const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const chip = (txt: string, bg: string) => (
    <View style={{ width: 56, height: 32, borderRadius: 9, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{txt}</Text>
    </View>
  );
  return (
    <>
      <SectionTitle>{date === dateKey() ? 'Mein Tag' : 'Dieser Tag'}</SectionTitle>
      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, padding: 12 }}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.primaryText }}>{outlook(data, date, sess?.title)}</Text>
      </Card>
      {(sl || ws.length > 0) && (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {sl && (
            <Pressable onPress={() => router.push(`/sleep?date=${date}`)} style={[styles.row, { paddingVertical: 8, gap: 12 }]}>
              {chip(formatHm(sl.asleepMin), colors.sleep)}
              <Text style={[styles.text, { flex: 1, fontWeight: '600' }]}>Schlaf</Text>
              <Text style={styles.muted}>{time(sl.start)} – {time(sl.end)}</Text>
            </Pressable>
          )}
          {ws.map((w) => (
            <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)} style={[styles.row, { paddingVertical: 8, gap: 12, borderTopWidth: 1, borderTopColor: colors.border }]}>
              {chip(fmt(workoutStrain(w, data)), colors.strain)}
              <View style={{ flex: 1 }}>
                <Text style={[styles.text, { fontWeight: '600' }]} numberOfLines={1}>{w.name}</Text>
                <Text style={[styles.muted, { fontSize: 12 }]}>
                  {distanceOf(w) > 0 ? `${fmt(Math.round(distanceOf(w) / 100) / 10)} km · ` : ''}{formatDuration(activeSeconds(w))}
                </Text>
              </View>
              <Text style={styles.muted}>{time(w.startedAt)}</Text>
            </Pressable>
          ))}
        </Card>
      )}
      {date === dateKey() && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Eintragen" icon="add" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/add')} />
          <Button title="Training starten" icon="play" style={{ flex: 1 }} onPress={() => router.push('/training')} />
        </View>
      )}
    </>
  );
}

function OverloadBanner({ date }: { date: string }) {
  const { data } = useStore();
  const o = overtraining(data, date);
  if (!o.level) return null;
  const c = o.level === 2 ? colors.danger : colors.warn;
  return (
    <Card style={{ borderColor: c, borderWidth: 2, gap: 6 }}>
      <Text style={[styles.text, { fontWeight: '800', color: c }]}>{o.level === 2 ? '⚠ Achtung: Übertraining möglich' : '⚠ Erste Zeichen von Überlastung'}</Text>
      {o.signs.map((s) => <Text key={s} style={[styles.text, { fontSize: 14 }]}>• {s}</Text>)}
      <Text style={[styles.muted, { fontSize: 13, lineHeight: 19 }]}>{o.text}</Text>
    </Card>
  );
}

/** Einmal pro Woche: an das Backup in iCloud/Dateien erinnern */
function BackupReminder() {
  const { data, update } = useStore();
  const due = Platform.OS === 'web' && backupDue(data);
  const photos = useBackupPhotos(due);
  if (!due) return null;
  const days = data.lastBackup ? Math.floor((Date.now() - Date.parse(data.lastBackup)) / 86400000) : null;
  return (
    <Card style={{ gap: 8, borderColor: colors.primary, borderWidth: 1.5 }}>
      <View style={styles.row}>
        <Ionicons name="cloud-upload-outline" size={22} color={colors.primary} />
        <Text style={[styles.h2, { flex: 1 }]}>Zeit für ein Backup</Text>
      </View>
      <Text style={[styles.muted, { fontSize: 13 }]}>
        {days === null ? 'Du hast noch kein Backup gespeichert.' : `Dein letztes Backup ist ${days} Tage alt.`} Tippe auf „Jetzt sichern“ und wähle „In Dateien sichern“ › iCloud Drive. Dann sind deine Daten und Fotos sicher, auch wenn mit dem Handy etwas passiert.
      </Text>
      <View style={styles.row}>
        <Button
          title="Jetzt sichern"
          icon="cloud-upload-outline"
          small
          style={{ flex: 1 }}
          onPress={async () => {
            if (await saveBackup(data, photos).catch(() => false)) update((d) => ({ ...d, lastBackup: new Date().toISOString() }));
          }}
        />
        <Button title="Später" small variant="ghost" onPress={() => update((d) => ({ ...d, backupSnooze: new Date(Date.now() - 4 * 86400000).toISOString() }))} />
      </View>
    </Card>
  );
}

function Tonight({ date }: { date: string }) {
  const { data } = useStore();
  const c = sleepCoach(data, date);
  const isToday = date === dateKey();
  return (
    <Pressable onPress={() => router.push(`/sleep?date=${date}`)}>
      <Card style={{ padding: 12, gap: 8 }}>
        <SecLabel right={<Ionicons name="chevron-forward" size={16} color={colors.muted} />}>Schlaf-Coach · heute Nacht</SecLabel>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          <Big v={c.bed} l="ins Bett" color={colors.sleep} />
          <Big v={data.sleepSettings.wake.replace(/^0/, '')} l="Wecker" />
          <Big v={formatHm(c.total)} l="Schlafbedarf" />
        </View>
        {isToday && c.until > 0 && c.until < 6 * 60 && (
          <Text style={[styles.text, { textAlign: 'center', fontWeight: '600', color: colors.sleep }]}>Noch {formatHm(c.until)} bis zur Schlafenszeit</Text>
        )}
        <Text style={[styles.muted, { fontSize: 12 }]}>{c.reasons.join(' · ')}</Text>
        {c.tips.slice(0, 2).map((t) => (
          <Text key={t} style={[styles.text, { fontSize: 13 }]}>• {t}</Text>
        ))}
      </Card>
    </Pressable>
  );
}

function Big({ v, l, color = colors.text }: { v: string; l: string; color?: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 24, fontWeight: '800', color, fontVariant: ['tabular-nums'] }}>{v}</Text>
      <Text style={[styles.muted, { fontSize: 12 }]}>{l}</Text>
    </View>
  );
}

function DiaryWeek({ date }: { date: string }) {
  const { data } = useStore();
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const filled = !!data.diary[date];
  return (
    <Pressable onPress={() => router.push(`/diary?date=${date}`)}>
      <Card style={{ padding: 12, gap: 8 }}>
        <SecLabel right={<Ionicons name="chevron-forward" size={16} color={colors.muted} />}>Mein Tagebuch</SecLabel>
        <View style={{ flexDirection: 'row' }}>
          {days.map((d) => {
            const on = !!data.diary[d];
            const cur = d === date;
            return (
              <View key={d} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <Text style={[styles.muted, { fontSize: 12, fontWeight: cur ? '700' : '400', color: cur ? colors.text : colors.muted }]}>{weekdayShort(d)}</Text>
                <View style={{
                  width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: on ? colors.success : cur ? 'transparent' : colors.border,
                  borderWidth: !on && cur ? 2 : 0, borderColor: colors.primary, borderStyle: 'dashed',
                }}>
                  {on && <Ionicons name="checkmark" size={16} color="#fff" />}
                </View>
              </View>
            );
          })}
        </View>
        {!filled && date === dateKey() && (
          <Button title="Heute ausfüllen (30 Sekunden)" variant="secondary" small onPress={() => router.push(`/diary?date=${date}`)} />
        )}
      </Card>
    </Pressable>
  );
}

function Dashboard({ date }: { date: string }) {
  const { data } = useStore();
  const ids = data.homeLayout.dashboard;
  return (
    <>
      <SectionTitle right={<Button title="Anpassen" icon="create-outline" variant="ghost" small onPress={() => router.push('/home-edit')} />}>Mein Dashboard</SectionTitle>
      <Card style={{ paddingVertical: 2, gap: 0 }}>
        {ids.length === 0 && <Text style={[styles.muted, { paddingVertical: 12 }]}>Noch keine Werte gewählt.</Text>}
        {ids.map((id, i) => <DashRow key={id} id={id} date={date} last={i === ids.length - 1} data={data} />)}
      </Card>
      {ids.length > 0 && <Text style={[styles.muted, { fontSize: 12, marginTop: -8, paddingLeft: 4 }]}>Pfeile: im Vergleich zu deinem Schnitt der letzten 30 Tage</Text>}
    </>
  );
}

function DashRow({ id, date, last, data }: { id: string; date: string; last: boolean; data: AppData }) {
  const m = metricById(id);
  const c = useMemo(() => (m ? metricCompare(m, data, date) : null), [m, data, date]);
  if (!m || !c) return null;
  return (
    <Pressable onPress={() => goTrend(id, date)} style={[styles.row, { paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border, gap: 10 }]}>
      <Text style={[styles.text, { flex: 1 }]}>{m.label}</Text>
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}>{c.now !== null ? m.show(c.now) : '–'}</Text>
      <View style={{ width: 54, alignItems: 'flex-end' }}><Delta now={c.now} avg={c.avg} better={m.better} /></View>
    </Pressable>
  );
}

function PlanTeaser() {
  const { data } = useStore();
  const today = plannedToday(data).filter((x) => x.kind !== 'notiz');
  const s = nextSession(data.runPlan, data.workouts);
  if (today.length)
    return (
      <Pressable onPress={() => router.push('/calendar')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
          <Ionicons name="calendar" size={24} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.text, { fontWeight: '700' }]}>Heute geplant: {today.map((x) => x.title).join(', ')}</Text>
            <Text style={[styles.muted, { fontSize: 13 }]} numberOfLines={2}>{today[0].note ?? 'Im Kalender verschieben oder starten'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Card>
      </Pressable>
    );
  if (!s) return null;
  return (
    <Pressable onPress={() => router.push('/runplan')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
        <Ionicons name="calendar-outline" size={24} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, { fontWeight: '700' }]}>Nächste Einheit: {s.title}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]} numberOfLines={2}>{s.note}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Card>
    </Pressable>
  );
}

function WeekGoals() {
  const { data } = useStore();
  const done = finishedWorkouts(data.workouts);
  const monday = weekStart(new Date());
  const week = done.filter((w) => new Date(w.startedAt) >= monday);
  const weekMin = Math.round(week.reduce((s, w) => s + activeSeconds(w), 0) / 60);
  const weekKm = week.reduce((s, w) => s + distanceOf(w), 0) / 1000;
  const weekStrength = week.filter((w) => SPORTS[w.type].sets).length;
  const g = data.weekGoals;
  const goals: [number, number][] = [[week.length, g.workouts], [weekStrength, g.strength], [weekKm, g.km], [weekMin, g.minutes]];
  const goalCount = goals.filter(([, goal]) => goal > 0).length;
  const reached = goals.filter(([v, goal]) => goal > 0 && v >= goal).length;
  if (!goalCount) return null;
  return (
    <>
      <SectionTitle right={<Button title="Ziele" variant="ghost" small onPress={() => router.push('/profile')} />}>Diese Woche</SectionTitle>
      <Card>
        <GoalRow icon="flame-outline" label="Trainings" value={week.length} goal={g.workouts} />
        <GoalRow icon="barbell-outline" label="Krafttraining" value={weekStrength} goal={g.strength} />
        <GoalRow icon="map-outline" label="Kilometer" value={weekKm} goal={g.km} unit="km" />
        <GoalRow icon="time-outline" label="Aktive Minuten" value={weekMin} goal={g.minutes} unit="min" />
        {reached === goalCount && <Text style={[styles.text, { color: colors.success, fontWeight: '700' }]}>Alle Wochenziele erreicht. Stark!</Text>}
      </Card>
    </>
  );
}

function GoalRow({ icon, label, value, goal, unit }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: number; goal: number; unit?: string }) {
  if (goal <= 0) return null;
  const doneGoal = value >= goal;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        <Ionicons name={doneGoal ? 'checkmark-circle' : icon} size={18} color={doneGoal ? colors.success : colors.primary} />
        <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
        <Text style={[styles.text, { fontWeight: '700' }]}>
          {fmt(value)} <Text style={styles.muted}>/ {fmt(goal)}{unit ? ` ${unit}` : ''}</Text>
        </Text>
      </View>
      <ProgressBar value={Math.min(value, goal)} max={goal} color={doneGoal ? colors.success : colors.primary} />
    </View>
  );
}

function Muscles({ date }: { date: string }) {
  const { data } = useStore();
  const prev = addDays(date, -1);
  const yWorkouts = workoutsOn(data, prev).filter((w) => SPORTS[w.type].sets);
  const trained = new Set<Region>();
  yWorkouts.forEach((w) => w.exercises.forEach((e) => findExercise(e.name)?.regions.forEach((r) => trained.add(r))));
  const fills: Fills = {};
  ALL_REGIONS.forEach((r) => (fills[r] = trained.has(r) ? colors.hi : colors.ok));
  return (
    <>
      <SectionTitle>Muskeln vom Vortag</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>
          <BodyFigure fills={fills} side="vorne" height={140} />
          <BodyFigure fills={fills} side="hinten" height={140} />
        </View>
        <Text style={styles.text}>
          {yWorkouts.length
            ? `Am Vortag: ${yWorkouts.map((w) => w.name).join(', ')}. Rot = trainiert, heute eher andere Muskeln.`
            : 'Am Vortag kein Krafttraining, alle Muskelgruppen sind frei.'}
        </Text>
        <Text style={[styles.muted, { fontSize: 13 }]}>Nur eine Orientierung: Dein Gefühl entscheidet.</Text>
      </Card>
    </>
  );
}

function Food({ date }: { date: string }) {
  const { data } = useStore();
  const meals = data.meals.filter((m) => m.date === date);
  const kcal = meals.reduce((s, m) => s + m.kcal, 0);
  const protein = meals.reduce((s, m) => s + m.protein, 0);
  return (
    <Pressable onPress={() => router.push('/nutrition')}>
      <Card style={{ gap: 8 }}>
        <View style={styles.row}>
          <Ionicons name="nutrition-outline" size={22} color={colors.primary} />
          <Text style={[styles.h2, { flex: 1 }]}>Ernährung</Text>
          <Text style={styles.muted}>{Math.round(kcal)} / {data.goals.kcal} kcal</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </View>
        <ProgressBar value={kcal} max={data.goals.kcal} />
        <Text style={[styles.muted, { fontSize: 12 }]}>Eiweiß {Math.round(protein)} / {data.goals.protein} g</Text>
        <Text style={[styles.text, { fontSize: 13, fontWeight: '600' }]}>{energyLine(data, date).text}</Text>
      </Card>
    </Pressable>
  );
}

function LastWorkouts() {
  const { data } = useStore();
  const done = finishedWorkouts(data.workouts).slice(0, 3);
  return (
    <>
      <SectionTitle right={<Button title="Alle" variant="ghost" small onPress={() => router.push('/history')} />}>Letzte Trainings</SectionTitle>
      {done.length === 0 && <Text style={styles.muted}>Noch keine Trainings. Starte eins unter „Training“.</Text>}
      {done.map((w) => (
        <Pressable key={w.id} onPress={() => router.push(`/workout/${w.id}`)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
            <SportIcon type={w.type} size={18} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.text, { fontWeight: '600' }]}>{w.name}</Text>
              <Text style={[styles.muted, { fontSize: 13 }]}>{dayTitle(dateKey(new Date(w.startedAt)))} · {formatDuration(activeSeconds(w))}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
    </>
  );
}
