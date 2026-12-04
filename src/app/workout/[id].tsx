import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { IntervalResults } from '@/components/Intervals';
import { MapTrack } from '@/components/MapTrack';
import { WorkoutPhotos } from '@/components/Photos';
import { ROUTINES, routineFor } from '@/lib/mobility';
import { VoiceInput } from '@/components/Mic';
import { BestEffortsCard, ElevationCard, HrRecoveryCard, RouteCompareCard, RunTimeline, ShoePicker, WeatherRow } from '@/components/RunAnalysis';
import { SportIcon } from '@/components/SportIcon';
import { StrengthEditor } from '@/components/StrengthEditor';
import {
  Button,
  Card,
  colors,
  EmptyState,
  ProgressBar,
  Screen,
  SectionTitle,
  Segmented,
  StatTile,
  styles,
} from '@/components/ui';
import {
  activeSeconds,
  calories,
  decoupling,
  distanceOf,
  downsample,
  effectiveProfile,
  efficiency,
  elevation,
  gradeAdjusted,
  hrStats,
  kmSplits,
  loadLabel,
  maxHrOf,
  speedSeries,
  trackDistance,
  trainingLoad,
  ZONES,
  zoneSeconds,
} from '@/lib/analysis';
import { workoutStrain } from '@/lib/daily';
import { dateKey, fmt, formatDay, formatDuration, formatKm, formatPace } from '@/lib/format';
import { currentVo2, predictTime, vo2FromWorkout } from '@/lib/fitness';
import { celebrate, removeWithUndo, toast } from '@/components/feedback';
import { celebrationFor } from '@/lib/celebrations';
import { leaderboard, segmentEffort, shareImage, thin, toPair } from '@/lib/geo';
import { SPORTS } from '@/lib/sports';
import { newId, useStore, Workout } from '@/lib/store';
import { canExport, shareWorkout } from '@/lib/exportTrack';
import { countedSets, workoutVolume } from '@/lib/workouts';

type Tab = 'uebersicht' | 'diagramme' | 'abschnitte' | 'uebungen';

