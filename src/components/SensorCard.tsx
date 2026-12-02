import Ionicons from '@expo/vector-icons/Ionicons';
import { Switch, Text, View } from 'react-native';

import { maxHrOf, effectiveProfile, ZONES, zoneIndex } from '@/lib/analysis';
import { useSensors } from '@/lib/sensors';
import { useStore } from '@/lib/store';
import { Button, Card, colors, styles } from './ui';

/** Karte zum Verbinden des Pulsgurts (bzw. der Uhr) mit Live-Puls. */
export function SensorCard({ compact }: { compact?: boolean }) {
  const s = useSensors();
  const { data } = useStore();
  const maxHr = maxHrOf(effectiveProfile(data));
  const zone = s.bpm ? ZONES[zoneIndex(s.bpm, maxHr)] : null;

  return (
    <Card>
      <View style={styles.row}>
        <Ionicons name="heart" size={26} color={s.status === 'connected' ? colors.danger : colors.border} />
        <View style={{ flex: 1 }}>
          <Text style={styles.h2}>
            {s.status === 'connected' ? s.deviceName : s.status === 'connecting' ? 'Verbinde …' : 'Pulsgurt'}
          </Text>
          <Text style={styles.muted}>
            {s.status === 'connected'
              ? zone
                ? `${zone.name} · ${zone.label}`
                : 'Warte auf Puls …'
              : 'Nicht verbunden'}
          </Text>
        </View>
        {s.status === 'connected' && (
          <Text style={{ fontSize: 30, fontWeight: '800', color: zone?.color ?? colors.text }}>
            {s.bpm ?? '–'}
            <Text style={styles.muted}> bpm</Text>
          </Text>
        )}
      </View>

      {s.status === 'connected' ? (
        <Button title="Trennen" variant="secondary" small onPress={s.disconnect} />
      ) : (
        <Button
          title="Pulsgurt verbinden"
          icon="bluetooth"
          onPress={s.connect}
          disabled={!s.support.ok || s.status === 'connecting'}
        />
      )}

      {!s.support.ok && <Text style={[styles.muted, { color: colors.danger }]}>{s.support.reason}</Text>}
      {s.error && <Text style={[styles.muted, { color: colors.danger }]}>{s.error}</Text>}

      {!compact && s.status !== 'connected' && s.support.ok && !s.demo && (
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Tipp: Gurt anlegen (Elektroden leicht anfeuchten). Bei einer Garmin-Uhr „Herzfrequenz übertragen“
          einschalten, beim Amazfit Helio Strap die Puls-Übertragung in der Zepp-App aktivieren.
        </Text>
      )}

      {!compact && (
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={[styles.muted, { flex: 1 }]}>Testmodus (Puls und GPS simulieren, ohne Gurt ausprobieren)</Text>
          <Switch value={s.demo} onValueChange={s.setDemo} />
        </View>
      )}
    </Card>
  );
}
