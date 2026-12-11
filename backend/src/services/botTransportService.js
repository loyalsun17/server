/** HTTP poll transport for the main bot agent (heartbeat). */

const POLL_STALE_MS = 25_000;

/** @type {Map<string, object[]>} */
const commandQueues = new Map();

/** @type {Map<string, { lastPollAt: number, browseActive?: boolean }>} */
const pollMeta = new Map();

function sessionKey(botTokenId, targetKey) {
  return `${botTokenId}:${targetKey}`;
}

function touchPoll(key) {
  const prev = pollMeta.get(key) || {};
  pollMeta.set(key, { ...prev, lastPollAt: Date.now() });
}

function isPollTransportOnline(key) {
  const m = pollMeta.get(key);
  return Boolean(m && Date.now() - m.lastPollAt < POLL_STALE_MS);
}

function setBrowsePollActive(key, active) {
  const prev = pollMeta.get(key) || {};
  pollMeta.set(key, { ...prev, browseActive: Boolean(active) });
}

function isBrowsePollActive(key) {
  const m = pollMeta.get(key);
  return isPollTransportOnline(key) && Boolean(m?.browseActive);
}

function enqueueCommand(key, command) {
  if (!commandQueues.has(key)) commandQueues.set(key, []);
  commandQueues.get(key).push(command);
}

function takeCommands(key) {
  const q = commandQueues.get(key) || [];
  commandQueues.set(key, []);
  return q;
}

module.exports = {
  sessionKey,
  touchPoll,
  takeCommands,
  enqueueCommand,
  isPollTransportOnline,
  setBrowsePollActive,
  isBrowsePollActive,
  POLL_STALE_MS,
};
