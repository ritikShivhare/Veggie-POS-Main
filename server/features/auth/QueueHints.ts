// Advisory only. Missing, stale or cross-instance readings must never imply a drained queue.
const readings = new Map<string, { count: number; at: number }>();
export function recordQueue(session: string, value: unknown) {
  if (!session || typeof value !== "string" || !/^\d{1,8}$/.test(value)) return;
  readings.delete(session);
  if (readings.size >= 5000) readings.delete(readings.keys().next().value);
  readings.set(session, { count: Number(value), at: Date.now() });
}
export function queueHint(session: string) {
  const last = readings.get(session);
  return last && Date.now() - last.at < 60000 ? last.count : undefined;
}
