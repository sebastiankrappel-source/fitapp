import Ionicons from '@expo/vector-icons/Ionicons';
import { VoiceInput } from '@/components/Mic';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { MicButton } from '@/components/Mic';
import { Button, Card, Chip, colors, Input, Screen, styles } from '@/components/ui';
import { allQuestions, CATS } from '@/lib/diary';
import { newId, useStore } from '@/lib/store';

/** Welche Fragen kommen im Tagebuch? */
export default function DiaryQuestionsScreen() {
  const { data, update } = useStore();
  const [cat, setCat] = useState(CATS[0]);
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const all = allQuestions(data);
  const list = q.trim() ? all.filter((x) => x.text.toLowerCase().includes(q.trim().toLowerCase())) : all.filter((x) => x.cat === cat);
  const on = new Set(data.diaryQuestions);
  const toggle = (id: string) =>
    update((d) => ({ ...d, diaryQuestions: d.diaryQuestions.includes(id) ? d.diaryQuestions.filter((x) => x !== id) : [...d.diaryQuestions, id] }));
  const add = () => {
    const t = text.trim().replace(/\?*$/, '?');
    if (t.length < 3) return;
    const id = 'eigen-' + newId();
    update((d) => ({ ...d, customQuestions: [...d.customQuestions, { id, text: t, cat: 'Eigene' }], diaryQuestions: [...d.diaryQuestions, id] }));
    setText('');
    setCat('Eigene');
  };
  return (
    <Screen>
      <VoiceInput value={q} onChangeText={setQ} placeholder="Suchen …" />
      {!q && (
        <View style={styles.chipWrap}>
          {CATS.map((c) => <Chip key={c} label={c} active={c === cat} onPress={() => setCat(c)} />)}
        </View>
      )}
      <Card style={{ paddingVertical: 2, gap: 0 }}>
        {list.length === 0 && <Text style={[styles.muted, { paddingVertical: 12 }]}>Keine Fragen.</Text>}
        {list.map((x, i) => (
          <Pressable key={x.id} onPress={() => toggle(x.id)} style={[styles.row, { paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.text}>{x.text}</Text>
              {x.hint && <Text style={[styles.muted, { fontSize: 12 }]}>{x.hint}</Text>}
            </View>
            <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: on.has(x.id) ? colors.primary : colors.border, backgroundColor: on.has(x.id) ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {on.has(x.id) && <Ionicons name="checkmark" size={16} color="#fff" />}
            </View>
          </Pressable>
        ))}
      </Card>
      <Card>
        <Text style={styles.h2}>Eigene Frage</Text>
        <View style={styles.row}>
          <Input value={text} onChangeText={setText} placeholder="z. B. Mit dem Hund lange draußen?" style={{ flex: 1 }} />
          <MicButton value={text} onChange={setText} />
        </View>
        <Button title="Hinzufügen" icon="add" small onPress={add} disabled={text.trim().length < 3} />
      </Card>
      <Text style={[styles.muted, { fontSize: 12 }]}>{on.size} Fragen ausgewählt. Weniger Fragen gehen schneller, 6 bis 10 sind ein guter Wert.</Text>
    </Screen>
  );
}
