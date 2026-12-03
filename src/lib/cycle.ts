// Zyklus: Phase, Tag und Vorhersage aus den eingetragenen Startdaten der Periode.
import { addDays, dateKey, parseKey } from './format';
import { AppData } from './store';

const days = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86400000);

export function cycleInfo(data: AppData, date = dateKey()) {
  const starts = data.cycle.starts.filter((s) => s <= date).sort();
  if (!starts.length) return null;
  const all = data.cycle.starts.slice().sort();
  const gaps = all.slice(1).map((s, i) => days(all[i], s)).filter((g) => g >= 18 && g <= 45).slice(-6);
  const length = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : data.cycle.length;
  const last = starts[starts.length - 1];
  const day = days(last, date) + 1;
  const ovu = length - 14;
  const phase =
    day <= 5 ? { name: 'Periode', tip: 'Viele fühlen sich jetzt schlapper. Locker bewegen hilft oft gegen Krämpfe, Intensität nach Gefühl.', color: '#E5484D' }
    : day < ovu - 1 ? { name: 'Follikelphase', tip: 'Energie steigt meist an. Gute Zeit für harte Einheiten und schwere Kraftsätze.', color: '#4CB782' }
    : day <= ovu + 1 ? { name: 'Eisprung', tip: 'Oft Leistungshoch. Beim Aufwärmen gründlich sein, die Bänder sind etwas lockerer.', color: '#F59E0B' }
    : day <= length ? { name: 'Lutealphase', tip: 'Körpertemperatur und Ruhepuls sind etwas höher, die Erholung oft geringer. Mehr Ausdauer locker, genug essen und trinken.', color: '#8B5CF6' }
    : { name: 'Periode erwartet', tip: 'Deine Periode wäre laut Schnitt fällig.', color: '#E5484D' };
  return { day, length, phase, next: addDays(last, length), last, averaged: gaps.length };
}
