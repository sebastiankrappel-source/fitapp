import { router, useLocalSearchParams } from 'expo-router';
import { toast } from '@/components/feedback';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { dayTitle, SecLabel } from '@/components/Daily';
import { MicButton } from '@/components/Mic';
import { Button, Card, colors, Input, Screen, SectionTitle, Segmented, styles } from '@/components/ui';
import { summarize } from '@/lib/ai';
import { activeQuestions, detectAnswers, diaryImpact, Q } from '@/lib/diary';
import { dateKey } from '@/lib/format';
import { useStore } from '@/lib/store';

const TIMES: { key: Q['time']; label: string }[] = [
  { key: 'tag', label: 'Gestern tagsüber' },
  { key: 'nacht', label: 'Gestern Abend und Nacht' },
  { key: 'heute', label: 'Befinden heute' },
];

export default function DiaryScreen() {
  const { data } = useStore();
  const { date: dParam } = useLocalSearchParams<{ date?: string }>();
  const date = dParam ?? dateKey();
  const [tab, setTab] = useState<'eintrag' | 'auswertung'>('eintrag');
  return (
    <Screen>
      <Segmented options={[{ value: 'eintrag', label: 'Eintrag' }, { value: 'auswertung', label: 'Was hilft dir?' }]} value={tab} onChange={setTab} />
      {tab === 'eintrag' ? <Entry key={date} date={date} /> : <Insights />}
      {tab === 'eintrag' && !data.diary[date] && <Text style={[styles.muted, { fontSize: 12 }]}>Tipp: Am besten morgens nach dem Aufwachen ausfüllen.</Text>}
    </Screen>
  );
}

