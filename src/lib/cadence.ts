// Handy-Version folgt mit der installierten App. Im Browser: cadence.web.ts
export async function requestMotionPermission() {
  return false;
}
export function watchCadence(_onSpm: (spm: number) => void, _demo = false): () => void {
  return () => {};
}
