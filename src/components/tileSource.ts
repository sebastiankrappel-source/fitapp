import { Platform } from 'react-native';

// Kartenkacheln laden. Im Browser schickt Safari automatisch mit, von welcher Seite die Anfrage kommt.
// Die iPhone-App muss das selbst tun, sonst liefern manche Kartendienste (z. B. CARTO, OpenStreetMap)
// nur ein Platzhalterbild („API key required“) statt der Karte.
const HEADERS = { Referer: 'https://sebastiankrappel-source.github.io/fitapp/', 'User-Agent': 'FitApp/1.0 (private iPhone app)' };

export const tileSource = (uri: string) => (Platform.OS === 'web' ? { uri } : { uri, headers: HEADERS });
