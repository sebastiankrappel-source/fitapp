import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInputProps, View } from 'react-native';

import { listen } from '@/lib/speech';
import { colors, Input, styles } from './ui';

/** Runder Mikrofon-Knopf. Gesprochener Text wird an den vorhandenen Text angehängt. */
export function MicButton({ value, onChange, size = 40 }: { value: string; onChange: (t: string) => void; size?: number }) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string>();
  const stop = useRef<() => void>(() => {});
  const base = useRef('');
  useEffect(() => () => stop.current(), []);
  const toggle = () => {
    if (on) return stop.current();
    setErr(undefined);
    base.current = value.trim();
    setOn(true);
    stop.current = listen(
      (t) => onChange((base.current ? base.current + ' ' : '') + t),
      (e) => {
        setOn(false);
        if (e) setErr(e);
      },
    );
  };
  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable
        onPress={toggle}
        accessibilityLabel={on ? 'Aufnahme stoppen' : 'Sprechen'}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: on ? colors.danger : colors.primary, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name={on ? 'stop' : 'mic'} size={size * 0.5} color="#fff" />
      </Pressable>
      {err && <Text style={[styles.muted, { fontSize: 11, color: colors.danger, maxWidth: 160 }]}>{err}</Text>}
    </View>
  );
}

/** Textfeld mit Mikrofon daneben */
export function VoiceInput({ value, onChangeText, multiline, ...rest }: TextInputProps & { value: string; onChangeText: (t: string) => void }) {
  return (
    <View style={[styles.row, { alignItems: multiline ? 'flex-start' : 'center' }]}>
      <Input value={value} onChangeText={onChangeText} multiline={multiline} {...rest} style={[{ flex: 1 }, multiline && { minHeight: 80, textAlignVertical: 'top' }, rest.style]} />
      <MicButton value={value} onChange={onChangeText} />
    </View>
  );
}
