import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { Card, colors, Screen, styles } from '@/components/ui';
import { HOME_SECTIONS, METRICS } from '@/lib/daily';
import { DEFAULT_HOME, useStore } from '@/lib/store';

/** Profil › Startseite: Bereiche ein-/ausblenden und verschieben, Werte im Dashboard wählen */
export default function HomeEditScreen() {
  const { data, update } = useStore();
  const L = data.homeLayout;
  const shown = L.sections.filter((s) => !L.hidden.includes(s));
  const hidden = Object.keys(HOME_SECTIONS).filter((s) => !shown.includes(s));
  const set = (h: Partial<typeof L>) => update((d) => ({ ...d, homeLayout: { ...d.homeLayout, ...h } }));
  const move = (list: string[], i: number, dir: -1 | 1) => {
    const a = [...list];
    const j = i + dir;
    if (j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  };
  const dash = L.dashboard;
  const dashOff = METRICS.map((m) => m.id).filter((id) => !dash.includes(id));

  return (
    <Screen>
      <Text style={styles.muted}>Die drei Kreise bleiben immer oben. Darunter bestimmst du, was in welcher Reihenfolge kommt.</Text>
      <SecLabel>Angezeigt</SecLabel>
      <Card style={{ paddingVertical: 2, gap: 0 }}>
        {shown.map((s, i) => (
          <Row key={s} label={HOME_SECTIONS[s]} kind="minus" last={i === shown.length - 1}
            onToggle={() => set({ hidden: [...L.hidden, s], sections: L.sections.filter((x) => x !== s) })}
            onUp={i > 0 ? () => set({ sections: move(shown, i, -1) }) : undefined}
            onDown={i < shown.length - 1 ? () => set({ sections: move(shown, i, 1) }) : undefined} />
        ))}
      </Card>
      {hidden.length > 0 && (
        <>
          <SecLabel>Ausgeblendet</SecLabel>
          <Card style={{ paddingVertical: 2, gap: 0 }}>
            {hidden.map((s, i) => (
              <Row key={s} label={HOME_SECTIONS[s]} kind="plus" last={i === hidden.length - 1}
                onToggle={() => set({ hidden: L.hidden.filter((x) => x !== s), sections: [...shown, s] })} />
            ))}
          </Card>
        </>
      )}
      <SecLabel>Werte in „Mein Dashboard“</SecLabel>
      <Card style={{ paddingVertical: 2, gap: 0 }}>
        {dash.length === 0 && <Text style={[styles.muted, { paddingVertical: 10 }]}>Keine Werte gewählt.</Text>}
        {dash.map((id, i) => (
          <Row key={id} label={METRICS.find((m) => m.id === id)?.label ?? id} kind="minus" last={i === dash.length - 1}
            onToggle={() => set({ dashboard: dash.filter((x) => x !== id) })}
            onUp={i > 0 ? () => set({ dashboard: move(dash, i, -1) }) : undefined}
            onDown={i < dash.length - 1 ? () => set({ dashboard: move(dash, i, 1) }) : undefined} />
        ))}
      </Card>
      {dashOff.length > 0 && (
        <>
          <SecLabel>Hinzufügen</SecLabel>
          <Card style={{ paddingVertical: 2, gap: 0 }}>
            {dashOff.map((id, i) => (
              <Row key={id} label={METRICS.find((m) => m.id === id)!.label} kind="plus" last={i === dashOff.length - 1} onToggle={() => set({ dashboard: [...dash, id] })} />
            ))}
          </Card>
        </>
      )}
      <Pressable onPress={() => update((d) => ({ ...d, homeLayout: DEFAULT_HOME }))} style={{ alignSelf: 'center', padding: 8 }}>
        <Text style={{ color: colors.primary, fontWeight: '600' }}>Auf Standard zurücksetzen</Text>
      </Pressable>
    </Screen>
  );
}

function Row({ label, kind, onToggle, onUp, onDown, last }: { label: string; kind: 'plus' | 'minus'; onToggle: () => void; onUp?: () => void; onDown?: () => void; last: boolean }) {
  return (
    <View style={[styles.row, { paddingVertical: 10, gap: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }]}>
      <Pressable onPress={onToggle} accessibilityLabel={kind === 'plus' ? `${label} hinzufügen` : `${label} ausblenden`} hitSlop={6}
        style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: kind === 'plus' ? colors.success : colors.danger, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={kind === 'plus' ? 'add' : 'remove'} size={18} color="#fff" />
      </Pressable>
      <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
      {kind === 'minus' && (
        <>
          <Pressable onPress={onUp} disabled={!onUp} accessibilityLabel="nach oben" hitSlop={6} style={{ opacity: onUp ? 1 : 0.25, padding: 4 }}>
            <Ionicons name="arrow-up" size={20} color={colors.muted} />
          </Pressable>
          <Pressable onPress={onDown} disabled={!onDown} accessibilityLabel="nach unten" hitSlop={6} style={{ opacity: onDown ? 1 : 0.25, padding: 4 }}>
            <Ionicons name="arrow-down" size={20} color={colors.muted} />
          </Pressable>
        </>
      )}
    </View>
  );
}
