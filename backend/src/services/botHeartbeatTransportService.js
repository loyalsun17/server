const {
  sessionKey,
  touchPoll,
  takeCommands,
} = require('./botTransportService');
const { takeConsoleCommands } = require('./botConsoleTransportService');
const { applyBotSecurityMessage } = require('./targetSecurityService');
const { applyBotBrowseMessage } = require('./targetBrowseService');
const {
  applyBotConsolePollMessage,
  isBotConsoleWsOnline,
} = require('./targetConsoleService');

function normalizeResponses(body) {
  const raw = body?.responses;
  if (!Array.isArray(raw)) return [];
  return raw.filter((m) => m && typeof m === 'object');
}

function processBotHeartbeatTransport(botTokenId, targetKey, body) {
  const key = sessionKey(botTokenId, targetKey);
  touchPoll(key);

  for (const msg of normalizeResponses(body)) {
    if (applyBotSecurityMessage(msg, key)) continue;
    if (applyBotBrowseMessage(msg)) continue;
    applyBotConsolePollMessage(key, msg);
  }

  const commands = takeCommands(key);
  if (isBotConsoleWsOnline(key)) {
    takeConsoleCommands(key);
  } else {
    commands.push(...takeConsoleCommands(key));
  }
  return commands;
}

module.exports = { processBotHeartbeatTransport };
