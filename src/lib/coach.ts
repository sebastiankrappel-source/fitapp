// Schlaf-Coach: beste Schlafenszeit für heute Abend aus Schlafbedarf, Belastung, Erholung und Plan für morgen.
import { dayStrain, formatHm, recoveryForDay, sleepNeed } from './daily';
import { addDays } from './format';
import { intakeTip } from './intake';
import { calendarItems } from './schedule';
import { AppData } from './store';

const hm = (t: number) => {
  t = ((Math.round(t) % 1440) + 1440) % 1440;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export function sleepCoach(data: AppData, date: string) {
  const need = sleepNeed(data, date);
  const reasons: string[] = [`Grundbedarf ${formatHm(need.base)}`];
  let extra = 0;
  if (need.strain > 0) reasons.push(`+${need.strain} min wegen Belastung ${dayStrain(data, date).toFixed(1).replace('.', ',')}`);
  if (need.debt > 0) reasons.push(`+${need.debt} min Schlafschuld der letzten Nächte`);
  const rec = recoveryForDay(data, date)?.score ?? null;
  if (rec !== null && rec < 34) {
    extra += 20;
    reasons.push('+20 min, weil deine Erholung heute niedrig ist');
  }
  const tomorrow = calendarItems(data, addDays(date, 1), addDays(date, 1)).filter((x) => x.kind !== 'notiz');
  if (tomorrow.length) {
    extra += 15;
    reasons.push(`+15 min, morgen steht „${tomorrow[0].title}“ an`);
  }
  const total = need.total + extra;
  const [h, m] = data.sleepSettings.wake.split(':').map(Number);
  const bedMin = h * 60 + m - total - 15;
  const tips: string[] = [];
  const it = intakeTip(data, date);
  if (it) tips.push(it);
  tips.push(`Ab ${hm(bedMin - 45)} Uhr runterfahren: Licht dimmen, Handy weg, kein schweres Essen mehr.`);
  if (dayStrain(data, date) >= 14) tips.push('Nach einem harten Tag hilft ein kühles Schlafzimmer (etwa 17 bis 19 °C) beim Durchschlafen.');
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let until = bedMin - nowMin;
  if (until < -360) until += 1440;
  return { bed: hm(bedMin), windDown: hm(bedMin - 45), total, reasons, tips, until };
}
