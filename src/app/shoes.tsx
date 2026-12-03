import Ionicons from '@expo/vector-icons/Ionicons';
import { VoiceInput } from '@/components/Mic';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, colors, confirmDelete, EmptyState, Input, NumberField, ProgressBar, Screen, SectionTitle, styles } from '@/components/ui';
import { shoeKm } from '@/lib/shoes';
import { fmt } from '@/lib/format';
import { newId, Shoe, useStore } from '@/lib/store';

export default function ShoesScreen() {
  const { data, update } = useStore();
  const [name, setName] = useState('');
  const [limit, setLimit] = useState(700);
  const [startKm, setStartKm] = useState(0);

  const add = () => {
    if (!name.trim()) return;
    const shoe: Shoe = { id: newId(), name: name.trim(), limitKm: limit || 700, startKm };
    update((d) => ({ ...d, shoes: [...d.shoes, shoe], defaultShoe: d.defaultShoe ?? shoe.id }));
    setName('');
    setStartKm(0);
  };
  const change = (id: string, patch: Partial<Shoe>) => update((d) => ({ ...d, shoes: d.shoes.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  return (
    <Screen>
      {data.shoes.length === 0 && <EmptyState icon="footsteps-outline" text="Lege deine Laufschuhe an. Jeder Lauf zählt dann automatisch für den Standard-Schuh." />}
      {data.shoes.map((s) => {
        const km = shoeKm(s, data.workouts);
        const pct = km / s.limitKm;
        const isDefault = data.defaultShoe === s.id;
        return (
          <Card key={s.id} style={s.retired ? { opacity: 0.55 } : undefined}>
            <View style={styles.row}>
              <Text style={[styles.h2, { flex: 1 }]}>{s.name}</Text>
              {isDefault && <Text style={[styles.muted, { fontSize: 12 }]}>Standard</Text>}
            </View>
            <Text style={styles.text}>
              <Text style={{ fontWeight: '800', fontSize: 22 }}>{fmt(km)}</Text> von {s.limitKm} km
            </Text>
            <ProgressBar value={km} max={s.limitKm} color={pct >= 0.9 ? colors.danger : pct >= 0.75 ? '#D97706' : colors.success} />
            {pct >= 0.9 && !s.retired && <Text style={[styles.text, { color: colors.danger }]}>Zeit für neue Schuhe: Die Dämpfung lässt nach etwa {s.limitKm} km spürbar nach.</Text>}
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              {!isDefault && !s.retired && <Button title="Als Standard" small variant="secondary" onPress={() => update((d) => ({ ...d, defaultShoe: s.id }))} />}
              <Button
                title={s.retired ? 'Wieder nutzen' : 'Ausmustern'}
                small
                variant="secondary"
                onPress={() => {
                  change(s.id, { retired: !s.retired });
                  if (!s.retired && isDefault) update((d) => ({ ...d, defaultShoe: undefined }));
                }}
              />
              <Pressable
                onPress={() =>
                  confirmDelete('Schuh löschen?', 'Die Läufe bleiben, sind dann aber keinem Schuh zugeordnet.', () =>
                    update((d) => ({ ...d, shoes: d.shoes.filter((x) => x.id !== s.id), defaultShoe: d.defaultShoe === s.id ? undefined : d.defaultShoe })),
                  )
                }
                hitSlop={8}
                style={{ padding: 6 }}
              >
                <Ionicons name="trash-outline" size={20} color={colors.muted} />
              </Pressable>
            </View>
          </Card>
        );
      })}

      <SectionTitle>Neuer Schuh</SectionTitle>
      <Card>
        <VoiceInput value={name} onChangeText={setName} placeholder="Name, z. B. Blaue Laufschuhe" />
        <View style={styles.row}>
          <Text style={[styles.text, { flex: 1 }]}>Schon gelaufen (km)</Text>
          <NumberField value={startKm} onChange={setStartKm} style={{ width: 100 }} />
        </View>
        <View style={styles.row}>
          <Text style={[styles.text, { flex: 1 }]}>Erinnern ab (km)</Text>
          <NumberField value={limit} onChange={setLimit} integer style={{ width: 100 }} />
        </View>
        <Button title="Hinzufügen" icon="add" onPress={add} disabled={!name.trim()} />
      </Card>
    </Screen>
  );
}
