import { useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { dayTitle, InfoBox, Ring, SecLabel, ShowMore } from '@/components/Daily';
import { Button, Card, colors, IconButton, Input, Screen, styles } from '@/components/ui';
import { cycleInfo } from '@/lib/cycle';
import { dateKey, formatDay } from '@/lib/format';
import { useStore } from '@/lib/store';

/** Zyklus-Tracking: Periodenbeginn eintragen, Phase und Trainingstipp sehen */
export default function CycleScreen() {
  const { data, update } = useStore();
  const [d, setD] = useState(dateKey());
  const info = cycleInfo(data);
  const add = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) && update((x) => ({ ...x, cycle: { ...x.cycle, enabled: true, starts: [...new Set([...x.cycle.starts, date])].sort() } }));

  return (
    <Screen>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.text}>Zyklus in der App anzeigen</Text>
        <Switch value={data.cycle.enabled} onValueChange={(v) => update((x) => ({ ...x, cycle: { ...x.cycle, enabled: v } }))} />
      </View>
      {info ? (
        <>
          <View style={{ alignItems: 'center' }}>
            <Ring fraction={Math.min(1, info.day / info.length)} color={info.phase.color} size={170} stroke={7}>
              <Text style={{ fontSize: 40, fontWeight: '800', color: colors.text }}>Tag {info.day}</Text>
              <Text style={{ fontSize: 13, fontWeight: '700', color: info.phase.color }}>{info.phase.name.toUpperCase()}</Text>
            </Ring>
          </View>
          <Card>
            <Text style={[styles.text, { lineHeight: 21 }]}>{info.phase.tip}</Text>
            <Text style={styles.muted}>
              Nächste Periode etwa {dayTitle(info.next)} · Zykluslänge {info.length} Tage{info.averaged ? ` (Schnitt aus ${info.averaged + 1} Perioden)` : ' (Standardwert)'}
            </Text>
          </Card>
        </>
      ) : (
        <Card>
          <Text style={styles.text}>Trag ein, wann deine letzte Periode begonnen hat. Danach zeigt die App Zyklustag, Phase und passende Trainingstipps.</Text>
        </Card>
      )}
      <Card>
        <SecLabel>Periode hat begonnen</SecLabel>
        <Button title="Heute" icon="water-outline" onPress={() => add(dateKey())} />
        <View style={styles.row}>
          <Input value={d} onChangeText={setD} placeholder="JJJJ-MM-TT" style={{ flex: 1 }} />
          <Button title="Eintragen" small variant="secondary" onPress={() => add(d)} />
        </View>
      </Card>
      {data.cycle.starts.length > 0 && (
        <Card style={{ gap: 4 }}>
          <SecLabel>Bisherige Perioden</SecLabel>
          <ShowMore
            items={data.cycle.starts.slice().reverse()}
            first={6}
            render={(s) => (
              <View key={s} style={styles.row}>
                <Text style={[styles.text, { flex: 1 }]}>{formatDay(s)}</Text>
                <IconButton icon="close" size={16} onPress={() => update((x) => ({ ...x, cycle: { ...x.cycle, starts: x.cycle.starts.filter((y) => y !== s) } }))} />
              </View>
            )}
          />
        </Card>
      )}
      <Card>
        <InfoBox title="Woher kommen die Daten?" text="Du trägst den Beginn selbst ein, oder er kommt aus dem Apple-Health-Import (Periode). Alles bleibt nur auf deinem Handy. Die Phasen sind eine Schätzung aus deinem Durchschnitt, kein Verhütungsmittel." />
      </Card>
    </Screen>
  );
}
