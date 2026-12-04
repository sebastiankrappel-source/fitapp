// Live-Aktivität auf dem Sperrbildschirm – nur in der iPhone-App (liveActivity.ios.ts). Im Browser passiert nichts.
export type LiveInfo = { title: string; subtitle: string; paused: boolean };
export function showLive(_info: LiveInfo) {}
export function endLive(_info?: LiveInfo) {}
