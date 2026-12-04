// GPS im Browser (iPhone, Android, PC) direkt über die Geolocation-Schnittstelle.

export type Fix = { lat: number; lon: number; alt?: number; acc?: number };

const isIos = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** Verständliche Meldung, wenn der Standort nicht erlaubt ist. */
export function permissionHelp() {
  return isIos()
    ? 'Standort ist gesperrt. Erlaube ihn unter Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → (Safari-Websites, Chrome oder Bluefy) → „Beim Verwenden“ mit „Genauer Standort“. Danach die Seite neu laden.'
    : 'Standort ist gesperrt. Erlaube ihn über das Schloss-Symbol links neben der Adresse und lade die Seite neu.';
}

/** Startet die GPS-Aufzeichnung. Gibt eine Funktion zum Stoppen zurück. */
export async function watchLocation(onFix: (f: Fix) => void, onError: (msg: string) => void, _background = false) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onError('Dieses Gerät kann keinen Standort liefern.');
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (pos) =>
      onFix({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        alt: pos.coords.altitude ?? undefined,
        acc: pos.coords.accuracy ?? undefined,
      }),
    (err) => {
      if (err.code === err.PERMISSION_DENIED) onError(permissionHelp());
      // Zeitüberschreitung / kein Signal: weiter warten, watchPosition versucht es von selbst erneut
      else onError('searching');
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
  );
  return () => navigator.geolocation.clearWatch(id);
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
