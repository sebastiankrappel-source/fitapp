// Sprachausgabe in der installierten iPhone-App. Läuft auch bei gesperrtem Bildschirm
// und macht Musik/Podcasts während der Ansage kurz leiser.
import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

let ready: Promise<void> | null = null;

export function say(text: string) {
  ready ??= setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'duckOthers' }).catch(() => {});
  ready.then(() => Speech.speak(text, { language: 'de-DE', rate: 1.0 }));
}
