// Erzeugt die SideStore/AltStore-Quelle (sidestore.json). Darüber zeigt SideStore neue Versionen der FitApp an.
// Aufruf: node scripts/sidestore-source.mjs <ipa> <owner/repo>
import { readFileSync, statSync } from 'node:fs';

const [ipa, repo] = process.argv.slice(2);
const cfg = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const [owner, name] = repo.split('/');
const base = `https://github.com/${repo}/releases/download/ios-app`;
const now = new Date().toISOString();

const source = {
  name: 'FitApp (privat)',
  identifier: `${cfg.ios.bundleIdentifier}.source`,
  sourceURL: `${base}/sidestore.json`,
  apps: [
    {
      name: 'FitApp',
      bundleIdentifier: cfg.ios.bundleIdentifier,
      developerName: 'privat',
      subtitle: 'Training, Laufen, Erholung',
      localizedDescription: 'Eigene Fitness-App: Gym, Laufen mit GPS und Pulsgurt, Auswertungen.',
      iconURL: `https://${owner}.github.io/${name}/icon-512.png`,
      tintColor: '4F46E5',
      versions: [
        {
          version: cfg.version,
          buildVersion: cfg.ios.buildNumber,
          date: now,
          downloadURL: `${base}/FitApp.ipa`,
          size: statSync(ipa).size,
          minOSVersion: '16.4',
        },
      ],
      appPermissions: { entitlements: ['com.apple.developer.healthkit'], privacy: {} },
    },
  ],
  news: [],
};
process.stdout.write(JSON.stringify(source, null, 2) + '\n');
