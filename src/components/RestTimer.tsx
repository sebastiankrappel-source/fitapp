import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { formatDuration } from '@/lib/format';
import { Button, colors, styles } from './ui';

/** Kurzer Ton + Ansage, wenn die Pause vorbei ist (im Browser). */
function signalEnd() {
  if (Platform.OS !== 'web') return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {}
  try {
    const u = new SpeechSynthesisUtterance('Pause vorbei. Nächster Satz.');
    u.lang = 'de-DE';
    window.speechSynthesis.speak(u);
  } catch {}
}

/** Pausen-Timer zwischen den Sätzen. endsAt = Zeitpunkt (ms), an dem die Pause endet. */
export function RestTimer({ endsAt, onChange }: { endsAt: number | null; onChange: (endsAt: number | null) => void }) {
  const [now, setNow] = useState(Date.now());
  const signaled = useRef<number | null>(null);

  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endsAt]);

  const left = endsAt ? Math.ceil((endsAt - now) / 1000) : 0;

  useEffect(() => {
    if (!endsAt || left > 0 || signaled.current === endsAt) return;
    signaled.current = endsAt;
    signalEnd();
    const t = setTimeout(() => onChange(null), 4000);
    return () => clearTimeout(t);
  }, [endsAt, left, onChange]);

  if (!endsAt) return null;
  const over = left <= 0;

  return (
    <View
      style={[
        styles.row,
        {
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 16,
          padding: 12,
          borderRadius: 16,
          backgroundColor: over ? colors.success : colors.text,
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 10,
          elevation: 6,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#fff', fontSize: 12 }}>{over ? 'Los geht’s!' : 'Pause'}</Text>
        <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
          {over ? 'Nächster Satz' : formatDuration(left)}
        </Text>
      </View>
      {!over && (
        <>
          <Button title="−15" small variant="secondary" onPress={() => onChange(endsAt - 15000)} />
          <Button title="+15" small variant="secondary" onPress={() => onChange(endsAt + 15000)} />
        </>
      )}
      <Button title={over ? 'OK' : 'Überspringen'} small onPress={() => onChange(null)} />
    </View>
  );
}
