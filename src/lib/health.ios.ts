// Apple Health in der installierten iPhone-App: Werte direkt lesen und eigene Trainings eintragen.
// Die Zusammenfassung pro Tag übernimmt healthCollector (dieselbe Logik wie beim Datei-Import der Web-App).
import {
  isHealthDataAvailable,
  queryCategorySamples,
  queryQuantitySamples,
  requestAuthorization,
  saveWorkoutSample,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { HealthResult, healthCollector } from './healthImport';
import type { SportType, Workout } from './store';

const READ = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKQuantityTypeIdentifierBodyMass',
  'HKCategoryTypeIdentifierSleepAnalysis',
  'HKCategoryTypeIdentifierMenstrualFlow',
] as const;
const WRITE = ['HKWorkoutTypeIdentifier', 'HKQuantityTypeIdentifierActiveEnergyBurned', 'HKQuantityTypeIdentifierDistanceWalkingRunning', 'HKQuantityTypeIdentifierDistanceCycling'] as const;

export const healthAvailable = () => {
  try {
    return isHealthDataAvailable();
  } catch {
    return false;
  }
};

// Eingeschaltet, sobald Hannah einmal „Mit Apple Health verbinden“ getippt hat
const FLAG = 'fitapp-health-on';
export const healthEnabled = async () => (await AsyncStorage.getItem(FLAG).catch(() => null)) === '1';
export const setHealthEnabled = (on: boolean) => (on ? AsyncStorage.setItem(FLAG, '1') : AsyncStorage.removeItem(FLAG)).catch(() => {});

let asked: Promise<boolean> | null = null;
const authorize = () => (asked ??= requestAuthorization({ toRead: READ, toShare: WRITE }).catch(() => ((asked = null), false)));

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const SLEEP = ['InBed', 'Asleep', 'Awake', 'Core', 'Deep', 'REM'];

/** Werte der letzten `days` Tage aus Apple Health lesen. */
export async function readHealth(days: number): Promise<HealthResult> {
  await authorize();
  const filter = { date: { startDate: new Date(Date.now() - days * 86400000), endDate: new Date() } };
  const opts = { limit: 0, filter };
  const c = healthCollector();
  const src = (s: { sourceRevision?: { source?: { name?: string } } }) => s.sourceRevision?.source?.name ?? '?';
  const [steps, rhr, hrv, mass, sleep, flow] = await Promise.all([
    queryQuantitySamples('HKQuantityTypeIdentifierStepCount', { ...opts, unit: 'count' }).catch(() => []),
    queryQuantitySamples('HKQuantityTypeIdentifierRestingHeartRate', { ...opts, unit: 'count/min' }).catch(() => []),
    queryQuantitySamples('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', { ...opts, unit: 'ms' }).catch(() => []),
    queryQuantitySamples('HKQuantityTypeIdentifierBodyMass', { ...opts, unit: 'kg' }).catch(() => []),
    queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', opts).catch(() => []),
    queryCategorySamples('HKCategoryTypeIdentifierMenstrualFlow', opts).catch(() => []),
  ]);
  for (const s of steps) c.step(key(s.startDate), src(s), s.quantity);
  for (const s of rhr) c.rhr(key(s.startDate), s.quantity);
  for (const s of hrv) c.hrv(key(s.startDate), s.quantity);
  for (const s of mass) c.weight(key(s.startDate), s.quantity);
  for (const s of sleep) c.sleep(s.startDate, s.endDate, SLEEP[Number(s.value)] ?? 'Asleep', src(s));
  for (const s of flow) if (Number(s.value) !== 5 /* keine Blutung */) c.period(key(s.startDate));
  return c.result();
}

/** Sportart der App → Trainingsart in Apple Health */
const ACTIVITY: Record<SportType, WorkoutActivityType> = {
  run: WorkoutActivityType.running,
  ride: WorkoutActivityType.cycling,
  strength: WorkoutActivityType.traditionalStrengthTraining,
  trailrun: WorkoutActivityType.running,
  walk: WorkoutActivityType.walking,
  nordicwalk: WorkoutActivityType.walking,
  hike: WorkoutActivityType.hiking,
  roadbike: WorkoutActivityType.cycling,
  mtb: WorkoutActivityType.cycling,
  inline: WorkoutActivityType.skatingSports,
  golf: WorkoutActivityType.golf,
  horse: WorkoutActivityType.equestrianSports,
  swim: WorkoutActivityType.swimming,
  openwater: WorkoutActivityType.swimming,
  sup: WorkoutActivityType.paddleSports,
  kayak: WorkoutActivityType.paddleSports,
  xcski: WorkoutActivityType.crossCountrySkiing,
  ski: WorkoutActivityType.downhillSkiing,
  snowboard: WorkoutActivityType.snowboarding,
  treadmill: WorkoutActivityType.running,
  spinning: WorkoutActivityType.cycling,
  rowing: WorkoutActivityType.rowing,
  elliptical: WorkoutActivityType.elliptical,
  stairs: WorkoutActivityType.stairClimbing,
  hiit: WorkoutActivityType.highIntensityIntervalTraining,
  functional: WorkoutActivityType.functionalStrengthTraining,
  circuit: WorkoutActivityType.crossTraining,
  jumprope: WorkoutActivityType.jumpRope,
  yoga: WorkoutActivityType.yoga,
  pilates: WorkoutActivityType.pilates,
  mobility: WorkoutActivityType.flexibility,
  dance: WorkoutActivityType.dance,
  climbing: WorkoutActivityType.climbing,
  tennis: WorkoutActivityType.tennis,
  badminton: WorkoutActivityType.badminton,
  squash: WorkoutActivityType.squash,
  tabletennis: WorkoutActivityType.tableTennis,
  soccer: WorkoutActivityType.soccer,
  basketball: WorkoutActivityType.basketball,
  volleyball: WorkoutActivityType.volleyball,
  handball: WorkoutActivityType.handball,
  boxing: WorkoutActivityType.boxing,
  martial: WorkoutActivityType.martialArts,
  other: WorkoutActivityType.other,
};

/** Fertiges Training in Apple Health eintragen (Art, Dauer, Kalorien, Strecke). Fehler werden still ignoriert. */
export async function saveWorkoutToHealth(w: Workout, kcal: number, meters: number) {
  if (!w.finishedAt || !healthAvailable() || !(await healthEnabled())) return;
  try {
    await authorize();
    const type = ACTIVITY[w.type] ?? WorkoutActivityType.other;
    const start = new Date(w.startedAt);
    const end = new Date(w.finishedAt);
    const cycling = type === WorkoutActivityType.cycling;
    const quantities = [
      ...(kcal > 0 ? [{ quantityType: 'HKQuantityTypeIdentifierActiveEnergyBurned' as const, quantity: kcal, unit: 'kcal', startDate: start, endDate: end }] : []),
      ...(meters > 0
        ? [{ quantityType: (cycling ? 'HKQuantityTypeIdentifierDistanceCycling' : 'HKQuantityTypeIdentifierDistanceWalkingRunning') as 'HKQuantityTypeIdentifierDistanceCycling', quantity: meters, unit: 'm', startDate: start, endDate: end }]
        : []),
    ];
    await saveWorkoutSample(type, quantities, start, end, { ...(kcal > 0 ? { energyBurned: kcal } : {}), ...(meters > 0 ? { distance: meters } : {}) }, { HKExternalUUID: w.id });
  } catch {
    // Health nicht erlaubt oder nicht verfügbar – kein Problem
  }
}
