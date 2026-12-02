import { trackDistance } from './analysis';
import { Shoe, Workout } from './store';

/** Kilometer pro Schuh (gelaufene Strecke plus Startwert) */
export function shoeKm(shoe: Shoe, workouts: Workout[]) {
  return shoe.startKm + workouts.filter((w) => w.shoeId === shoe.id && w.finishedAt).reduce((s, w) => s + trackDistance(w.track), 0) / 1000;
}
