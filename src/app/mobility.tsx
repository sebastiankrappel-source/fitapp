import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Ring, SecLabel } from '@/components/Daily';
import { Button, Card, colors, Screen, styles } from '@/components/ui';
import { formatDuration } from '@/lib/format';
import { ROUTINES, routineSecs, steps } from '@/lib/mobility';
import { speak } from '@/lib/speak';
import { useStore } from '@/lib/store';

/** Geführte Mobility- und Dehn-Routinen mit Timer und Ansage */
export default function MobilityScreen() {
  const { r: rParam, w: wId } = useLocalSearchParams<{ r?: string; w?: string }>();
  const { update } = useStore();
  const [routine, setRoutine] = useState<string | null>(rParam ?? null);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const r = ROUTINES.find((x) => x.id === routine);
  const list = r ? steps(r) : [];
  const cur = list[i];
  const ref = useRef({ i, left });
  ref.current = { i, left };

  useEffect(() => {
    if (!running || !r) return;
    const id = setInterval(() => {
      const { i: ci, left: l } = ref.current;
      if (l > 1) {
        if (l === 6) speak('Noch 5 Sekunden');
        return setLeft(l - 1);
      }
      if (ci + 1 >= list.length) {
        setRunning(false);
        setDone(true);
        speak('Geschafft. Gut gemacht!');
        if (wId) update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === wId ? { ...x, mobilityDone: r.id } : x)) }));
        return;
      }
      const n = list[ci + 1];
      setI(ci + 1);
      setLeft(n.secs);
      speak(`${n.name}${n.side ? `, ${n.side}` : ''}. ${n.secs} Sekunden.`);
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, routine]);

  const start = () => {
    setI(0);
    setLeft(list[0].secs);
    setDone(false);
    setRunning(true);
    speak(`${list[0].name}${list[0].side ? `, ${list[0].side}` : ''}. ${list[0].secs} Sekunden.`);
  };
  const skip = (d: number) => {
    const n = Math.max(0, Math.min(list.length - 1, i + d));
    setI(n);
    setLeft(list[n].secs);
  };

  if (!r) {
    return (
      <Screen>
        <Text style={styles.muted}>Geführte Routinen mit Timer und Ansage. Ideal direkt nach dem Training oder morgens.</Text>
        {ROUTINES.map((x) => (
          <Pressable key={x.id} onPress={() => setRoutine(x.id)}>
            <Card>
              <View style={[styles.row, { gap: 12 }]}>
                <Text style={{ fontSize: 28 }}>{x.moves[0].icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.h2}>{x.name}</Text>
                  <Text style={styles.muted}>{x.text}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </View>
            </Card>
          </Pressable>
        ))}
      </Screen>
    );
  }

  if (!running && !done && left === 0) {
    return (
      <Screen>
        <Text style={styles.h2}>{r.name}</Text>
        <Text style={styles.muted}>{r.text} · {formatDuration(routineSecs(r))}</Text>
        <Card style={{ gap: 10 }}>
          {r.moves.map((mv) => (
            <View key={mv.name} style={[styles.row, { gap: 12, alignItems: 'flex-start' }]}>
              <Text style={{ fontSize: 24 }}>{mv.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.text, { fontWeight: '600' }]}>{mv.name} · {mv.secs} s{mv.sides ? ' je Seite' : ''}</Text>
                <Text style={[styles.muted, { fontSize: 13 }]}>{mv.how}</Text>
              </View>
            </View>
          ))}
        </Card>
        <Button title="Starten" icon="play" onPress={start} />
        <Button title="Andere Routine" variant="ghost" small onPress={() => setRoutine(null)} />
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}>
          <Text style={{ fontSize: 60 }}>🎉</Text>
          <Text style={styles.h2}>Geschafft!</Text>
          <Text style={styles.muted}>{r.name} · {formatDuration(routineSecs(r))}</Text>
        </View>
        <Button title="Fertig" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={[styles.muted, { textAlign: 'center' }]}>{i + 1} von {list.length}</Text>
      <Text style={{ fontSize: 70, textAlign: 'center' }}>{cur.icon}</Text>
      <Text style={[styles.h2, { textAlign: 'center', fontSize: 22 }]}>{cur.name}</Text>
      {cur.side ? <Text style={{ textAlign: 'center', fontWeight: '800', color: colors.primary, fontSize: 16 }}>{cur.side.toUpperCase()}</Text> : null}
      <View style={{ alignItems: 'center' }}>
        <Ring fraction={left / cur.secs} color={colors.success} size={160} stroke={8}>
          <Text style={{ fontSize: 46, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] }}>{left}</Text>
        </Ring>
      </View>
      <Card><Text style={[styles.text, { lineHeight: 21, textAlign: 'center' }]}>{cur.how}</Text></Card>
      <View style={[styles.row, { justifyContent: 'center', gap: 30 }]}>
        <Pressable onPress={() => skip(-1)} hitSlop={10} accessibilityLabel="Vorige Übung"><Ionicons name="play-skip-back" size={30} color={colors.text} /></Pressable>
        <Pressable onPress={() => setRunning(!running)} accessibilityLabel={running ? 'Pause' : 'Weiter'} style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={running ? 'pause' : 'play'} size={30} color="#fff" />
        </Pressable>
        <Pressable onPress={() => skip(1)} hitSlop={10} accessibilityLabel="Nächste Übung"><Ionicons name="play-skip-forward" size={30} color={colors.text} /></Pressable>
      </View>
      {list[i + 1] && <SecLabel>Danach: {list[i + 1].name}{list[i + 1].side ? ` (${list[i + 1].side})` : ''}</SecLabel>}
    </Screen>
  );
}
