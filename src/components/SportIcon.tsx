import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { SPORTS } from '@/lib/sports';
import type { SportType } from '@/lib/store';

/** Rundes Symbol für eine Sportart. */
export function SportIcon({ type, size = 22 }: { type: SportType; size?: number }) {
  const sport = SPORTS[type];
  return (
    <View
      style={{
        width: size * 1.9,
        height: size * 1.9,
        borderRadius: size,
        backgroundColor: sport.color + '22',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={sport.icon} size={size} color={sport.color} />
    </View>
  );
}
