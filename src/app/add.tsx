import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, colors, Screen, styles } from '@/components/ui';
import { dateKey } from '@/lib/format';
import { useStore } from '@/lib/store';

type Icon = ComponentProps<typeof Ionicons>['name'];

/** „Eintragen“ auf der Startseite: alles, was man von Hand erfassen kann */
export default function AddScreen() {
  const { data } = useStore();
  const d = dateKey();
  const items: { icon: Icon; label: string; sub: string; to: string; color: string; show?: boolean }[] = [
    { icon: 'moon-outline', label: 'Schlaf', sub: 'letzte Nacht eintragen', to: `/sleep?date=${d}&add=1`, color: colors.sleep },
    { icon: 'book-outline', label: 'Tagebuch', sub: 'Fragen zu gestern, Notiz sprechen', to: `/diary?date=${d}`, color: colors.primary },
    { icon: 'restaurant-outline', label: 'Essen', sub: 'Mahlzeit, Barcode, Foto oder Sprache', to: '/nutrition', color: '#E8590C' },
    { icon: 'cafe-outline', label: 'Koffein und Alkohol', sub: 'Tassen und Gläser zählen', to: '/intake', color: '#8B5E3C' },
    { icon: 'calendar-outline', label: 'Training planen', sub: 'Trainingskalender für die Woche', to: '/calendar', color: colors.primary },
    { icon: 'scale-outline', label: 'Gewicht und Maße', sub: 'Gewicht, Bauchumfang, Körperfett', to: '/body', color: '#0CA678' },
    { icon: 'water-outline', label: 'Periode', sub: 'Zyklus eintragen', to: '/cycle', color: '#D6336C', show: data.cycle.enabled },
    { icon: 'time-outline', label: 'Training nachtragen', sub: 'ohne Aufzeichnung, z. B. Kurs oder Tennis', to: '/workout-add', color: colors.strain },
    { icon: 'heart-outline', label: 'Erholung messen', sub: '2½ Minuten mit dem Pulsgurt', to: '/recovery', color: colors.success },
  ];
  return (
    <Screen>
      {items.filter((i) => i.show !== false).map((i) => (
        <Pressable key={i.label} onPress={() => router.replace(i.to as never)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.seg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={i.icon} size={22} color={i.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.text, { fontWeight: '700' }]}>{i.label}</Text>
              <Text style={[styles.muted, { fontSize: 13 }]}>{i.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
