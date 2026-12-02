import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { hrStats } from '@/lib/analysis';
import { formatDuration, formatKm } from '@/lib/format';
import { buildProgram, IntervalProgram, KIND_COLOR, KIND_LABEL, lapPace, PRESETS, stepAmount } from '@/lib/intervals';
import { IntervalLive } from '@/lib/recorder';
import { IntervalStep, Workout } from '@/lib/store';
import { Card, Chip, colors, SectionTitle, Segmented, styles } from './ui';

export type ChosenProgram = { name: string; steps: IntervalStep[] } | null;

/** Auswahl auf der Startseite: freier Lauf, Vorlage oder eigenes Intervall */
export function IntervalPicker({ value, onChange }: { value: ChosenProgram; onChange: (p: ChosenProgram) => void }) {
  const [mode, setMode] = useState<'frei' | 'intervall'>(value ? 'intervall' : 'frei');
  const [custom, setCustom] = useState({ reps: 5, unit: 'm' as 'm' | 'min', work: 800, restS: 90, warm: true });
  const customProgram = useMemo<IntervalProgram>(() => {
    const workM = custom.unit === 'm' ? custom.work : undefined;
    const workS = custom.unit === 'min' ? custom.work * 60 : undefined;
    const name = `${custom.reps} × ${custom.unit === 'm' ? stepAmount({ kind: 'work', m: custom.work }) : `${custom.work} min`}`;
    return {
      id: 'eigen',
      name,
      hint: 'Eigenes Intervall',
      steps: buildProgram({ reps: custom.reps, workM, workS, restS: custom.restS, warmupS: custom.warm ? 600 : 0, cooldownS: custom.warm ? 300 : 0 }),
    };
  }, [custom]);

  const pick = (p: IntervalProgram) => onChange({ name: p.name, steps: p.steps });
  const isCustom = value?.name === customProgram.name && !PRESETS.some((p) => p.name === value?.name);

  return (
    <Card>
      <Text style={styles.h2}>Training</Text>
      <Segmented
        options={[
          { value: 'frei', label: 'Freier Lauf' },
          { value: 'intervall', label: 'Intervalle' },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          if (m === 'frei') onChange(null);
          else if (!value) pick(PRESETS[0]);
        }}
      />
      {mode === 'intervall' && (
        <View style={{ gap: 8 }}>
          {PRESETS.map((p) => {
            const on = value?.name === p.name;
            return (
              <Pressable
                key={p.id}
                onPress={() => pick(p)}
                style={{
                  padding: 10, borderRadius: 12, borderWidth: 2,
                  borderColor: on ? colors.primary : colors.border,
                }}
              >
                <Text style={[styles.text, { fontWeight: '700' }]}>{p.name}</Text>
                <Text style={[styles.muted, { fontSize: 13 }]}>{p.hint}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => onChange({ name: customProgram.name, steps: customProgram.steps })}
            style={{ padding: 10, borderRadius: 12, borderWidth: 2, borderColor: isCustom ? colors.primary : colors.border, gap: 8 }}
          >
            <Text style={[styles.text, { fontWeight: '700' }]}>Eigenes: {customProgram.name}</Text>
            <Stepper label="Wiederholungen" value={custom.reps} onChange={(reps) => setCustom({ ...custom, reps })} min={2} max={20} step={1} />
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              <Chip label="nach Strecke" active={custom.unit === 'm'} onPress={() => setCustom({ ...custom, unit: 'm', work: 800 })} />
              <Chip label="nach Zeit" active={custom.unit === 'min'} onPress={() => setCustom({ ...custom, unit: 'min', work: 3 })} />
            </View>
            {custom.unit === 'm' ? (
              <Stepper label="Strecke (m)" value={custom.work} onChange={(work) => setCustom({ ...custom, work })} min={100} max={5000} step={100} />
            ) : (
              <Stepper label="Dauer (min)" value={custom.work} onChange={(work) => setCustom({ ...custom, work })} min={1} max={30} step={1} />
            )}
            <Stepper label="Pause (s)" value={custom.restS} onChange={(restS) => setCustom({ ...custom, restS })} min={15} max={600} step={15} />
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              <Chip label="mit Ein- und Auslaufen" active={custom.warm} onPress={() => setCustom({ ...custom, warm: !custom.warm })} />
            </View>
          </Pressable>
          {value && <ProgramStrip steps={value.steps} />}
          <Text style={[styles.muted, { fontSize: 12 }]}>
            Die App sagt jeden Abschnitt an, warnt 10 Sekunden bzw. 100 Meter vor dem Ende und nennt dein Tempo nach jedem Intervall.
          </Text>
        </View>
      )}
    </Card>
  );
}

function Stepper({ label, value, onChange, min, max, step }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number }) {
  const btn = (d: number, t: string) => (
    <Pressable
      onPress={() => onChange(Math.min(max, Math.max(min, value + d)))}
      hitSlop={6}
      style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={[styles.text, { fontSize: 20, fontWeight: '700' }]}>{t}</Text>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
      {btn(-step, '−')}
      <Text style={[styles.text, { width: 56, textAlign: 'center', fontWeight: '700' }]}>{value}</Text>
      {btn(step, '+')}
    </View>
  );
}

/** Farbiger Balken: Ablauf des Programms */
export function ProgramStrip({ steps, current, onColor }: { steps: IntervalStep[]; current?: number; onColor?: boolean }) {
  const weight = (s: IntervalStep) => (s.s ? s.s : (s.m ?? 0) * 0.3);
  return (
    <View style={{ flexDirection: 'row', gap: 2, height: 12 }}>
      {steps.map((s, i) => (
        <View
          key={i}
          style={{
            flex: weight(s), backgroundColor: onColor ? '#fff' : KIND_COLOR[s.kind], borderRadius: 3,
            opacity: current === undefined || i === current ? 1 : i < current ? (onColor ? 0.2 : 0.25) : onColor ? 0.45 : 0.55,
          }}
        />
      ))}
    </View>
  );
}

/** Anzeige während des Laufs */
export function IntervalBanner({ iv, steps }: { iv: IntervalLive; steps: IntervalStep[] }) {
  const color = iv.step ? KIND_COLOR[iv.step.kind] : colors.success;
  const left = iv.unit === 'm' ? `${Math.ceil(iv.left)} m` : formatDuration(Math.ceil(iv.left));
  return (
    <View style={{ borderRadius: 16, padding: 14, backgroundColor: color, gap: 6 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>{iv.label}</Text>
        {!iv.done && <Text style={{ color: '#fff', fontWeight: '800', fontSize: 30, fontVariant: ['tabular-nums'] }}>{left}</Text>}
      </View>
      {iv.next && !iv.done && (
        <Text style={{ color: '#fff', opacity: 0.9 }}>
          Danach: {KIND_LABEL[iv.next.kind]} {stepAmount(iv.next)}
        </Text>
      )}
      {iv.done && <Text style={{ color: '#fff' }}>Alle Intervalle geschafft. Beenden oder locker weiterlaufen.</Text>}
      <ProgramStrip steps={steps} current={iv.idx} onColor />
    </View>
  );
}

/** Auswertung: Zeit, Tempo und Puls jedes Intervalls */
export function IntervalResults({ w }: { w: Workout }) {
  const laps = (w.laps ?? []).filter((l) => l.kind === 'work');
  if (!w.interval || !laps.length) return null;
  const paces = laps.map((l) => (l.d1 - l.d0 > 0 ? (l.t1 - l.t0) / (l.d1 - l.d0) : Infinity));
  const best = Math.min(...paces);
  return (
    <>
      <SectionTitle>Intervalle · {w.interval.name}</SectionTitle>
      <Card style={{ gap: 8 }}>
        <View style={styles.row}>
          <Text style={[styles.muted, { width: 28 }]}>#</Text>
          <Text style={[styles.muted, { flex: 1 }]}>Strecke</Text>
          <Text style={[styles.muted, { width: 60, textAlign: 'right' }]}>Zeit</Text>
          <Text style={[styles.muted, { width: 60, textAlign: 'right' }]}>/km</Text>
          <Text style={[styles.muted, { width: 44, textAlign: 'right' }]}>Puls</Text>
        </View>
        {laps.map((l, i) => {
          const hr = hrStats(w.hr.filter((s) => s.t >= l.t0 && s.t <= l.t1));
          return (
            <View key={i} style={styles.row}>
              <Text style={[styles.text, { width: 28, fontWeight: '700' }]}>{i + 1}</Text>
              <Text style={[styles.text, { flex: 1 }]}>{formatKm(l.d1 - l.d0)} km</Text>
              <Text style={[styles.text, { width: 60, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{formatDuration(Math.round(l.t1 - l.t0))}</Text>
              <Text style={[styles.text, { width: 60, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: paces[i] === best ? '700' : '400' }]}>
                {lapPace(l.t1 - l.t0, l.d1 - l.d0)}
              </Text>
              <Text style={[styles.text, { width: 44, textAlign: 'right', color: colors.danger }]}>{hr?.avg ?? '–'}</Text>
            </View>
          );
        })}
        {laps.length >= 3 && (
          <Text style={[styles.muted, { fontSize: 12 }]}>
            {(() => {
              const valid = paces.filter((p) => isFinite(p));
              const spread = ((Math.max(...valid) - Math.min(...valid)) / Math.min(...valid)) * 100;
              return spread < 4
                ? 'Sehr gleichmäßig gelaufen, genau so sollen Intervalle sein.'
                : `Zwischen schnellstem und langsamstem Intervall liegen ${Math.round(spread)} %. Versuch beim nächsten Mal, gleichmäßiger zu laufen und am Anfang nicht zu schnell zu starten.`;
            })()}
          </Text>
        )}
      </Card>
    </>
  );
}
