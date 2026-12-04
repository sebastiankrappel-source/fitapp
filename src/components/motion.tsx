import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

/**
 * Kurze, ruhige Animationen (CSS im Browser). Alle unter einer halben Sekunde,
 * und bei „Bewegung reduzieren“ im iPhone abgeschaltet (siehe theme.ts).
 */
const k = (frames: Record<string, Record<string, string | number>>) => [frames] as unknown as string;

export const anim = StyleSheet.create({
  /** neue Seite: schiebt sich leicht von rechts herein */
  pageIn: {
    animationKeyframes: k({ '0%': { opacity: 0, transform: 'translateX(28px)' }, '100%': { opacity: 1, transform: 'none' } }),
    animationDuration: '260ms',
    animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    // nach der Animation keine Verschiebung behalten (sonst rutschen feste Overlays mit)
    animationFillMode: 'backwards',
  } as object,
  /** Tab gewechselt: leicht von unten einblenden */
  fadeUp: {
    animationKeyframes: k({ '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } }),
    animationDuration: '240ms',
    animationTimingFunction: 'ease-out',
    animationFillMode: 'backwards',
  } as object,
  /** Blatt von unten, mit kleinem Federn am Ende */
  sheetUp: {
    animationKeyframes: k({ '0%': { transform: 'translateY(100%)' }, '70%': { transform: 'translateY(-1.5%)' }, '100%': { transform: 'translateY(0%)' } }),
    animationDuration: '340ms',
    animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    animationFillMode: 'both',
  } as object,
  fadeIn: {
    animationKeyframes: k({ '0%': { opacity: 0 }, '100%': { opacity: 1 } }),
    animationDuration: '200ms',
    animationFillMode: 'both',
  } as object,
  /** Hinweis unten */
  toastIn: {
    animationKeyframes: k({ '0%': { opacity: 0, transform: 'translateY(24px) scale(0.96)' }, '100%': { opacity: 1, transform: 'translateY(0px) scale(1)' } }),
    animationDuration: '260ms',
    animationTimingFunction: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)',
    animationFillMode: 'both',
  } as object,
  /** Abzeichen/Erfolg: springt auf */
  pop: {
    animationKeyframes: k({ '0%': { opacity: 0, transform: 'scale(0.5)' }, '60%': { opacity: 1, transform: 'scale(1.08)' }, '100%': { opacity: 1, transform: 'scale(1)' } }),
    animationDuration: '420ms',
    animationTimingFunction: 'ease-out',
    animationFillMode: 'both',
  } as object,
  /** Lade-Platzhalter: sanftes Schimmern */
  shimmer: {
    animationKeyframes: k({ '0%': { opacity: 0.45 }, '50%': { opacity: 0.9 }, '100%': { opacity: 0.45 } }),
    animationDuration: '1.3s',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-in-out',
  } as object,
  /** Konfetti fällt und dreht sich */
  confetti: {
    animationKeyframes: k({ '0%': { transform: 'translateY(-12vh) rotate(0deg)', opacity: 1 }, '85%': { opacity: 1 }, '100%': { transform: 'translateY(105vh) rotate(720deg)', opacity: 0 } }),
    animationTimingFunction: 'cubic-bezier(0.3, 0.2, 0.6, 1)',
    animationFillMode: 'both',
  } as object,
});

/** Übergang für Kleinigkeiten (Eindrücken von Knöpfen, Farben) */
export const tap = (pressed: boolean, scale = 0.97) =>
  ({
    transform: [{ scale: pressed ? scale : 1 }],
    transitionProperty: 'transform, opacity, background-color',
    transitionDuration: '140ms',
    transitionTimingFunction: 'ease-out',
  }) as object;

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Zahl zählt beim Öffnen von 0 (bzw. vom alten Wert) zum neuen Wert hoch. */
export function useCountUp(target: number, ms = 650) {
  const [v, setV] = useState(reduced() ? target : 0);
  const from = useRef(reduced() ? target : 0);
  useEffect(() => {
    if (!Number.isFinite(target)) return setV(target);
    if (reduced() || typeof requestAnimationFrame === 'undefined') {
      from.current = target;
      return setV(target);
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      const cur = a + (target - a) * e;
      setV(cur);
      from.current = cur;
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Zahl, die beim Öffnen hochzählt (z. B. „78 %“ im Erholungs-Kreis) */
export function CountText({ value, decimals = 0, suffix = '', style }: { value: number; decimals?: number; suffix?: string; style?: object }) {
  const v = useCountUp(value);
  const text = v.toFixed(decimals).replace('.', ',');
  return <Text style={style}>{text}{suffix}</Text>;
}
