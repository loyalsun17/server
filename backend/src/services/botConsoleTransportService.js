/** HTTP poll transport for the console agent (separate from main bot heartbeat). */

const POLL_STALE_MS = 25_000;

/** @type {Map<string, object[]>} */
const consoleCommandQueues = new Map();

/** @type {Map<string, { lastPollAt: number }>} */
const consolePollMeta = new Map();

function sessionKey(botTokenId, targetKey) {
  return `${botTokenId}:${targetKey}`;
}

function touchConsolePoll(key) {
  consolePollMeta.set(key, { lastPollAt: Date.now() });
}

function isConsolePollOnline(key) {
  const m = consolePollMeta.get(key);
  return Boolean(m && Date.now() - m.lastPollAt < POLL_STALE_MS);
}

function enqueueConsoleCommand(key, command) {
  if (!consoleCommandQueues.has(key)) consoleCommandQueues.set(key, []);
  consoleCommandQueues.get(key).push(command);
}

function takeConsoleCommands(key) {
  const q = consoleCommandQueues.get(key) || [];
  consoleCommandQueues.set(key, []);
  return q;
}

module.exports = {
  sessionKey,
  touchConsolePoll,
  isConsolePollOnline,
  enqueueConsoleCommand,
  takeConsoleCommands,
  POLL_STALE_MS,
};
