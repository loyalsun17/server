const {
  sessionKey,
  touchConsolePoll,
  takeConsoleCommands,
} = require('../services/botConsoleTransportService');
const { applyBotConsolePollMessage } = require('../services/targetConsoleService');

function normalizeResponses(body) {
  const raw = body?.responses;
  if (!Array.isArray(raw)) return [];
  return raw.filter((m) => m && typeof m === 'object');
}

function normalizeTargetKey(body) {
  const key = body?.targetKey ?? body?.target_key;
  return typeof key === 'string' ? key.trim() : '';
}

async function postConsolePoll(req, res, next) {
  try {
    const targetKey = normalizeTargetKey(req.body);
    if (!targetKey) {
      return res.status(400).json({ error: 'targetKey is required' });
    }
    const key = sessionKey(req.bot.id, targetKey);
    touchConsolePoll(key);

    for (const msg of normalizeResponses(req.body)) {
      applyBotConsolePollMessage(key, msg);
    }

    const commands = takeConsoleCommands(key);
    res.json({ commands });
  } catch (err) {
    next(err);
  }
}

module.exports = { postConsolePoll };
