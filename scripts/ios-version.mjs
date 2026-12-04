// Bereitet app.json für den iPhone-Bau vor: Version und Build-Nummer, damit SideStore Updates erkennt: 1.0.<Lauf>
import { readFileSync, writeFileSync } from 'node:fs';

const run = process.argv[2] ?? '1';
const cfg = JSON.parse(readFileSync('app.json', 'utf8'));
cfg.expo.version = `1.0.${run}`;
cfg.expo.ios.buildNumber = String(run);
// Der Unterordner /fitapp gilt nur für die Web-App (GitHub Pages). In der iPhone-App würde er mit dem
// Programmnamen „FitApp“ kollidieren (macOS unterscheidet keine Groß-/Kleinschreibung).
if (cfg.expo.experiments) delete cfg.expo.experiments.baseUrl;
writeFileSync('app.json', JSON.stringify(cfg, null, 2) + '\n');
console.log(`Version ${cfg.expo.version}`);
