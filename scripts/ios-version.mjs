// Setzt Version und Build-Nummer der iPhone-App, damit SideStore Updates erkennt: 1.0.<Lauf>
import { readFileSync, writeFileSync } from 'node:fs';

const run = process.argv[2] ?? '1';
const cfg = JSON.parse(readFileSync('app.json', 'utf8'));
cfg.expo.version = `1.0.${run}`;
cfg.expo.ios.buildNumber = String(run);
writeFileSync('app.json', JSON.stringify(cfg, null, 2) + '\n');
console.log(`Version ${cfg.expo.version}`);
