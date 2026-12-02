import * as Location from 'expo-location';

export type Fix = { lat: number; lon: number; alt?: number; acc?: number };

/** Startet die GPS-Aufzeichnung. Gibt eine Funktion zum Stoppen zurück. */
export async function watchLocation(onFix: (f: Fix) => void, onError: (msg: string) => void) {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      onError('Kein Zugriff auf den Standort. Bitte in den Einstellungen erlauben.');
      return () => {};
    }
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (loc) =>
        onFix({
          lat: loc.coords.latitude,
          lon: loc.coords.longitude,
          alt: loc.coords.altitude ?? undefined,
          acc: loc.coords.accuracy ?? undefined,
        }),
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
    onFix({ lat: center.lat + dLat, lon: center.lon + dLon, acc: 5 });
  }, 1000);
  return () => clearInterval(id);
}

export function permissionHelp() {
  return 'Kein Zugriff auf den Standort. Bitte in den Einstellungen erlauben.';
}