export default function WorkoutAnalysisScreen() {
  const { id, neu } = useLocalSearchParams<{ id: string; neu?: string }>();
  const { data, update } = useStore();
  // Gerade beendet: feiern (Bestzeit, Abzeichen, Wochenziel) oder kurz „Gespeichert“
  const cheered = useRef(false);
  useEffect(() => {
    if (!neu || cheered.current || !data.workouts.some((x) => x.id === id && x.finishedAt)) return;
    cheered.current = true;
    const c = celebrationFor(data, id);
    if (c) setTimeout(() => celebrate(c.title, c.sub), 400);
    else toast('Training gespeichert');
  }, [neu, id, data]);
  const [editSets, setEditSets] = useState(false);
  const [tab, setTab] = useState<Tab>('uebersicht');
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string>();
  const w = data.workouts.find((x) => x.id === id);
  const segs = useMemo(
    () => (w ? data.segments.map((s) => ({ s, e: segmentEffort(w.track, s) })).filter((x) => x.e) : []),
    [w, data.segments],
  );

  if (!w) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" text="Dieses Training gibt es nicht mehr." />
      </Screen>
    );
  }
  if (!w.finishedAt) return <Redirect href="/record" />;

  const sport = SPORTS[w.type];
  const profile = effectiveProfile(data);
  const maxHr = maxHrOf(profile);
  const seconds = activeSeconds(w);
  const hr = hrStats(w.hr);
  const zones = zoneSeconds(w.hr, maxHr);
  const zoneTotal = zones.reduce((a, b) => a + b, 0);
  const load = w.hr.length ? trainingLoad(w.hr, profile) : null;
  const kcal = calories(w, profile, hr?.avg);
  const distance = w.track.length > 1 ? trackDistance(w.track) : distanceOf(w);
  const avgSpeed = seconds > 0 ? distance / seconds : 0;
  const splits = kmSplits(w.track, w.hr);
  const speed = downsample(speedSeries(w.track));
  const hasTrack = sport.gps && w.track.length > 1;
  const el = hasTrack ? elevation(w.track, w.dem) : null;
  const gap = el && sport.pace ? gradeAdjusted(w.track, el.series) : null;
  const drift = decoupling(w.track, w.hr);
  const volume = workoutVolume(w);
  const eff = sport.pace ? efficiency(w.track, w.hr) : null;
  const tips = buildInsights(w, { zones, zoneTotal, load, drift, eff, data: data.workouts });
  const cads = (w.cadence ?? []).filter((c) => c.spm > 100);
  const avgCad = cads.length >= 3 ? Math.round(cads.reduce((a, c) => a + c.spm, 0) / cads.length) : null;
  if (avgCad !== null && sport.pace) {
    tips.push(
      avgCad < 160
        ? `Schrittfrequenz ${avgCad} pro Minute. Etwas kürzere, schnellere Schritte (ca. 5 % mehr) entlasten oft Knie und Hüfte.`
        : `Schrittfrequenz ${avgCad} pro Minute – ein guter, ökonomischer Laufrhythmus.`,
    );
  }
  const vo2 = vo2FromWorkout(w, profile);
  const strain = workoutStrain(w, data);
  const t0 = Date.parse(w.startedAt);
  const vNow = sport.pace ? currentVo2(data.workouts, profile, t0 + seconds * 1000 + 1000) : null;
  const vBefore = sport.pace ? currentVo2(data.workouts.filter((x) => x.id !== w.id), profile, t0 + seconds * 1000 + 1000) : null;
  const pred = vNow ? predictTime(vNow, 5000) : null;
  const predOld = vBefore ? predictTime(vBefore, 5000) : null;
  const headline = assessment(w, { hr, zones, zoneTotal, drift, strain, distance, seconds });

  const change = (fn: (x: Workout) => Workout) =>
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? fn(x) : x)) }));

  const remove = () => {
    router.back();
    removeWithUndo('Training gelöscht', update, (d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
  };

  const saveRoute = () => {
    const pts = thin(w.track, 300);
    update((d) => ({
      ...d,
      routes: [...d.routes, { id: newId(), name: w.name, points: pts.map(toPair), dist: Math.round(distance), up: el ? Math.round(el.up) : undefined, created: new Date().toISOString() }],
    }));
    setMsg('Route gespeichert. Du findest sie unter Training › Routen und kannst ihr beim nächsten Lauf folgen.');
  };

  const share = () =>
    shareImage({
      title: w.name,
      sub: formatDay(dateKey(new Date(w.startedAt))),
      stats: [
        ...(distance > 0 ? [[`${formatKm(distance)} km`, 'Distanz'] as [string, string]] : []),
        ...(distance > 0 && sport.pace ? [[formatPace(1000 / avgSpeed), 'Ø /km'] as [string, string]] : []),
        [formatDuration(seconds), 'Zeit'],
        ...(hr ? [[`${hr.avg}`, 'Ø Puls'] as [string, string]] : []),
      ],
      track: w.track,
      color: sport.color,
    }).catch(() => setMsg('Teilen hat nicht geklappt.'));

  const minutes = (t: number) => formatDuration(t);
  const tabs: { value: Tab; label: string }[] = sport.sets
    ? [{ value: 'uebersicht', label: 'Übersicht' }, { value: 'uebungen', label: 'Übungen' }, { value: 'diagramme', label: 'Puls' }]
    : hasTrack
      ? [{ value: 'uebersicht', label: 'Übersicht' }, { value: 'diagramme', label: 'Diagramme' }, { value: 'abschnitte', label: 'Abschnitte' }]
      : [{ value: 'uebersicht', label: 'Übersicht' }, { value: 'diagramme', label: 'Diagramme' }];

  const menuItems: { icon: keyof typeof Ionicons.glyphMap; label: string; on: () => void; danger?: boolean }[] = [
    { icon: 'create-outline', label: 'Bearbeiten', on: () => setEditing(true) },
    ...(hasTrack
      ? [
          { icon: 'cut-outline' as const, label: 'Zuschneiden', on: () => router.push(`/map/${w.id}?mode=zuschneiden`) },
          { icon: 'bookmark-outline' as const, label: 'Route speichern', on: saveRoute },
          { icon: 'flag-outline' as const, label: 'Segment anlegen', on: () => router.push(`/map/${w.id}?mode=segment`) },
        ]
      : []),
    ...(Platform.OS === 'web' ? [{ icon: 'image-outline' as const, label: 'Als Bild teilen', on: share }] : []),
    ...(canExport(w) && Platform.OS === 'web' ? [{ icon: 'share-outline' as const, label: 'FIT-Datei teilen (z. B. Strava)', on: () => shareWorkout(w, 'fit') }] : []),
    ...(canExport(w) && Platform.OS === 'web' && sport.gps ? [{ icon: 'document-outline' as const, label: 'GPX-Datei teilen', on: () => shareWorkout(w, 'gpx') }] : []),
    { icon: 'trash-outline', label: 'Löschen', on: remove, danger: true },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          title: formatDay(dateKey(new Date(w.startedAt))),
          headerRight: () => (
            <Pressable onPress={() => setMenu(!menu)} hitSlop={10} accessibilityLabel="Mehr" style={{ paddingHorizontal: 12 }}>
              <Ionicons name="ellipsis-horizontal-circle" size={26} color={colors.primary} />
            </Pressable>
          ),
        }}
      />
      <Screen>
        {menu && (
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {menuItems.map((m, i) => (
              <Pressable
                key={m.label}
                onPress={() => { setMenu(false); m.on(); }}
                style={[styles.row, { paddingVertical: 12, gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }]}
              >
                <Ionicons name={m.icon} size={20} color={m.danger ? colors.danger : colors.text} />
                <Text style={[styles.text, m.danger && { color: colors.danger }]}>{m.label}</Text>
              </Pressable>
            ))}
          </Card>
        )}
        {hasTrack && (
          <Pressable onPress={() => router.push(`/map/${w.id}`)}>
            <MapTrack track={w.track} color={sport.color} height={260} onExpand={() => router.push(`/map/${w.id}`)} />
          </Pressable>
        )}
        <View style={[styles.row, { gap: 10 }]}>
          <SportIcon type={w.type} size={24} />
          <View style={{ flex: 1 }}>
            {editing ? (
              <VoiceInput value={w.name} onChangeText={(name) => change((x) => ({ ...x, name }))} style={{ fontSize: 18, fontWeight: '700', backgroundColor: colors.card }} />
            ) : (
              <Text style={[styles.h2, { fontSize: 22 }]} numberOfLines={2}>{w.name}</Text>
            )}
            <Text style={[styles.muted, { fontSize: 12 }]}>
              {new Date(w.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr · Belastung {fmt(strain)}
            </Text>
          </View>
        </View>
        {editing && (
          <Card>
            <Text style={styles.muted}>Notiz</Text>
            <VoiceInput value={w.note ?? ''} onChangeText={(note) => change((x) => ({ ...x, note }))} multiline placeholder="Wie hat es sich angefühlt?" />
            <Button title="Fertig" small onPress={() => setEditing(false)} />
          </Card>
        )}
        {!editing && w.note ? <Text style={[styles.text, { fontStyle: 'italic' }]}>„{w.note}“</Text> : null}

        {/* Kennzahlen groß */}
        <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: 4 }]}>
          {distance > 0 && <Big v={formatKm(distance)} u="km" l="Distanz" />}
          {distance > 0 && (sport.pace ? <Big v={formatPace(1000 / avgSpeed)} u="/km" l="Ø Tempo" /> : <Big v={fmt(avgSpeed * 3.6)} u="km/h" l="Ø Geschw." />)}
          <Big v={formatDuration(seconds)} l="Zeit" />
          {sport.sets && <Big v={fmt(volume)} u="kg" l="Volumen" />}
          {!distance && hr && <Big v={String(hr.avg)} u="bpm" l="Ø Puls" />}
        </View>
        {headline && (
          <View style={{ backgroundColor: colors.primarySoft, borderRadius: 14, padding: 12 }}>
            <Text style={{ color: colors.primaryText, fontWeight: '600', lineHeight: 21 }}>{headline}</Text>
          </View>
        )}
        {msg && <Text style={[styles.text, { color: colors.success, fontWeight: '600' }]}>{msg}</Text>}

        <Segmented options={tabs} value={tab} onChange={setTab} />

        {tab === 'uebersicht' && (
          <>
            {sport.gps && <WeatherRow w={w} />}
            {sport.gps && sport.pace && <ShoePicker w={w} />}
            <View style={styles.tileGrid}>
              {hr && <StatTile label="Ø Puls" value={String(hr.avg)} unit="bpm" color={colors.danger} />}
              {hr && <StatTile label="Max. Puls" value={String(hr.max)} unit="bpm" />}
              <StatTile label={hr ? 'Kalorien' : 'Kalorien (geschätzt)'} value={fmt(kcal)} unit="kcal" />
              {load !== null && <StatTile label={`Belastung · ${loadLabel(load)}`} value={String(load)} />}
              {el && el.up >= 5 && <StatTile label="Anstieg" value={String(Math.round(el.up))} unit="m" />}
              {gap && Math.abs(gap.ratio - 1) >= 0.02 && seconds > 0 && distance > 0 && (
                <StatTile label="Ø GAP (flach)" value={formatPace((seconds / (distance * gap.ratio)) * 1000)} unit="/km" color={sport.color} />
              )}
              {avgCad !== null && <StatTile label="Ø Schrittfrequenz" value={String(avgCad)} unit="/min" />}
              {vo2 !== null && <StatTile label="VO2max (dieser Lauf)" value={fmt(vo2)} />}
              {pred !== null && (
                <StatTile
                  label={predOld && predOld !== pred ? `5 km Prognose (${pred < predOld ? '−' : '+'}${formatDuration(Math.abs(predOld - pred))})` : '5 km Prognose'}
                  value={formatDuration(pred)}
                  color={predOld && pred < predOld ? colors.success : colors.text}
                />
              )}
              {sport.sets && <StatTile label="Sätze" value={String(w.exercises.reduce((s, e) => s + countedSets(e.sets).length, 0))} />}
            </View>

            {(() => {
              const mr = routineFor(w.type, sport.pace, !!sport.sets);
              const recent = Date.now() - Date.parse(w.finishedAt!) < 12 * 3600000;
              if (w.mobilityDone) return <Text style={[styles.muted, { fontSize: 13 }]}>✓ Danach gedehnt: {ROUTINES.find((r) => r.id === w.mobilityDone)?.name}</Text>;
              if (!recent) return null;
              return (
                <Pressable onPress={() => router.push(`/mobility?r=${mr.id}&w=${w.id}`)}>
                  <View style={[styles.row, { backgroundColor: colors.successSoft, borderRadius: 14, padding: 12, gap: 10 }]}>
                    <Text style={{ fontSize: 24 }}>🧘</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.text, { fontWeight: '700', color: colors.success }]}>Jetzt dehnen: {mr.name}</Text>
                      <Text style={[styles.muted, { fontSize: 12 }]}>{mr.text} Mit Ansage.</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.success} />
                  </View>
                </Pressable>
              );
            })()}
            {!w.note && !editing && (
              <Pressable onPress={() => setEditing(true)} style={[styles.row, { gap: 8 }]}>
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: '600' }}>Notiz hinzufügen (auch per Sprache)</Text>
              </Pressable>
            )}
            <WorkoutPhotos w={w} />
            {segs.length > 0 && (
              <Card>
                <Text style={styles.h2}>Deine Segmente</Text>
                {segs.map(({ s, e }) => {
                  const lb = leaderboard(data, s);
                  const rank = lb.findIndex((x) => x.w.id === w.id) + 1;
                  return (
                    <Pressable key={s.id} onPress={() => router.push(`/routes`)} style={[styles.row, { justifyContent: 'space-between' }]}>
                      <Text style={[styles.text, { flex: 1 }]}>{rank === 1 ? '🏆 ' : ''}{s.name}</Text>
                      <Text style={styles.text}>{formatDuration(Math.round(e!.seconds))}</Text>
                      <Text style={[styles.muted, { width: 70, textAlign: 'right' }]}>Platz {rank}/{lb.length}</Text>
                    </Pressable>
                  );
                })}
              </Card>
            )}

            {tips.length > 0 && (
              <Card>
                <Text style={styles.h2}>Auswertung</Text>
                {tips.map((t, i) => (
                  <Text key={i} style={styles.text}>
                    • {t}
                  </Text>
                ))}
              </Card>
            )}
            <HrRecoveryCard w={w} />
            {w.hr.length === 0 && (
              <Text style={[styles.muted, { textAlign: 'center' }]}>
                Keine Pulsdaten – verbinde beim nächsten Mal vorher deinen Pulsgurt.
              </Text>
            )}
          </>
        )}

        {tab === 'diagramme' && (
          <>
            {hasTrack && <RunTimeline w={w} color={sport.color} maxHr={maxHr} />}
            {w.hr.length > 1 && (
              <>
                <SectionTitle>Herzfrequenz</SectionTitle>
                <Card>
                  {!hasTrack && <LineChart
                    points={downsample(w.hr.map((s) => ({ x: s.t, y: s.bpm })))}
                    color={colors.danger}
                    formatX={minutes}
                    bands={ZONES.map((z, i) => ({
                      from: z.from * maxHr,
                      to: (ZONES[i + 1]?.from ?? 1.1) * maxHr,
                      color: z.color,
                    }))}
                  />}
                  <Text style={styles.h2}>Zeit in Pulszonen</Text>
                  {ZONES.map((z, i) => (
                    <View key={z.name} style={{ gap: 4 }}>
                      <View style={[styles.row, { justifyContent: 'space-between' }]}>
                        <Text style={styles.muted}>
                          <Text style={{ color: z.color, fontWeight: '700' }}>{z.name}</Text> {z.label} ·{' '}
                          {Math.round(z.from * maxHr)}+ bpm
                        </Text>
                        <Text style={styles.muted}>
                          {formatDuration(zones[i])} · {zoneTotal ? Math.round((zones[i] / zoneTotal) * 100) : 0} %
                        </Text>
                      </View>
                      <ProgressBar value={zones[i]} max={zoneTotal} color={z.color} />
                    </View>
                  ))}
                  <Text style={[styles.muted, { fontSize: 12 }]}>
                    Maximalpuls {maxHr} bpm{data.profile.maxHr ? '' : ' (geschätzt – im Profil anpassbar)'}
                    {w.hrDevice ? ` · gemessen mit ${w.hrDevice}` : ''}
                  </Text>
                </Card>
              </>
            )}
            {!hasTrack && speed.length > 1 && (
              <>
                <SectionTitle>{sport.pace ? 'Tempo' : 'Geschwindigkeit'}</SectionTitle>
                <Card>
                  {sport.pace ? (
                    <LineChart points={speed.filter((p) => p.y > 0.5).map((p) => ({ x: p.x, y: 1000 / p.y }))} color={sport.color} invert formatX={minutes} formatY={(v) => formatPace(v)} />
                  ) : (
                    <LineChart points={speed.map((p) => ({ x: p.x, y: p.y * 3.6 }))} color={sport.color} formatX={minutes} formatY={(v) => fmt(v)} />
                  )}
                </Card>
              </>
            )}
            {sport.gps && <ElevationCard w={w} />}
            {w.hr.length <= 1 && !hasTrack && <Text style={[styles.muted, { textAlign: 'center' }]}>Für Diagramme braucht es Puls- oder GPS-Daten.</Text>}
          </>
        )}

        {tab === 'abschnitte' && (
          <>
            <IntervalResults w={w} />
            {splits.length > 0 && (
              <>
                <SectionTitle>Kilometer-Zeiten</SectionTitle>
                <Card style={{ gap: 8 }}>
                  <View style={styles.row}>
                    <Text style={[styles.muted, { width: 40 }]}>km</Text>
                    <Text style={[styles.muted, { flex: 1 }]}>{sport.pace ? 'Tempo' : 'km/h'}</Text>
                    <Text style={[styles.muted, { width: 70, textAlign: 'right' }]}>Zeit</Text>
                    <Text style={[styles.muted, { width: 60, textAlign: 'right' }]}>Puls</Text>
                  </View>
                  {(() => {
                    const fastest = Math.min(...splits.map((s) => s.seconds / s.distance));
                    const fastestKm = splits.length > 1 ? splits.filter((s) => s.distance >= 1000).reduce<(typeof splits)[number] | null>((b, s) => (!b || s.seconds / s.distance < b.seconds / b.distance ? s : b), null) : null;
                    return splits.map((s) => {
                      const pace = (s.seconds / s.distance) * 1000;
                      const isFast = fastestKm === s;
                      return (
                        <View key={s.km} style={styles.row}>
                          <Text style={[styles.text, { width: 40, fontWeight: '600' }]}>
                            {s.distance < 1000 ? fmt(s.distance / 1000) : s.km}
                          </Text>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.text, isFast && { fontWeight: '700', color: sport.color }]}>
                              {sport.pace ? formatPace(pace) : fmt((s.distance / s.seconds) * 3.6)}
                              {isFast ? '  ⚡' : ''}
                            </Text>
                            {gap && (Math.abs((gap.perKm[s.km - 1] ?? 1) - 1) >= 0.03 || Math.abs(gap.gradeKm[s.km - 1] ?? 0) >= 0.01) ? (
                              <Text style={[styles.muted, { fontSize: 12 }]}>
                                {Math.abs((gap.perKm[s.km - 1] ?? 1) - 1) >= 0.03 ? `≙ ${formatPace(pace / (gap.perKm[s.km - 1] ?? 1))} flach` : ''}
                                {Math.abs(gap.gradeKm[s.km - 1] ?? 0) >= 0.01 ? (
                                  <Text style={{ fontWeight: '700', color: (gap.gradeKm[s.km - 1] ?? 0) > 0 ? colors.danger : colors.success }}>
                                    {' '}{(gap.gradeKm[s.km - 1] ?? 0) > 0 ? '↗' : '↘'}{fmt(Math.abs(Math.round((gap.gradeKm[s.km - 1] ?? 0) * 1000) / 10))} %
                                  </Text>
                                ) : null}
                              </Text>
                            ) : null}
                            <ProgressBar value={fastest * 1000} max={pace} color={sport.color} />
                          </View>
                          <Text style={[styles.text, { width: 70, textAlign: 'right' }]}>{formatDuration(s.seconds)}</Text>
                          <Text style={[styles.text, { width: 60, textAlign: 'right', color: colors.danger }]}>
                            {s.avgHr ?? '–'}
                          </Text>
                        </View>
                      );
                    });
                  })()}
                </Card>
              </>
            )}
            {sport.pace && <BestEffortsCard w={w} all={data.workouts} />}
            {hasTrack && <RouteCompareCard w={w} all={data.workouts} profile={profile} />}
          </>
        )}

        {tab === 'uebungen' && (
          <>
            <SectionTitle
              right={<Button title={editSets ? 'Fertig' : 'Bearbeiten'} variant="ghost" small onPress={() => setEditSets(!editSets)} />}
            >
              Übungen
            </SectionTitle>
            {editSets ? (
              <StrengthEditor workout={w} />
            ) : w.exercises.length === 0 ? (
              <Text style={styles.muted}>Keine Übungen eingetragen.</Text>
            ) : (
              <Card>
                {w.exercises.map((e) => (
                  <Pressable key={e.id} style={{ gap: 2 }} onPress={() => router.push(`/exercise/${encodeURIComponent(e.name)}`)}>
                    <Text style={[styles.text, { fontWeight: '600' }]}>{e.name}</Text>
                    <Text style={styles.muted}>
                      {countedSets(e.sets)
                        .map((s) => `${s.reps}×${fmt(s.weight)} kg${s.rpe ? ` @${s.rpe}` : ''}`)
                        .join(' · ') || '–'}
                    </Text>
                  </Pressable>
                ))}
              </Card>
            )}
          </>
        )}
      </Screen>
    </>
  );
}

