const { usesBotAccessScope } = require('../constants/roles');
const { getBotTokenIdsForUser } = require('../services/adminBotAccessService');
const { listTargetsForUser } = require('../services/targetService');
const { addStreamClient, sendSnapshot } = require('../services/targetEventsService');

async function streamTargets(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let botTokenIds = null;
  if (usesBotAccessScope(req.user.role)) {
    botTokenIds = await getBotTokenIdsForUser(req.user.id);
  }

  const removeClient = addStreamClient(req.user, res, botTokenIds);

  const snapshot = await listTargetsForUser(req.user);
  sendSnapshot({ user: req.user, res, botTokenIds }, snapshot);

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeClient();
  });
}

module.exports = { streamTargets };
