import { Platform } from 'react-native';

/** Über dem ganzen Bildschirm: im Browser „fixed“, in der iPhone-App „absolute“ (die Ebenen liegen dort schon ganz oben). */
export const FIXED = (Platform.OS === 'web' ? 'fixed' : 'absolute') as 'absolute';