function Entry({ date }: { date: string }) {
  const { data, update } = useStore();
  const qs = activeQuestions(data);
  const saved = data.diary[date];
  const [answers, setAnswers] = useState<Record<string, boolean>>(saved?.answers ?? {});
  const [note, setNote] = useState(saved?.note ?? '');
  const [summary, setSummary] = useState(saved?.summary ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();

  const touched = useRef(new Set(Object.keys(saved?.answers ?? {})));
  const onVoice = (t: string) => {
    setNote(t);
    // feste Punkte im Gesprochenen erkennen und vorausfüllen (von Hand Angetipptes bleibt)
    const found = detectAnswers(t, qs);
    setAnswers((a) => {
      const n = { ...a };
      for (const [k, v] of Object.entries(found)) if (!touched.current.has(k)) n[k] = v;
      return n;
    });
  };

  const save = () => {
    update((d) => ({ ...d, diary: { ...d.diary, [date]: { answers, note: note.trim() || undefined, summary: summary || undefined } } }));
    toast('Tagebuch gespeichert');
    router.back();
  };

  const doSummary = async () => {
    if (!data.geminiKey) return setMsg('Für die Zusammenfassung brauchst du einen Gemini-Schlüssel (Profil › KI).');
    setBusy(true);
    setMsg(undefined);
    try {
      setSummary(await summarize(data.geminiKey, note));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.h2}>{date === dateKey() ? 'Wie war gestern?' : dayTitle(date)}</Text>
        <Button title="Fragen" icon="create-outline" variant="ghost" small onPress={() => router.push('/diary-questions')} />
      </View>
      {TIMES.map((t) => {
        const list = qs.filter((q) => q.time === t.key);
        if (!list.length) return null;
        return (
          <Card key={t.key} style={{ paddingVertical: 8, gap: 0 }}>
            <SecLabel>{t.label}</SecLabel>
            {list.map((q, i) => (
              <View key={q.id} style={[styles.row, { paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, marginTop: i ? 0 : 6 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.text}>{q.text}</Text>
                  {q.hint && <Text style={[styles.muted, { fontSize: 12 }]}>{q.hint}</Text>}
                </View>
                <YesNo value={answers[q.id]} onChange={(v) => { touched.current.add(q.id); setAnswers({ ...answers, [q.id]: v }); }} />
              </View>
            ))}
          </Card>
        );
      })}
      <Card>
        <SecLabel>Notiz</SecLabel>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <Input value={note} onChangeText={setNote} multiline placeholder="z. B. „Beine schwer vom Training, gut geschlafen“" style={{ flex: 1, minHeight: 90, textAlignVertical: 'top' }} />
          <MicButton value={note} onChange={onVoice} />
        </View>
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Erzähl einfach frei. Erkennt die App z. B. Kaffee, Alkohol oder Stress, werden die Fragen oben vorausgefüllt.
        </Text>
        {note.trim().length > 40 && (
          <Button title={busy ? 'Fasse zusammen …' : 'Mit KI zusammenfassen'} icon="sparkles-outline" variant="secondary" small onPress={doSummary} disabled={busy} />
        )}
        {summary ? (
          <View style={{ backgroundColor: colors.primarySoft, padding: 10, borderRadius: 10 }}>
            <Text style={{ color: colors.primaryText, lineHeight: 20 }}>{summary}</Text>
          </View>
        ) : null}
        {msg && <Text style={{ color: colors.danger }}>{msg}</Text>}
      </Card>
      <Button title="Speichern" onPress={save} />
      {saved && (
        <Button title="Eintrag löschen" variant="ghost" small onPress={() => { update((d) => { const x = { ...d.diary }; delete x[date]; return { ...d, diary: x }; }); router.back(); }} />
      )}
    </>
  );
}

function YesNo({ value, onChange }: { value: boolean | undefined; onChange: (v: boolean) => void }) {
  const b = (v: boolean, label: string) => {
    const on = value === v;
    return (
      <Pressable
        onPress={() => onChange(v)}
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        style={{
          width: 52, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
          borderColor: on ? (v ? colors.primary : colors.text) : colors.border,
          backgroundColor: on ? (v ? colors.primary : colors.text) : colors.card,
        }}
      >
        <Text style={{ fontWeight: '600', color: on ? colors.card : colors.muted }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {b(false, 'Nein')}
      {b(true, 'Ja')}
    </View>
  );
}

function Insights() {
  const { data } = useStore();
  const r = diaryImpact(data);
  const Bar = ({ label, diff }: { label: string; diff: number }) => (
    <View style={{ gap: 4 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.text}>{label}</Text>
        <Text style={{ fontWeight: '800', color: diff > 0 ? colors.success : colors.danger }}>{diff > 0 ? '+' : '−'}{Math.abs(diff)} %</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ width: `${Math.min(100, Math.abs(diff) * 5)}%`, height: '100%', backgroundColor: diff > 0 ? colors.success : colors.danger }} />
      </View>
    </View>
  );
  return (
    <>
      <Card>
        <Text style={[styles.text, { lineHeight: 21 }]}>
          Aus {r.days} Tagen Tagebuch und Erholung. So viel besser oder schlechter war deine Erholung an Tagen mit „Ja“ als an Tagen mit „Nein“.
        </Text>
      </Card>
      {r.helps.length > 0 && (
        <Card>
          <SecLabel>Hilft dir</SecLabel>
          {r.helps.map((x) => <Bar key={x.q.id} label={x.q.text.replace('?', '')} diff={x.diff} />)}
        </Card>
      )}
      {r.hurts.length > 0 && (
        <Card>
          <SecLabel>Schadet dir</SecLabel>
          {r.hurts.map((x) => <Bar key={x.q.id} label={x.q.text.replace('?', '')} diff={x.diff} />)}
        </Card>
      )}
      {r.neutral.length > 0 && (
        <Card>
          <SecLabel>Kein deutlicher Unterschied</SecLabel>
          <Text style={styles.text}>{r.neutral.map((x) => x.q.text.replace('?', '')).join(', ')}</Text>
        </Card>
      )}
      {r.few.length > 0 && (
        <Card>
          <SecLabel>Noch zu wenig Daten</SecLabel>
          <Text style={[styles.text, { lineHeight: 21 }]}>
            {r.few.map((x) => `${x.q.text.replace('?', '')} (${x.yes}× Ja, ${x.no}× Nein)`).join(', ')}
          </Text>
          <Text style={[styles.muted, { fontSize: 12 }]}>Ein Punkt erscheint, sobald er an mindestens 5 Tagen mit Ja und 5 Tagen mit Nein beantwortet wurde und es für diese Tage eine Erholung gibt.</Text>
        </Card>
      )}
      <Text style={[styles.muted, { fontSize: 12 }]}>Das zeigt Zusammenhänge, keine Ursachen. Dein eigenes Gefühl zählt mehr.</Text>
      <SectionTitle>Frühere Einträge</SectionTitle>
      {Object.keys(data.diary).sort().reverse().slice(0, 20).map((d) => (
        <Pressable key={d} onPress={() => router.push(`/diary?date=${d}`)}>
          <Card style={{ padding: 12, gap: 4 }}>
            <Text style={[styles.text, { fontWeight: '600' }]}>{dayTitle(d)}</Text>
            <Text style={styles.muted} numberOfLines={2}>
              {data.diary[d].summary ?? data.diary[d].note ?? (Object.entries(data.diary[d].answers).filter(([, v]) => v).map(([k]) => activeQuestions(data).find((q) => q.id === k)?.text.replace('?', '') ?? k).join(', ') || 'nichts Besonderes')}
            </Text>
          </Card>
        </Pressable>
      ))}
    </>
  );
}
