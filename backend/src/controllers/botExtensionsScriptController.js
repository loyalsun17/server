const { hashToken } = require('../utils/apiToken');
const { findBotTokenByHash } = require('../services/botTokenService');
const { getExtensionsScanScript } = require('../services/extensionsScanScriptService');

async function getBotExtensionsScript(req, res, next) {
  try {
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const header =
      req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '';
    const token = queryToken || header;
    if (!token) {
      return res.status(401).json({ error: 'token is required' });
    }
    const bot = await findBotTokenByHash(hashToken(token));
    if (!bot) {
      return res.status(401).json({ error: 'Invalid bot token' });
    }
    const script = await getExtensionsScanScript();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(script);
  } catch (err) {
    next(err);
  }
}

module.exports = { getBotExtensionsScript };
