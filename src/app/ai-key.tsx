import { useState } from 'react';
import { Linking, Text } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { Button, Card, colors, Input, Screen, styles } from '@/components/ui';
import { testKey } from '@/lib/ai';
import { useStore } from '@/lib/store';

/** Eigener Gemini-Schlüssel für Essensfoto, Essen per Sprache und Zusammenfassungen */
export default function AiKeyScreen() {
  const { data, update } = useStore();
  const [key, setKey] = useState(data.geminiKey ?? '');
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const k = key.trim();
    if (!k) {
      update((d) => ({ ...d, geminiKey: undefined }));
      return setMsg({ ok: true, text: 'Schlüssel entfernt.' });
    }
    setBusy(true);
    try {
      await testKey(k);
      update((d) => ({ ...d, geminiKey: k }));
      setMsg({ ok: true, text: 'Funktioniert! Der Schlüssel ist gespeichert.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        <Text style={[styles.text, { lineHeight: 21 }]}>
          Mit einem eigenen, kostenlosen Schlüssel von Google kann die App Essen auf Fotos erkennen, gesprochenes Essen in Nährwerte umrechnen und
          Tagebuch-Notizen zusammenfassen.
        </Text>
      </Card>
      <Card>
        <SecLabel>So bekommst du den Schlüssel</SecLabel>
        <Text style={[styles.text, { lineHeight: 22 }]}>
          1. Öffne aistudio.google.com und melde dich mit deinem Google-Konto an.{'\n'}
          2. Tippe auf „Get API key“ und dann „Create API key“.{'\n'}
          3. Kopiere den Schlüssel (beginnt mit „AIza…“) und füge ihn unten ein.
        </Text>
        <Button title="Google AI Studio öffnen" icon="open-outline" variant="secondary" small onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} />
      </Card>
      <Card>
        <SecLabel>Dein Schlüssel</SecLabel>
        <Input value={key} onChangeText={setKey} placeholder="AIza…" autoCapitalize="none" autoCorrect={false} secureTextEntry={!!data.geminiKey && key === data.geminiKey} />
        <Button title={busy ? 'Prüfe …' : 'Prüfen und speichern'} onPress={save} disabled={busy} />
        {msg && <Text style={{ color: msg.ok ? colors.success : colors.danger, fontWeight: '600' }}>{msg.text}</Text>}
      </Card>
      <Text style={[styles.muted, { fontSize: 12, lineHeight: 18 }]}>
        Der Schlüssel bleibt nur auf deinem Handy und geht nur an Google. Kosten entstehen keine, solange du kein Abrechnungskonto hinterlegst. Im
        kostenlosen Zugang darf Google Fotos und Texte zum Verbessern seiner KI verwenden. Schick deshalb nichts, was niemand sehen soll. Ohne
        Schlüssel funktioniert alles andere ganz normal.
      </Text>
    </Screen>
  );
}
