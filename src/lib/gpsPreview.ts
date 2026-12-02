import { useEffect, useState } from 'react';

import { Fix, watchDemoLocation, watchLocation } from './location';

export type PreviewState = 'searching' | 'weak' | 'ok' | string;

/** GPS schon vor dem Start beobachten (für Karte und „GPS bereit“), ohne etwas aufzuzeichnen. */
export function useGpsPreview(enabled: boolean, demo: boolean) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [state, setState] = useState<PreviewState>('searching');

  useEffect(() => {
    if (!enabled) return;
    const onFix = (f: Fix) => {
      setFix(f);
      setState(f.acc !== undefined && f.acc > 40 ? 'weak' : 'ok');
    };
    let stop = () => {};
    let cancelled = false;
    if (demo) stop = watchDemoLocation(onFix, 0.01);
    else
      watchLocation(onFix, setState).then((s) => {
        if (cancelled) s();
        else stop = s;
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled, demo]);

  return { fix, state };
}

/** Text und Farbe für den GPS-Status */
export function gpsLabel(state: string, acc: number | null | undefined) {
  if (state === 'ok') return { text: `GPS bereit${acc ? ` (±${Math.round(acc)} m)` : ''}`, tone: 'ok' as const };
  if (state === 'weak')
    return { text: `GPS noch ungenau (±${Math.round(acc ?? 0)} m). Draußen mit freiem Himmel wird es meist in 1–2 Minuten besser.`, tone: 'warn' as const };
  if (state === 'searching' || state === 'off') return { text: 'GPS wird gesucht …', tone: 'warn' as const };
  return { text: state, tone: 'error' as const };
}
