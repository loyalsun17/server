/** Must match security-bot heartbeat interval (10s). */
export const BOT_HEARTBEAT_INTERVAL_MS = 10_000;

/** Offline after ~4 missed heartbeats (+ buffer). Keep in sync with backend targetPresence.js */
export const TARGET_ONLINE_THRESHOLD_MS = BOT_HEARTBEAT_INTERVAL_MS * 4 + 5_000;

export function isTargetOnline(
  lastSeenAt: string | null | undefined,
  nowMs: number = Date.now(),
  thresholdMs: number = TARGET_ONLINE_THRESHOLD_MS,
  presenceStatus?: string | null
) {
  // Prefer server presence (same source Telegram notifications use).
  const presence = String(presenceStatus ?? '').toLowerCase();
  if (presence === 'online') return true;
  if (presence === 'offline') return false;

  if (!lastSeenAt) return false;
  const last = new Date(lastSeenAt).getTime();
  if (Number.isNaN(last)) return false;
  return nowMs - last < thresholdMs;
}
