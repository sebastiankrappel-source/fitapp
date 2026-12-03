// Spracheingabe über die Spracherkennung des Browsers (Safari auf dem iPhone: kostenlos, läuft über Apple).
import { Platform } from 'react-native';

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function ctor(): (new () => Rec) | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechAvailable = () => ctor() !== null;

/**
 * Startet die Erkennung. onText bekommt den bisher erkannten Text (wächst beim Sprechen),
 * onEnd wird am Schluss aufgerufen. Rückgabe: Funktion zum Stoppen.
 */
export function listen(onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void) {
  const C = ctor();
  if (!C) {
    onEnd('Spracheingabe geht in diesem Browser nicht. Tipp: das Mikrofon auf der iPhone-Tastatur benutzen.');
    return () => {};
  }
  const rec = new C();
  rec.lang = 'de-DE';
  rec.continuous = true;
  rec.interimResults = true;
  let finalText = '';
  let err: string | undefined;
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += (finalText ? ' ' : '') + r[0].transcript.trim();
      else interim += r[0].transcript;
    }
    onText((finalText + (interim ? ' ' + interim : '')).trim(), !interim);
  };
  rec.onerror = (e) => {
    err = e.error === 'not-allowed' ? 'Bitte erlaube den Zugriff aufs Mikrofon.' : e.error === 'no-speech' ? undefined : 'Spracheingabe abgebrochen.';
  };
  rec.onend = () => onEnd(err);
  try {
    rec.start();
  } catch {
    onEnd('Spracheingabe konnte nicht starten.');
  }
  return () => rec.stop();
}
