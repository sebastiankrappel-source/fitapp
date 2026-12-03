import { useEffect, useState } from 'react';
import { Image, StyleProp, Text, View, ViewStyle } from 'react-native';

import { exerciseImages, findExercise } from '@/lib/exerciseLibrary';
import { colors } from './ui';

/** Animation der Übung: Start- und Endbild blenden im Wechsel ineinander. */
export function ExerciseAnimation({ name, style, label = true }: { name: string; style?: StyleProp<ViewStyle>; label?: boolean }) {
  const ex = findExercise(name);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setFrame((f) => 1 - f), 1700);
    return () => clearInterval(t);
  }, []);

  if (!ex) {
    return (
      <View style={[{ aspectRatio: 3 / 2, backgroundColor: colors.seg, alignItems: 'center', justifyContent: 'center' }, style]}>
        <Text style={{ color: colors.muted }}>Eigene Übung – kein Bild</Text>
      </View>
    );
  }

  return (
    <View style={[{ aspectRatio: 3 / 2, backgroundColor: '#fff', overflow: 'hidden' }, style]}>
      {exerciseImages(ex).map((uri, i) => (
        <Image
          key={uri}
          source={{ uri }}
          resizeMode="cover"
          style={{
            position: 'absolute',
            width: '100%',
            height: '100%',
            // unteres Bild bleibt stehen, das obere blendet ein und aus: kein Aufblitzen dazwischen
            opacity: i === 0 ? 1 : frame,
            // weiches Überblenden im Browser
            transitionProperty: 'opacity',
            transitionDuration: '900ms',
            transitionTimingFunction: 'ease-in-out',
            willChange: 'opacity',
          } as object}
        />
      ))}
      {label && (
        <Text
          style={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            backgroundColor: 'rgba(0,0,0,0.6)',
            color: '#fff',
            fontSize: 11,
            fontWeight: '600',
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 999,
            overflow: 'hidden',
          }}
        >
          Start ↔ Ende
        </Text>
      )}
    </View>
  );
}

/** Kleines Vorschaubild (Startposition) für Listen. */
export function ExerciseThumb({ name, size = 56 }: { name: string; size?: number }) {
  const ex = findExercise(name);
  const box = { width: size * 1.3, height: size, borderRadius: 10, backgroundColor: colors.seg };
  if (!ex) {
    return (
      <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ color: colors.muted, fontSize: 18, fontWeight: '700' }}>{name.slice(0, 1)}</Text>
      </View>
    );
  }
  return <Image source={{ uri: exerciseImages(ex)[0] }} style={box} resizeMode="cover" />;
}
