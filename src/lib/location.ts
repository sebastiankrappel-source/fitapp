// GPS in der installierten iPhone-App.
// Während eines Trainings läuft die Aufzeichnung als Hintergrund-Aufgabe weiter, auch bei gesperrtem Bildschirm
// (oben links erscheint dann der blaue Standort-Hinweis). Die Browser-Version steht in location.web.ts.

import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export type Fix = { lat: number; lon: number; alt?: number; acc?: number };

const TASK = 'fitapp-gps';
let listener: ((f: Fix) => void) | null = null;

const toFix = (loc: Location.LocationObject): Fix => ({
  lat: loc.coords.latitude,
  lon: loc.coords.longitude,
  alt: loc.coords.altitude ?? undefined,
  acc: loc.coords.accuracy ?? undefined,
});

// Muss beim Laden der App feststehen, damit iOS die Punkte auch im Hintergrund zustellen kann
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations) return;
  for (const loc of data.locations) listener?.(toFix(loc));
});

export function permissionHelp() {
  return 'Kein Zugriff auf den Standort. Erlaube ihn unter Einstellungen → FitApp → Standort → „Beim Verwenden der App“ und „Genauer Standort“.';
}

/**
 * Startet die GPS-Aufzeichnung. Gibt eine Funktion zum Stoppen zurück.
 * background = true: läuft bei gesperrtem Bildschirm weiter (für die Trainings-Aufzeichnung).
 */
export async function watchLocation(onFix: (f: Fix) => void, onError: (msg: string) => void, background = false) {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      onError(permissionHelp());
      return () => {};
    }
    if (background) {
      listener = onFix;
      if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK);
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        activityType: Location.ActivityType.Fitness,
        distanceInterval: 0,
        timeInterval: 1000,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
      });
      return () => {
        if (listener === onFix) listener = null;
        Location.stopLocationUpdatesAsync(TASK).catch(() => {});
      };
    }
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (loc) => onFix(toFix(loc)),
    );
    return () => sub.remove();
  } catch (e) {
    onError(`GPS nicht verfügbar: ${e instanceof Error ? e.message : String(e)}`);
    return () => {};
  }
}

/** Testmodus: simuliert eine Runde im Park mit der angegebenen Geschwindigkeit (m/s). */
export function watchDemoLocation(onFix: (f: Fix) => void, speed: number) {
  const center = { lat: 52.5145, lon: 13.3501 };
  const radius = 450; // Meter
  let angle = 0;
  const id = setInterval(() => {
    angle += (speed * (0.85 + Math.random() * 0.3)) / radius;
    const dLat = ((radius * Math.cos(angle)) / 6371000) * (180 / Math.PI);
    const dLon = ((radius * Math.sin(angle) * 1.4) / (6371000 * Math.cos((center.lat * Math.PI) / 180))) * (180 / Math.PI);
    onFix({ lat: center.lat + dLat, lon: center.lon + dLon, alt: 40 + 12 * Math.sin(angle * 2), acc: 5 });
  }, 1000);
  return () => clearInterval(id);
}
