# FitApp

Private Fitness-App: Krafttraining, Laufen/Radfahren mit GPS und Puls, später Erholung.
Alle Trainingsdaten bleiben auf dem Gerät (kein Konto, keine Cloud).

- Starten am PC: `npm install`, dann `npx expo start --web` und `http://localhost:8081/fitapp` öffnen
- Web-App bauen: `npm run build:web` (Ergebnis in `dist/`, wird auf GitHub Pages veröffentlicht)

## Quellen und Lizenzen
- Übungsbilder: [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), gemeinfrei (Unlicense). Die Bilder werden von dort geladen.
- Übungsanleitungen und alle Texte der App sind selbst geschrieben.
- Geräte- und Dateiformat-Namen (z. B. Garmin FIT, GPX) werden nur genannt, um die Kompatibilität zu beschreiben.
- Karten: © OpenStreetMap-Mitwirkende (ODbL). Luftbild: © Esri, Maxar, Earthstar Geographics.
- Wetter und Geländehöhen: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), Höhenmodell Copernicus DEM.
- Formeln: VO2max und Wettkampfprognose nach den veröffentlichten Formeln von J. Daniels, Steigungsfaktor nach Minetti (2002), Belastung nach Banister (TRIMP). Alles selbst umgesetzt.
