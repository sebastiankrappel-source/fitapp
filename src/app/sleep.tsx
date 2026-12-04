import { router, useLocalSearchParams } from 'expo-router';
import { toast } from '@/components/feedback';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { dayTitle, goTrend, InfoBox, Ring, SecLabel, ValueRow, weekdayShort } from '@/components/Daily';
import { Button, Card, colors, Input, NumberField, Screen, SectionTitle, styles } from '@/components/ui';
import { bedtime, formatHm, sleepNeed, sleepOn, sleepScore } from '@/lib/daily';
import { addDays, dateKey, parseKey } from '@/lib/format';
import { useStore } from '@/lib/store';

const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export default function SleepScreen() {
  const { data } = useStore();
  const { date: dParam, add } = useLocalSearchParams<{ date?: string; add?: string }>();
  const date = dParam ?? dateKey();
  const sc = sleepScore(data, date);
  const s = sleepOn(data, date);
  const [edit, setEdit] = useState(!!add);
  const need = sleepNeed(data, date);

  return (
    <Screen>
      <Text style={[styles.muted, { textAlign: 'center' }]}>Nacht auf {dayTitle(date)}</Text>
      {sc && s ? (
        <>
          <View style={[styles.row, { gap: 18, justifyContent: 'center' }]}>
            <Ring fraction={sc.score / 100} color={colors.sleep} size={130} stroke={8}>
              <Text style={{ fontSize: 32, fontWeight: '800', color: colors.text }}>{sc.score} %</Text>
            </Ring>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>{formatHm(s.asleepMin)} h</Text>
              <Text style={styles.muted}>{time(s.start)} bis {time(s.end)}</Text>
              <Text style={styles.muted}>{s.source === 'health' ? 'aus Apple Health' : 'eingetragen'}</Text>
            </View>
          </View>
          <Card style={{ paddingVertical: 2, gap: 0 }}>
            <ValueRow label="Stunden im Vergleich zum Bedarf" value={`${sc.hours} %`} bar={sc.hours / 100} barColor={barColor(sc.hours)} onPress={() => goTrend('sleep', date)} />
            <ValueRow label="Regelmäßige Bettzeiten" value={sc.consistency !== null ? `${sc.consistency} %` : '–'} bar={(sc.consistency ?? 0) / 100} barColor={barColor(sc.consistency ?? 0)} />
            <ValueRow label="Schlaf-Effizienz" value={sc.efficiency !== null ? `${sc.efficiency} %` : '–'} bar={(sc.efficiency ?? 0) / 100} barColor={barColor(sc.efficiency ?? 0)} last={!s.awakeMin && !s.stages} />
            {!!s.awakeMin && <ValueRow label="Wach im Bett" value={`${s.awakeMin} min`} last={!s.stages} />}
            {s.stages && (
              <>
                <ValueRow label="Tiefschlaf" value={formatHm(s.stages.deep)} />
                <ValueRow label="REM-Schlaf" value={formatHm(s.stages.rem)} />
                <ValueRow label="Kernschlaf" value={formatHm(s.stages.core)} last />
              </>
            )}
          </Card>
          <Card>
            <Text style={[styles.text, { lineHeight: 21 }]}>{sleepText(sc.hours, sc.consistency)}</Text>
          </Card>
        </>
      ) : (
        <Card>
          <Text style={styles.text}>Für diese Nacht ist kein Schlaf eingetragen.</Text>
          <Text style={styles.muted}>Trag ihn kurz ein oder importiere ihn aus Apple Health (dort landet der Schlaf, wenn eine Uhr oder der iPhone-Schlafmodus ihn aufzeichnet).</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Eintragen" icon="create-outline" style={{ flex: 1 }} onPress={() => setEdit(true)} />
            <Button title="Apple Health" icon="download-outline" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/steps')} />
          </View>
        </Card>
      )}

      {edit && <SleepForm date={date} onDone={() => setEdit(false)} />}
      {s && !edit && <Button title="Diese Nacht bearbeiten" variant="ghost" small onPress={() => setEdit(true)} />}

      <SectionTitle>Schlafbedarf heute Nacht</SectionTitle>
      <Card style={{ gap: 8 }}>
        <Line2 l="Grundbedarf" v={formatHm(need.base)} />
        <Line2 l="+ Ausgleich für die Belastung heute" v={formatHm(need.strain)} />
        <Line2 l="+ Schlafschuld der letzten Nächte" v={formatHm(need.debt)} />
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <Line2 l="= Bedarf" v={formatHm(need.total)} bold />
        <View style={{ backgroundColor: colors.sleepSoft, padding: 10, borderRadius: 12 }}>
          <Text style={{ color: colors.sleep, fontWeight: '600' }}>Wecker {data.sleepSettings.wake} → am besten um {bedtime(data, date)} ins Bett</Text>
        </View>
      </Card>

      <BedtimeChart date={date} />
      <SleepSettings />

      <Card>
        <InfoBox
          title="So wird der Schlaf bewertet"
          text="70 % zählt, wie viel du im Vergleich zu deinem Bedarf geschlafen hast. Dazu kommen regelmäßige Bettzeiten (gleiche Einschlaf- und Aufwachzeit wie in den Nächten davor) und die Effizienz (geschlafene Zeit im Verhältnis zur Zeit im Bett). Dein Bedarf steigt nach anstrengenden Tagen und wenn du in den letzten Nächten zu wenig geschlafen hast."
        />
      </Card>
    </Screen>
  );
}

