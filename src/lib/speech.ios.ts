// Spracheingabe in der iPhone-App: Spracherkennung von Apple (kostenlos, gleiche Funktion wie speech.ts im Browser).
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

export const speechAvailable = () => {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
};

/**
 * Startet die Erkennung. onText bekommt den bisher erkannten Text (wächst beim Sprechen),
 * onEnd wird am Schluss aufgerufen. Rückgabe: Funktion zum Stoppen.
 */
export function listen(onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void) {
  let finalText = '';
  let err: string | undefined;
  let stopped = false;
  let ended = false;
  const subs: { remove: () => void }[] = [];
  const finish = () => {
    if (ended) return;
    ended = true;
    subs.forEach((s) => s.remove());
    onEnd(err);
  };

  subs.push(
    ExpoSpeechRecognitionModule.addListener('result', (e) => {
      const t = (e.results[0]?.transcript ?? '').trim();
      if (e.isFinal) {
        if (t) finalText += (finalText ? ' ' : '') + t;
        onText(finalText, true);
      } else onText((finalText + (t ? ' ' + t : '')).trim(), false);
    }),
    ExpoSpeechRecognitionModule.addListener('error', (e) => {
      err =
        e.error === 'not-allowed'
          ? 'Bitte erlaube Mikrofon und Spracherkennung (Einstellungen › FitApp).'
          : e.error === 'no-speech' || e.error === 'aborted'
            ? undefined
            : 'Spracheingabe abgebrochen.';
    }),
    ExpoSpeechRecognitionModule.addListener('end', finish),
  );

  (async () => {
    try {
      const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!p.granted) {
        err = 'Bitte erlaube Mikrofon und Spracherkennung (Einstellungen › FitApp).';
        return finish();
      }
      if (stopped) return finish();
      ExpoSpeechRecognitionModule.start({ lang: 'de-DE', interimResults: true, continuous: true, addsPunctuation: true });
    } catch {
      err = 'Spracheingabe konnte nicht starten.';
      finish();
    }
  })();

  return () => {
    stopped = true;
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      finish();
    }
  };
}
