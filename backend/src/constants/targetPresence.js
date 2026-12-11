/** Must match security-bot heartbeat interval (10s). */
const BOT_HEARTBEAT_INTERVAL_MS = 10_000;

/**
 * Offline after ~4 missed heartbeats (+ buffer).
 * Heartbeat work (geo, etc.) can push the effective gap past 20s; 22s caused
 * Telegram (presence_status) and the UI (lastSeenAt client clock) to disagree.
 */
const TARGET_ONLINE_THRESHOLD_MS = BOT_HEARTBEAT_INTERVAL_MS * 4 + 5_000;
const TARGET_ONLINE_THRESHOLD_SEC = Math.ceil(TARGET_ONLINE_THRESHOLD_MS / 1000);

function wasTargetOffline(lastSeenAt, nowMs = Date.now()) {
  if (!lastSeenAt) return true;
  const last = new Date(lastSeenAt).getTime();
  if (Number.isNaN(last)) return true;
  return nowMs - last >= TARGET_ONLINE_THRESHOLD_MS;
}

module.exports = {
  BOT_HEARTBEAT_INTERVAL_MS,
  TARGET_ONLINE_THRESHOLD_MS,
  TARGET_ONLINE_THRESHOLD_SEC,
  wasTargetOffline,
};
