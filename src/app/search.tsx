import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ComponentProps, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SportIcon } from '@/components/SportIcon';
import { colors, Input, Screen, styles } from '@/components/ui';
import { LIBRARY } from '@/lib/exerciseLibrary';
import { dateKey, formatDay } from '@/lib/format';
import { SportType, useStore } from '@/lib/store';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Hit = { key: string; title: string; sub?: string; icon?: IconName; sport?: SportType; go: () => void; text: string; kind: string };

/** Alle Seiten der App mit Suchbegriffen */
const PAGES: { title: string; path: string; icon: IconName; words: string }[] = [
  { title: 'Heute', path: '/', icon: 'pulse', words: 'start übersicht ringe' },
  { title: 'Training starten', path: '/training', icon: 'barbell', words: 'laufen radfahren sport' },
  { title: 'Verlauf', path: '/history', icon: 'list', words: 'alle trainings liste' },
  { title: 'Fortschritt', path: '/stats', icon: 'stats-chart', words: 'statistik vo2max fitnessalter rekorde' },
  { title: 'Essen', path: '/nutrition', icon: 'restaurant', words: 'ernährung kalorien makros mahlzeit bilanz verbrauch' },
  { title: 'Essen hinzufügen', path: '/food-add?mode=suche', icon: 'search', words: 'lebensmittel barcode foto scannen' },
  { title: 'Schlaf', path: '/sleep', icon: 'moon', words: 'schlafphasen schlafbedarf' },
  { title: 'Belastung', path: '/strain', icon: 'flash', words: 'strain übertraining überlastung' },
  { title: 'Erholung messen', path: '/recovery', icon: 'heart', words: 'hrv recovery' },
  { title: 'Tagebuch', path: '/diary', icon: 'book', words: 'gewohnheiten fragen journal' },
  { title: 'Koffein und Alkohol', path: '/intake', icon: 'cafe', words: 'kaffee wein bier genuss' },
  { title: 'Trainingskalender', path: '/calendar', icon: 'calendar', words: 'woche planen verschieben' },
  { title: 'Laufplan', path: '/runplan', icon: 'calendar-outline', words: '5 km 10 km halbmarathon intervalle trainingsplan' },
  { title: 'Workout-Generator', path: '/generator', icon: 'sparkles', words: 'zufall training zusammenstellen' },
  { title: 'Übungen', path: '/exercises', icon: 'body', words: 'bibliothek muskeln' },
  { title: 'Workouts (Pläne)', path: '/plans', icon: 'clipboard', words: 'krafttraining plan' },
  { title: 'Mobility', path: '/mobility', icon: 'accessibility', words: 'dehnen stretching beweglichkeit' },
  { title: 'Routen und Segmente', path: '/routes', icon: 'git-branch', words: 'route planen segment bestenliste offline karte' },
  { title: 'Runden-Vorschläge', path: '/route-ideas', icon: 'compass', words: 'rundkurs vorschlag strecke' },
  { title: 'Heatmap', path: '/heatmap', icon: 'flame', words: 'alle strecken karte wege' },
  { title: 'Jahresrückblick', path: '/year', icon: 'trophy', words: 'jahr zahlen highlights' },
  { title: 'Monatsbericht', path: '/month', icon: 'document-text', words: 'monat vergleich' },
  { title: 'Gewicht und Maße', path: '/body', icon: 'body', words: 'körper fett umfang' },
  { title: 'Zyklus', path: '/cycle', icon: 'water', words: 'periode menstruation' },
  { title: 'Laufschuhe', path: '/shoes', icon: 'footsteps', words: 'schuhe kilometer' },
  { title: 'Apple Health importieren', path: '/steps', icon: 'walk', words: 'schritte health import' },
  { title: 'Zepp importieren', path: '/zepp', icon: 'watch', words: 'amazfit uhr import' },
  { title: 'Training nachtragen', path: '/workout-add', icon: 'add-circle', words: 'manuell eintragen' },
  { title: 'Startseite anpassen', path: '/home-edit', icon: 'grid', words: 'reihenfolge karten' },
  { title: 'KI (Gemini)', path: '/ai-key', icon: 'sparkles', words: 'schlüssel api foto erkennen' },
  { title: 'Profil und Backup', path: '/profile', icon: 'person', words: 'einstellungen backup sichern alter gewicht größe pulsgurt ziele design dunkel' },
];

/** Groß/klein und Umlaute egal: „Ubung“ findet „Übung“ */
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

