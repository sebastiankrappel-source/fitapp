import { router } from 'expo-router';
import { toast } from '@/components/feedback';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { VoiceInput } from '@/components/Mic';
import { SportIcon } from '@/components/SportIcon';
import { Button, Card, Chip, colors, Input, NumberField, Screen, styles } from '@/components/ui';
import { ShowMore } from '@/components/Daily';
import { dateKey, parseKey } from '@/lib/format';
import { SPORT_ORDER, SPORTS } from '@/lib/sports';
import { newId, SportType, useStore } from '@/lib/store';

/** Training ohne Aufzeichnung nachtragen (Dauer, optional Strecke und Puls) */
export default function WorkoutAddScreen() {
  const { update } = useStore();
  const [type, setType] = useState<SportType>('run');
  const [day, setDay] = useState(dateKey());
  const [start, setStart] = useState('18:00');
  const [min, setMin] = useState(45);
  const [km, setKm] = useState(0);
  const [hr, setHr] = useState(0);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string>();
  const save = () => {
    const t = /^(\d{1,2})[:.](\d{2})$/.exec(start.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !t) return setErr('Bitte Datum (JJJJ-MM-TT) und Uhrzeit (18:00) prüfen.');
    if (min <= 0) return setErr('Bitte eine Dauer eintragen.');
    const s = parseKey(day);
    s.setHours(+t[1], +t[2], 0, 0);
    const secs = min * 60;
    const id = newId();
    // Puls: gleichmäßig über die Dauer, damit Belastung und Kalorien stimmen
    const hrs = hr > 0 ? Array.from({ length: Math.ceil(secs / 5) }, (_, i) => ({ t: i * 5, bpm: hr })) : [];
    update((d) => ({
      ...d,
      workouts: [...d.workouts, {
        id, type, name: SPORTS[type].label, startedAt: s.toISOString(), finishedAt: new Date(s.getTime() + secs * 1000).toISOString(),
        pausedMs: 0, exercises: [], hr: hrs, track: [], note: note.trim() || undefined,
        ...(km > 0 ? { manualKm: km } : {}),
      }],
    }));
    toast('Training gespeichert');
    router.replace(`/workout/${id}`);
  };
  return (
    <Screen>
      <Card>
        <Text style={styles.h2}>Sportart</Text>
        <View style={styles.chipWrap}>
          <ShowMore items={SPORT_ORDER} first={8} render={(t) => <Chip key={t} label={SPORTS[t].label} active={t === type} onPress={() => setType(t)} />} />
        </View>
        <View style={styles.row}><SportIcon type={type} /><Text style={styles.text}>{SPORTS[type].label}</Text></View>
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1.3, gap: 4 }}><Text style={styles.muted}>Datum</Text><Input value={day} onChangeText={setDay} /></View>
          <View style={{ flex: 1, gap: 4 }}><Text style={styles.muted}>Beginn</Text><Input value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, gap: 4 }}><Text style={styles.muted}>Dauer (min)</Text><NumberField value={min} onChange={setMin} integer /></View>
          <View style={{ flex: 1, gap: 4 }}><Text style={styles.muted}>Strecke (km)</Text><NumberField value={km} onChange={setKm} /></View>
          <View style={{ flex: 1, gap: 4 }}><Text style={styles.muted}>Ø Puls</Text><NumberField value={hr} onChange={setHr} integer /></View>
        </View>
        <Text style={styles.muted}>Notiz</Text>
        <VoiceInput value={note} onChangeText={setNote} placeholder="optional" />
        {err && <Text style={{ color: colors.danger }}>{err}</Text>}
      </Card>
      <Button title="Speichern" onPress={save} />
    </Screen>
  );
}