const barColor = (v: number) => (v >= 85 ? colors.success : v >= 65 ? colors.warn : colors.danger);

function sleepText(hours: number, cons: number | null) {
  let t = hours >= 95 ? 'Du hast genug geschlafen.' : hours >= 80 ? 'Fast genug Schlaf, etwas fehlt noch.' : 'Deutlich zu wenig Schlaf. Heute lieber nicht zu hart trainieren und früher ins Bett.';
  if (cons !== null && cons < 70) t += ' Deine Bettzeiten schwanken stark. Gleiche Zeiten, auch am Wochenende, verbessern die Erholung.';
  return t;
}

function Line2({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return (
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Text style={[styles.text, bold && { fontWeight: '700' }]}>{l}</Text>
      <Text style={[styles.text, { fontWeight: bold ? '800' : '600', fontVariant: ['tabular-nums'] }]}>{v}</Text>
    </View>
  );
}

/** Bettzeiten der letzten 7 Nächte als Balken (oben = Einschlafen, unten = Aufwachen) */
function BedtimeChart({ date }: { date: string }) {
  const { data } = useStore();
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const nights = days.map((d) => sleepOn(data, d));
  if (nights.filter(Boolean).length < 2) return null;
  const mins = (iso: string) => {
    const t = new Date(iso);
    let m = t.getHours() * 60 + t.getMinutes();
    if (m < 15 * 60) m += 1440;
    return m;
  };
  const all = nights.flatMap((n) => (n ? [mins(n.start), mins(n.end)] : []));
  const lo = Math.min(...all) - 20;
  const hi = Math.max(...all) + 20;
  const H = 120;
  const y = (m: number) => ((m - lo) / (hi - lo)) * H;
  const lbl = (m: number) => `${Math.floor((m % 1440) / 60)}:${String(m % 60).padStart(2, '0')}`;
  return (
    <Card>
      <SecLabel>Bettzeiten letzte 7 Nächte</SecLabel>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <View style={{ justifyContent: 'space-between', height: H }}>
          <Text style={{ fontSize: 10, color: colors.muted }}>{lbl(lo)}</Text>
          <Text style={{ fontSize: 10, color: colors.muted }}>{lbl(hi)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Svg width="100%" height={H} viewBox={`0 0 280 ${H}`} preserveAspectRatio="none">
            <Line x1={0} y1={1} x2={280} y2={1} stroke={colors.border} />
            <Line x1={0} y1={H - 1} x2={280} y2={H - 1} stroke={colors.border} />
            {nights.map((n, i) =>
              n ? <Rect key={i} x={i * 40 + 8} y={y(mins(n.start))} width={24} height={Math.max(4, y(mins(n.end)) - y(mins(n.start)))} rx={5} fill={i === 6 ? colors.sleep : colors.sleep} opacity={i === 6 ? 1 : 0.45} /> : null,
            )}
          </Svg>
        </View>
      </View>
      <View style={{ flexDirection: 'row', paddingLeft: 30 }}>
        {days.map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: colors.muted }}>{weekdayShort(d)}</Text>)}
      </View>
    </Card>
  );
}

function SleepForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { data, update } = useStore();
  const s = sleepOn(data, date);
  const [start, setStart] = useState(s ? time(s.start) : '23:00');
  const [end, setEnd] = useState(s ? time(s.end) : data.sleepSettings.wake);
  const [awake, setAwake] = useState(s?.awakeMin ?? 0);
  const [err, setErr] = useState<string>();
  const save = () => {
    const p = (t: string) => /^(\d{1,2})[:.](\d{2})$/.exec(t.trim());
    const a = p(start);
    const b = p(end);
    if (!a || !b) return setErr('Bitte Uhrzeiten wie 23:15 eingeben.');
    const e = parseKey(date);
    e.setHours(+b[1], +b[2], 0, 0);
    const st = parseKey(date);
    st.setHours(+a[1], +a[2], 0, 0);
    if (st >= e) st.setDate(st.getDate() - 1);
    const total = (e.getTime() - st.getTime()) / 60000;
    if (total < 60 || total > 16 * 60) return setErr('Das ergibt keine sinnvolle Schlafdauer.');
    update((d) => ({
      ...d,
      sleep: [...d.sleep.filter((x) => x.date !== date), {
        date, start: st.toISOString(), end: e.toISOString(), asleepMin: Math.round(total - awake), awakeMin: awake || undefined, source: 'manual' as const,
      }].sort((x, y) => x.date.localeCompare(y.date)),
    }));
    toast('Schlaf gespeichert');
    onDone();
  };
  return (
    <Card>
      <Text style={styles.h2}>Schlaf eintragen</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.muted}>Eingeschlafen</Text>
          <Input value={start} onChangeText={setStart} placeholder="23:00" keyboardType="numbers-and-punctuation" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.muted}>Aufgewacht</Text>
          <Input value={end} onChangeText={setEnd} placeholder="06:30" keyboardType="numbers-and-punctuation" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.muted}>Wach (min)</Text>
          <NumberField value={awake} onChange={setAwake} integer />
        </View>
      </View>
      {err && <Text style={{ color: colors.danger }}>{err}</Text>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Abbrechen" variant="secondary" style={{ flex: 1 }} onPress={onDone} />
        <Button title="Speichern" style={{ flex: 1 }} onPress={save} />
      </View>
      {s && (
        <Button title="Diese Nacht löschen" variant="ghost" small onPress={() => { update((d) => ({ ...d, sleep: d.sleep.filter((x) => x.date !== date) })); onDone(); }} />
      )}
    </Card>
  );
}

function SleepSettings() {
  const { data, update } = useStore();
  const [wake, setWake] = useState(data.sleepSettings.wake);
  return (
    <Card>
      <Text style={styles.h2}>Einstellungen</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.muted}>Wecker</Text>
          <Input
            value={wake}
            onChangeText={setWake}
            onBlur={() => /^\d{1,2}[:.]\d{2}$/.test(wake) && update((d) => ({ ...d, sleepSettings: { ...d.sleepSettings, wake: wake.replace('.', ':').padStart(5, '0') } }))}
            keyboardType="numbers-and-punctuation"
          />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.muted}>Grundbedarf (Stunden)</Text>
          <NumberField value={data.sleepSettings.needMin / 60} onChange={(h) => h >= 5 && h <= 11 && update((d) => ({ ...d, sleepSettings: { ...d.sleepSettings, needMin: Math.round(h * 60) } }))} />
        </View>
      </View>
      <Text style={[styles.muted, { fontSize: 12 }]}>Die meisten Erwachsenen brauchen 7 bis 9 Stunden. Starte mit 7,5 und pass es an, wenn du dich trotzdem müde fühlst.</Text>
    </Card>
  );
}
