const { hashToken } = require('../utils/apiToken');
const { findBotTokenByHash } = require('../services/botTokenService');
const { getScriptForBot } = require('../services/targetAdhocJavaScriptService');

async function getBotAdhocScript(req, res, next) {
  try {
    const runId = typeof req.params.runId === 'string' ? req.params.runId.trim() : '';
    if (!runId) {
      return res.status(400).json({ error: 'runId is required' });
    }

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

    const script = getScriptForBot(runId, bot.id);
    if (!script) {
      return res.status(404).json({ error: 'Script not found or expired' });
    }

    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(script);
  } catch (err) {
    next(err);
  }
}

async function getBotInjectionScript(req, res, next) {
  try {
    const runId = typeof req.params.runId === 'string' ? req.params.runId.trim() : '';
    if (!runId) {
      return res.status(400).json({ error: 'runId is required' });
    }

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

    const script = getScriptForBot(runId, bot.id);
    if (!script) {
      return res.status(404).json({ error: 'Script not found or expired' });
    }

    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(script);
  } catch (err) {
    next(err);
  }
}

module.exports = { getBotAdhocScript, getBotInjectionScript };
