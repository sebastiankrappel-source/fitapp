import { Platform } from 'react-native';

// Farben für Hell und Dunkel. Im Browser werden sie als CSS-Variablen gesetzt,
// dadurch wechselt die ganze App sofort die Farben, ohne dass jede Seite neu gebaut werden muss.

export type ThemeMode = 'auto' | 'hell' | 'dunkel';

const LIGHT = {
  bg: '#F4F5F8',
  card: '#FFFFFF',
  text: '#14161B',
  muted: '#5D6370',
  border: '#E3E5EA',
  primary: '#4F46E5',
  primarySoft: '#ECEBFF',
  primaryText: '#3B32C4',
  onPrimary: '#FFFFFF',
  success: '#15803D',
  successSoft: '#E5F6EA',
  danger: '#DC2626',
  dangerSoft: '#FDE8E8',
  seg: '#E9EBEF',
  segOn: '#FFFFFF',
  hi: '#D93A3F',
  hi2: '#F2A3A6',
  hi2Soft: '#FBE3E4',
  ok: '#4CB782',
  base: '#D6D9E0',
  heart: '#E5484D',
  protein: '#E11D48',
  carbs: '#F59E0B',
  fat: '#8B5CF6',
  sleep: '#6D5BD0',
  sleepSoft: '#F1EFFF',
  strain: '#1C7ED6',
  strainSoft: '#D0EBFF',
  warn: '#D97706',
  warnSoft: '#FFF4E0',
};

const DARK: typeof LIGHT = {
  bg: '#0F1115',
  card: '#1A1D23',
  text: '#F2F3F5',
  muted: '#A3A9B4',
  border: '#2B2F37',
  primary: '#8C86FF',
  primarySoft: '#272A4D',
  primaryText: '#C9C6FF',
  onPrimary: '#0F1115',
  success: '#4ADE80',
  successSoft: '#163323',
  danger: '#F87171',
  dangerSoft: '#3A1F22',
  seg: '#23262D',
  segOn: '#3A3F49',
  hi: '#E5484D',
  hi2: '#9C5A60',
  hi2Soft: '#3A2629',
  ok: '#2F8F62',
  base: '#3A3F48',
  heart: '#FF6B6E',
  protein: '#FB7185',
  carbs: '#FBBF24',
  fat: '#A78BFA',
  sleep: '#A397FF',
  sleepSoft: '#29254A',
  strain: '#4DABF7',
  strainSoft: '#1B3A55',
  warn: '#FBBF24',
  warnSoft: '#3A2E14',
};

export type ColorName = keyof typeof LIGHT;

const isWeb = Platform.OS === 'web';

/** Farbwerte für Styles: im Browser „var(--c-…)“, sonst die hellen Farben. */
export const colors = Object.fromEntries(
  Object.entries(LIGHT).map(([k, v]) => [k, isWeb ? `var(--c-${k})` : v]),
) as Record<ColorName, string>;

const vars = (p: typeof LIGHT) =>
  Object.entries(p)
    .map(([k, v]) => `--c-${k}:${v};`)
    .join('');

// CSS einmal einfügen: „auto“ folgt dem System, „hell“/„dunkel“ überschreiben es.
if (isWeb && typeof document !== 'undefined' && !document.getElementById('fitapp-theme')) {
  const style = document.createElement('style');
  style.id = 'fitapp-theme';
  style.textContent = `
:root{${vars(LIGHT)}color-scheme:light;}
@media (prefers-color-scheme: dark){:root:not([data-theme="hell"]){${vars(DARK)}color-scheme:dark;}}
:root[data-theme="dunkel"]{${vars(DARK)}color-scheme:dark;}
body{background:${'var(--c-bg)'};-webkit-tap-highlight-color:transparent;overscroll-behavior-y:none;}
@media (prefers-reduced-motion: reduce){*{animation-duration:1ms!important;animation-delay:0ms!important;transition-duration:1ms!important;}}`;
  document.head.appendChild(style);
}

/** Darstellung umschalten (wird aus den gespeicherten Einstellungen aufgerufen). */
export function applyTheme(mode: ThemeMode) {
  if (!isWeb || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--c-bg').trim());
}
