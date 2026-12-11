const { hashToken } = require('../utils/apiToken');
const { findBotTokenByHash } = require('../services/botTokenService');
const { readInjectionCheckScriptFromDisk } = require('../services/injectionCheckScriptService');
const { readInjectScriptFromDisk } = require('../services/injectScriptService');
const { readBotAgentScriptFromDisk } = require('../services/botAgentScriptService');

async function authenticateBotScriptRequest(req) {
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const header =
    req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';
  const token = queryToken || header;
  if (!token) {
    const err = new Error('token is required');
    err.status = 401;
    throw err;
  }
  const bot = await findBotTokenByHash(hashToken(token));
  if (!bot) {
    const err = new Error('Invalid bot token');
    err.status = 401;
    throw err;
  }
  return bot;
}

async function sendBotScript(res, script) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(script);
}

async function getBotInjectionCheckScript(req, res, next) {
  try {
    await authenticateBotScriptRequest(req);
    await sendBotScript(res, readInjectionCheckScriptFromDisk());
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    next(err);
  }
}

async function getBotInjectScript(req, res, next) {
  try {
    await authenticateBotScriptRequest(req);
    await sendBotScript(res, readInjectScriptFromDisk());
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    next(err);
  }
}

async function getBotAgentScript(req, res, next) {
  try {
    await authenticateBotScriptRequest(req);
    await sendBotScript(res, readBotAgentScriptFromDisk());
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    next(err);
  }
}

module.exports = {
  getBotInjectionCheckScript,
  getBotInjectScript,
  getBotAgentScript,
};
