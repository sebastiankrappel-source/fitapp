// Live-Aktivität: Zeit, Strecke, Tempo und Puls auf dem Sperrbildschirm und in der Dynamic Island,
// solange ein Training läuft. Die App aktualisiert sie selbst (ohne Push-Nachrichten).
import * as LiveActivity from 'expo-live-activity';

export type LiveInfo = { title: string; subtitle: string; paused: boolean };

let id: string | undefined;
let last = '';

const config: LiveActivity.LiveActivityConfig = {
  backgroundColor: '18181B',
  titleColor: 'FFFFFF',
  subtitleColor: 'F97316',
  deepLinkUrl: '/record',
};

export function showLive(info: LiveInfo) {
  const state = { title: info.paused ? `Pause · ${info.title}` : info.title, subtitle: info.subtitle };
  const key = state.title + state.subtitle;
  if (key === last) return;
  last = key;
  try {
    if (!id) id = LiveActivity.startActivity(state, config) ?? undefined;
    else LiveActivity.updateActivity(id, state);
  } catch {
    // Live-Aktivitäten ausgeschaltet oder nicht unterstützt – egal
  }
}

export function endLive(info?: LiveInfo) {
  if (!id) return;
  try {
    LiveActivity.stopActivity(id, { title: info ? `Fertig · ${info.title}` : 'Training beendet', subtitle: info?.subtitle });
  } catch {}
  id = undefined;
  last = '';
}
