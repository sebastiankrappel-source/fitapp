import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { IntervalResults } from '@/components/Intervals';
import { BestEffortsCard, ElevationCard, HrRecoveryCard, RouteCompareCard, RunTimeline, ShoePicker, WeatherRow } from '@/components/RunAnalysis';
import { SportIcon } from '@/components/SportIcon';
import { StrengthEditor } from '@/components/StrengthEditor';
import {
  Button,
  Card,
  colors,
  confirmDelete,
  EmptyState,
  Input,
  ProgressBar,
  Screen,
  SectionTitle,
  StatTile,
  styles,
} from '@/components/ui';
import {
  activeSeconds,
  calories,
  decoupling,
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
import { dateKey, fmt, formatDay, formatDuration, formatKm, formatPace } from '@/lib/format';
import { vo2FromWorkout } from '@/lib/fitness';
import { SPORTS } from '@/lib/sports';
import { useStore, Workout } from '@/lib/store';
import { canExport, shareWorkout } from '@/lib/exportTrack';
import { countedSets, workoutVolume } from '@/lib/workouts';

export default function WorkoutAnalysisScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, update } = useStore();
  const [editSets, setEditSets] = useState(false);
  const w = data.workouts.find((x) => x.id === id);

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
  const distance = trackDistance(w.track);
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
  if (vo2 !== null) tips.push(`Geschätzte VO2max aus diesem Lauf: ${vo2.toFixed(1).replace('.', ',')} ml/kg/min. Den Verlauf und mögliche Wettkampfzeiten findest du unter Fortschritt.`);

  const change = (fn: (x: Workout) => Workout) =>
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? fn(x) : x)) }));

  const remove = () =>
    confirmDelete('Training löschen?', 'Das Training wird endgültig gelöscht.', () => {
      router.back();
      update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
    });

  const minutes = (t: number) => formatDuration(t);

  return (
    <>
      <Stack.Screen options={{ title: formatDay(dateKey(new Date(w.startedAt))) }} />
      <Screen>
        <View style={styles.row}>
          <SportIcon type={w.type} size={26} />
          <Input
            value={w.name}
            onChangeText={(name) => change((x) => ({ ...x, name }))}
            style={{ flex: 1, fontSize: 20, fontWeight: '700', backgroundColor: colors.card }}
          />
        </View>
        {sport.gps && <WeatherRow w={w} />}
        {sport.gps && sport.pace && <ShoePicker w={w} />}

        {/* Überblick */}
        <View style={styles.tileGrid}>
          <StatTile label="Dauer" value={formatDuration(seconds)} />
          {sport.gps && <StatTile label="Distanz" value={formatKm(distance)} unit="km" />}
          {sport.gps && SPORTS[w.type].pace && <StatTile label="Ø Tempo" value={formatPace(1000 / avgSpeed)} unit="/km" />}
          {sport.gps && !SPORTS[w.type].pace && <StatTile label="Ø Geschw." value={fmt(avgSpeed * 3.6)} unit="km/h" />}
          {hr && <StatTile label="Ø Puls" value={String(hr.avg)} unit="bpm" color={colors.danger} />}
          {hr && <StatTile label="Max. Puls" value={String(hr.max)} unit="bpm" />}
          <StatTile label={hr ? 'Kalorien' : 'Kalorien (geschätzt)'} value={fmt(kcal)} unit="kcal" />
          {load !== null && <StatTile label={`Belastung · ${loadLabel(load)}`} value={String(load)} />}
 {avgCad !== null && <StatTile label="Ø Schrittfrequenz" value={String(avgCad)} unit="/min" />}
          {sport.sets && <StatTile label="Volumen" value={fmt(volume)} unit="kg" />}
        </View>

        {/* Auswertung in Worten */}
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

        {/* Puls */}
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
        {w.hr.length === 0 && (
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            Keine Pulsdaten – verbinde beim nächsten Mal vorher deinen Pulsgurt.
          </Text>
        )}

        <IntervalResults w={w} />

        {hasTrack && <RunTimeline w={w} color={sport.color} maxHr={maxHr} />}

        {/* Tempo / Geschwindigkeit */}
        {!hasTrack && speed.length > 1 && (
          <>
            <SectionTitle>{SPORTS[w.type].pace ? 'Tempo' : 'Geschwindigkeit'}</SectionTitle>
            <Card>
              {SPORTS[w.type].pace ? (
                <LineChart
                  points={speed.filter((p) => p.y > 0.5).map((p) => ({ x: p.x, y: 1000 / p.y }))}
                  color={sport.color}
                  invert
                  formatX={minutes}
                  formatY={(v) => formatPace(v)}
                />
              ) : (
                <LineChart
                  points={speed.map((p) => ({ x: p.x, y: p.y * 3.6 }))}
                  color={sport.color}
                  formatX={minutes}
                  formatY={(v) => fmt(v)}
                />
              )}
              <Text style={[styles.muted, { fontSize: 12 }]}>
                {SPORTS[w.type].pace ? 'min/km – oben ist schneller' : 'km/h'}
              </Text>
            </Card>
          </>
        )}

        {/* Kilometer-Zeiten */}
        {splits.length > 0 && (
          <>
            <SectionTitle>Kilometer-Zeiten</SectionTitle>
            <Card style={{ gap: 8 }}>
              <View style={styles.row}>
                <Text style={[styles.muted, { width: 40 }]}>km</Text>
                <Text style={[styles.muted, { flex: 1 }]}>{SPORTS[w.type].pace ? 'Tempo' : 'km/h'}</Text>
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
                          {SPORTS[w.type].pace ? formatPace(pace) : fmt((s.distance / s.seconds) * 3.6)}
                          {isFast ? '  ⚡ schnellster km' : ''}
                          {gap && Math.abs((gap.perKm[s.km - 1] ?? 1) - 1) >= 0.03 ? (
                            <Text style={[styles.muted, { fontSize: 12, fontWeight: '400' }]}>
                              {'  '}≙ {formatPace(pace / (gap.perKm[s.km - 1] ?? 1))} flach
                            </Text>
                          ) : null}
                        </Text>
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

        {sport.gps && <ElevationCard w={w} />}

        {hasTrack && <RouteCompareCard w={w} all={data.workouts} profile={profile} />}

        {/* Krafttraining */}
        {sport.sets && (
          <>
            <SectionTitle
              right={
                <Button
                  title={editSets ? 'Fertig' : 'Bearbeiten'}
                  variant="ghost"
                  small
                  onPress={() => setEditSets(!editSets)}
                />
              }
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
                  <View key={e.id} style={{ gap: 2 }}>
                    <Text style={[styles.text, { fontWeight: '600' }]}>{e.name}</Text>
                    <Text style={styles.muted}>
                      {countedSets(e.sets)
                        .map((s) => `${s.reps}×${fmt(s.weight)} kg`)
                        .join(' · ') || '–'}
                    </Text>
                  </View>
                ))}
              </Card>
            )}
          </>
        )}

        {canExport(w) && Platform.OS === 'web' && (
          <>
            <SectionTitle>Exportieren</SectionTitle>
            <Card>
              <Text style={styles.muted}>
                Als Datei teilen, z. B. zum Hochladen bei Strava oder zum Sichern in „Dateien“. FIT enthält Strecke, Puls und
                Zusammenfassung, GPX ist das einfachere Format für Karten-Apps.
              </Text>
              <View style={styles.row}>
                <Button title="FIT teilen" icon="share-outline" onPress={() => shareWorkout(w, 'fit')} style={{ flex: 1 }} />
                {sport.gps && (
                  <Button title="GPX teilen" icon="share-outline" variant="secondary" onPress={() => shareWorkout(w, 'gpx')} style={{ flex: 1 }} />
                )}
              </View>
            </Card>
          </>
        )}

        <Button title="Training löschen" icon="trash-outline" variant="danger" onPress={remove} />
      </Screen>
    </>
  );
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