function Big({ v, u, l }: { v: string; u?: string; l: string }) {
  return (
    <View>
      <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] }}>
        {v}
        {u ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.muted }}> {u}</Text> : null}
      </Text>
      <Text style={[styles.muted, { fontSize: 12 }]}>{l}</Text>
    </View>
  );
}

/** Ein Satz, der das Training einordnet */
function assessment(
  w: Workout,
  x: { hr: ReturnType<typeof hrStats>; zones: number[]; zoneTotal: number; drift: number | null; strain: number; distance: number; seconds: number },
) {
  const sport = SPORTS[w.type];
  const hardShare = x.zoneTotal > 60 ? (x.zones[3] + x.zones[4]) / x.zoneTotal : null;
  const easyShare = x.zoneTotal > 60 ? (x.zones[0] + x.zones[1]) / x.zoneTotal : null;
  const kind =
    w.interval ? 'Intervalltraining'
    : sport.sets ? 'Krafttraining'
    : hardShare !== null && hardShare > 0.4 ? 'Hartes Training'
    : easyShare !== null && easyShare > 0.7 ? (sport.pace ? 'Lockerer Grundlagenlauf' : 'Lockere Grundlagen-Einheit')
    : x.seconds > 75 * 60 ? 'Lange Einheit'
    : 'Mittleres Training';
  const strainTxt = x.strain >= 14 ? 'mit hoher Belastung' : x.strain >= 8 ? 'mit mittlerer Belastung' : 'mit geringer Belastung';
  const extra =
    x.drift !== null && x.drift < 5 ? ' Dein Puls blieb stabil, die Ausdauer passt.'
    : hardShare !== null && hardShare > 0.4 ? ' Gönn dir morgen etwas Ruhiges.'
    : '';
  return `${kind} ${strainTxt} (${fmt(x.strain)} von 21).${extra}`;
}