export default function SearchScreen() {
  const { data } = useStore();
  const [q, setQ] = useState('');

  const all = useMemo<Hit[]>(() => {
    const out: Hit[] = PAGES.map((p) => ({ key: 'p' + p.path, kind: 'Seiten', title: p.title, icon: p.icon, go: () => router.push(p.path as never), text: norm(`${p.title} ${p.words}`) }));
    for (const e of LIBRARY) out.push({ key: 'e' + e.name, kind: 'Übungen', title: e.name, sub: `${e.group} · ${e.gear}`, icon: 'barbell-outline', go: () => router.push(`/exercise/${encodeURIComponent(e.name)}`), text: norm(`${e.name} ${e.group} ${e.gear}`) });
    for (const p of data.plans) out.push({ key: 'w' + p.id, kind: 'Workouts', title: p.name, sub: `${p.exercises.length} ${p.exercises.length === 1 ? 'Übung' : 'Übungen'}`, icon: 'clipboard-outline', go: () => router.push(`/plan/${p.id}`), text: norm(p.name + ' ' + p.exercises.map((x) => x.name).join(' ')) });
    for (const r of data.routes) out.push({ key: 'r' + r.id, kind: 'Routen', title: r.name, sub: `${Math.round(r.dist / 100) / 10} km`, icon: 'git-branch-outline', go: () => router.push('/routes'), text: norm(r.name) });
    for (const s of data.segments) out.push({ key: 's' + s.id, kind: 'Routen', title: s.name, sub: 'Segment', icon: 'flag-outline', go: () => router.push('/routes'), text: norm(s.name + ' segment') });
    const ws = data.workouts.filter((w) => w.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    for (const w of ws) {
      const day = dateKey(new Date(w.startedAt));
      out.push({ key: 't' + w.id, kind: 'Trainings', title: w.name, sub: formatDay(day), sport: w.type, go: () => router.push(`/workout/${w.id}`), text: norm(`${w.name} ${formatDay(day)} ${day} ${w.note ?? ''} ${w.exercises.map((e) => e.name).join(' ')}`) });
    }
    const seen = new Set<string>();
    for (const m of [...data.meals].reverse()) {
      if (seen.has(m.name)) continue;
      seen.add(m.name);
      out.push({ key: 'm' + m.id, kind: 'Essen', title: m.name, sub: `${Math.round(m.kcal)} kcal · zuletzt ${formatDay(m.date)}`, icon: 'restaurant-outline', go: () => router.push('/nutrition'), text: norm(m.name) });
    }
    return out;
  }, [data.plans, data.routes, data.segments, data.workouts, data.meals]);

  const words = norm(q).split(/\s+/).filter(Boolean);
  const hits = words.length ? all.filter((h) => words.every((w) => h.text.includes(w))) : [];
  const groups = ['Seiten', 'Trainings', 'Übungen', 'Workouts', 'Routen', 'Essen']
    .map((k) => ({ k, items: hits.filter((h) => h.kind === k) }))
    .filter((g) => g.items.length);

  return (
    <Screen>
      <Input value={q} onChangeText={setQ} placeholder="Suchen: Seite, Übung, Training, Route, Essen …" autoFocus returnKeyType="search" />
      {!words.length && (
        <Text style={styles.muted}>Zum Beispiel „Kalender“, „Kniebeuge“, „Lauf März“, „Backup“ oder „Haferflocken“.</Text>
      )}
      {words.length > 0 && !hits.length && <Text style={styles.muted}>Nichts gefunden.</Text>}
      {groups.map((g) => (
        <View key={g.k} style={{ gap: 6 }}>
          <Text style={styles.label}>{g.k.toUpperCase()}{g.items.length > 8 ? ` · ${g.items.length}` : ''}</Text>
          <View style={[styles.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
            {g.items.slice(0, 8).map((h, i) => (
              <Pressable
                key={h.key}
                onPress={h.go}
                style={({ pressed }) => [styles.row, { gap: 12, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: pressed ? colors.bg : 'transparent' }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                {h.sport ? <SportIcon type={h.sport} size={18} /> : <Ionicons name={h.icon ?? 'ellipse-outline'} size={20} color={colors.primary} />}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.text, { fontWeight: '600' }]} numberOfLines={1}>{h.title}</Text>
                  {!!h.sub && <Text style={[styles.muted, { fontSize: 12 }]} numberOfLines={1}>{h.sub}</Text>}
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}
