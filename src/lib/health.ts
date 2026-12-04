// Apple Health direkt lesen und Trainings eintragen – nur in der installierten iPhone-App (health.ios.ts).
// In der Web-App gibt es dafür den Datei-Import (healthImport.ts).
import type { HealthResult } from './healthImport';
import type { Workout } from './store';

export const healthAvailable = () => false;
export const healthEnabled = async () => false;
export const setHealthEnabled = async (_on: boolean) => {};
export async function readHealth(_days: number): Promise<HealthResult> {
  throw new Error('Apple Health geht nur in der iPhone-App.');
}
export async function saveWorkoutToHealth(_w: Workout, _kcal: number, _meters: number) {}