/** Kurze, verständliche Hinweise zum Training. */
function buildInsights(
  w: Workout,
  info: { zones: number[]; zoneTotal: number; load: number | null; drift: number | null; eff: number | null; data: Workout[] },
) {
  const tips: string[] = [];
  const { zones, zoneTotal, load, drift } = info;

  if (zoneTotal > 60) {
    const main = zones.indexOf(Math.max(...zones));
    const z = ZONES[main];
    tips.push(
      `Die meiste Zeit warst du in ${z.name} (${z.label}, ${Math.round((zones[main] / zoneTotal) * 100)} %) – ${z.tip}.`,
    );
    const hard = (zones[3] + zones[4]) / zoneTotal;
    if (hard > 0.4) tips.push('Viel Zeit im harten Bereich: Plane danach 1–2 lockere Tage zur Erholung ein.');
    else if (SPORTS[w.type].pace && zones[1] / zoneTotal > 0.6)
      tips.push('Schöner Grundlagenlauf – solche Einheiten sollten etwa 80 % deines Lauftrainings ausmachen.');
  }
  if (load !== null) {
    tips.push(`Trainingsbelastung ${load} (${loadLabel(load)}).`);
  }
  if (drift !== null) {
    tips.push(
      drift < 5
        ? `Dein Puls blieb im Verhältnis zum Tempo stabil (Entkopplung ${fmt(drift)} %) – gute Ausdauerbasis.`
        : `Dein Puls stieg in der zweiten Hälfte im Verhältnis zum Tempo um ${fmt(drift)} % – ein Zeichen, dass die Ausdauer auf dieser Dauer noch ausbaufähig ist (oder es war heiß/du warst müde).`,
    );
  }

  if (info.eff !== null) {
    const prev = info.data
      .filter((x) => x.finishedAt && x.type === w.type && x.id !== w.id && x.startedAt < w.startedAt)
      .slice(-30)
      .map((x) => efficiency(x.track, x.hr))
      .filter((e): e is number => e !== null);
    const e = info.eff;
    if (prev.length >= 3) {
      const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
      const diff = ((e - avg) / avg) * 100;
      tips.push(
        Math.abs(diff) < 3
          ? `Effizienz ${e.toFixed(2).replace('.', ',')} m pro Herzschlag – ungefähr wie sonst.`
          : `Effizienz ${e.toFixed(2).replace('.', ',')} m pro Herzschlag – ${fmt(Math.abs(diff))} % ${diff > 0 ? 'besser' : 'schlechter'} als dein Schnitt. ${diff > 0 ? 'Du läufst bei gleichem Puls schneller.' : 'Müdigkeit, Hitze oder Gelände können das erklären.'}`,
      );
    } else tips.push(`Effizienz ${e.toFixed(2).replace('.', ',')} m pro Herzschlag. Nach ein paar Läufen siehst du hier, ob du bei gleichem Puls schneller wirst.`);
  }
  if (w.weather && w.weather.temp >= 25 && drift !== null && drift >= 5)
    tips.push(`Bei ${w.weather.temp} °C steigt der Puls von allein stärker an – die Entkopplung ist heute also nicht so schlimm, wie sie aussieht.`);

  // Vergleich mit früheren Einheiten derselben Sportart
  if (SPORTS[w.type].gps) {
    const others = info.data.filter((x) => x.finishedAt && x.type === w.type && x.id !== w.id && x.track.length > 1);
    const dist = trackDistance(w.track);
    if (others.length >= 2 && dist > 500) {
      const avgOther =
        others.reduce((s, x) => s + trackDistance(x.track) / Math.max(1, activeSeconds(x)), 0) / others.length;
      const mine = dist / Math.max(1, activeSeconds(w));
      const diff = ((mine - avgOther) / avgOther) * 100;
      if (Math.abs(diff) >= 2)
        tips.push(
          `Du warst ${fmt(Math.abs(diff))} % ${diff > 0 ? 'schneller' : 'langsamer'} als im Schnitt deiner letzten ${others.length} Einheiten.`,
        );
    }
  }
  return tips;
}
