const { hashToken, TOKEN_PREFIX } = require('../utils/apiToken');
const { findBotTokenByHash } = require('../services/botTokenService');

async function authenticateBot(req, res, next) {
  const header = req.headers.authorization;
  const token =
    header && header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (!token || !token.startsWith(TOKEN_PREFIX)) {
    return res.status(401).json({ error: 'Invalid bot token' });
  }

  try {
    const bot = await findBotTokenByHash(hashToken(token));
    if (!bot) {
      return res.status(401).json({ error: 'Invalid bot token' });
    }
    req.bot = bot;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { authenticateBot };
