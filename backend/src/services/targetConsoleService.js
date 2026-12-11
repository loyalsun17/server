const { WebSocket } = require('ws');
const { verifyToken } = require('../utils/jwt');
const { hashToken } = require('../utils/apiToken');
const { findBotTokenByHash } = require('./botTokenService');
const { getTargetByIdForUser } = require('./targetService');
const { attachBotBrowseUpgrade } = require('./targetBrowseService');
const { attachBotSecurityUpgrade } = require('./targetSecurityService');
const {
  enqueueConsoleCommand,
  isConsolePollOnline,
  takeConsoleCommands,
} = require('./botConsoleTransportService');
const { isPollTransportOnline } = require('./botTransportService');
const { sendBotSecurityCommand } = require('./botCommandService');
const { getScriptUrlForConsoleStartMessage } = require('./consoleAgentScriptService');

const CONSOLE_WS_WAIT_MS = 15_000;
const CONSOLE_WS_POLL_MS = 100;

/** @type {Map<string, { botWs: import('ws').WebSocket, botTokenId: number, targetKey: string }>} */
const botSessions = new Map();

/** @type {Map<string, { userWs: import('ws').WebSocket, relayBot: (raw: Buffer) => void, relayUser: (raw: Buffer) => void }>} */
const userSessions = new Map();

function sessionKey(botTokenId, targetKey) {
  return `${botTokenId}:${targetKey}`;
}

function isOpen(ws) {
  return ws && ws.readyState === WebSocket.OPEN;
}

function isBotConsoleWsOnline(key) {
  const session = botSessions.get(key);
  return Boolean(session?.botWs && session.botWs.readyState === WebSocket.OPEN);
}

/**
 * Console reachable when:
 * - console.js WebSocket (/api/bot/console), or
 * - legacy console.js HTTP poll, or
 * - bot.js heartbeat (delivers console commands on the main poll transport).
 */
function isConsoleAgentOnline(key) {
  return (
    isBotConsoleWsOnline(key) ||
    isConsolePollOnline(key) ||
    isPollTransportOnline(key)
  );
}

function sendJson(ws, obj) {
  if (isOpen(ws)) {
    ws.send(JSON.stringify(obj));
  }
}

/** Always relay as UTF-8 text so browser clients can JSON.parse the payload. */
function relayFrameText(raw) {
  if (typeof raw === 'string') return raw;
  if (Buffer.isBuffer(raw)) return raw.toString('utf8');
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString('utf8');
  return String(raw);
}

function parseQuery(req) {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams;
}

async function authenticateBotFromQuery(params) {
  const token = params.get('token')?.trim();
  const targetKey = params.get('targetKey')?.trim();
  if (!token || !targetKey) {
    const err = new Error('token and targetKey are required');
    err.status = 401;
    throw err;
  }
  const bot = await findBotTokenByHash(hashToken(token));
  if (!bot) {
    const err = new Error('Invalid bot token');
    err.status = 401;
    throw err;
  }
  return { botTokenId: bot.id, targetKey };
}

async function authenticateUserFromQuery(params) {
  const token = params.get('token')?.trim();
  const targetId = Number(params.get('targetId'));
  if (!token || !Number.isFinite(targetId) || targetId <= 0) {
    const err = new Error('token and targetId are required');
    err.status = 401;
    throw err;
  }
  const payload = verifyToken(token);
  if (payload.purpose === '2fa') {
    const err = new Error('Complete two-factor sign-in first');
    err.status = 401;
    throw err;
  }
  const userId = Number(payload.sub);
  const target = await getTargetByIdForUser({ id: userId, role: payload.role }, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }
  return { user: { id: userId, role: payload.role }, target };
}

function detachUser(key) {
  const session = botSessions.get(key);
  const userS = userSessions.get(key);
  if (!userS) return;
  if (session?.botWs && userS.relayBot) {
    session.botWs.off('message', userS.relayBot);
  }
  userS.userWs.off('message', userS.relayUser);
  userSessions.delete(key);
}

/** Bot disconnected — keep operator socket so a reconnect can re-bind. */
function unbindBotRelay(key) {
  const session = botSessions.get(key);
  const userS = userSessions.get(key);
  if (session?.botWs && userS?.relayBot) {
    session.botWs.off('message', userS.relayBot);
  }
  botSessions.delete(key);
  if (userS && isOpen(userS.userWs)) {
    sendJson(userS.userWs, {
      t: 'error',
      d: 'Bot console disconnected. Waiting for bot to reconnect…',
    });
  }
}

function replaceUserSession(key, nextUserWs) {
  const existing = userSessions.get(key);
  if (!existing || existing.userWs === nextUserWs) return;
  if (isOpen(existing.userWs)) {
    try {
      existing.userWs.close(4410, 'replaced');
    } catch {
      /* ignore */
    }
  }
  detachUser(key);
}

function bindUserPollRelay(key, userWs) {
  const relayUser = (raw) => {
    if (!isPollTransportOnline(key) && !isConsolePollOnline(key)) {
      sendJson(userWs, {
        t: 'error',
        d: 'Bot console offline. Start bot.js or console.js on this target.',
      });
      return;
    }
    const text = relayFrameText(raw);
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { t: 'input', d: text };
    }
    enqueueConsoleCommand(key, payload);
  };

  userWs.on('message', relayUser);
  userSessions.set(key, { userWs, relayUser, poll: true });
}

function applyBotConsolePollMessage(key, msg) {
  if (isBotConsoleWsOnline(key)) return false;
  if (!msg || typeof msg !== 'object') return false;
  if (msg.t !== 'output' && msg.t !== 'ack' && msg.t !== 'error') return false;
  const userS = userSessions.get(key);
  if (!userS?.userWs || !isOpen(userS.userWs)) return false;
  sendJson(userS.userWs, msg);
  return true;
}

function bindUserRelay(key, userWs, botWs) {
  const prev = userSessions.get(key);
  if (prev && prev.userWs !== userWs) {
    if (isOpen(prev.userWs)) {
      try {
        prev.userWs.close(4410, 'replaced');
      } catch {
        /* ignore */
      }
    }
    detachUser(key);
  } else if (prev) {
    const oldBot = botSessions.get(key)?.botWs;
    if (oldBot && prev.relayBot) oldBot.off('message', prev.relayBot);
    prev.userWs.off('message', prev.relayUser);
  }

  const relayUser = (raw) => {
    const bot = botSessions.get(key)?.botWs;
    const text = relayFrameText(raw);
    if (bot && bot.readyState === WebSocket.OPEN) {
      bot.send(text);
      return;
    }
    sendJson(userWs, {
      t: 'error',
      d: 'Bot console offline. Start the security bot on this target.',
    });
  };
  const relayBot = (raw) => {
    if (isOpen(userWs)) userWs.send(relayFrameText(raw));
  };

  userWs.on('message', relayUser);
  if (botWs) botWs.on('message', relayBot);
  userSessions.set(key, { userWs, relayBot, relayUser });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForConsoleWs(key, timeoutMs = CONSOLE_WS_WAIT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isBotConsoleWsOnline(key)) return true;
    await sleep(CONSOLE_WS_POLL_MS);
  }
  return isBotConsoleWsOnline(key);
}

async function requestConsoleAgentStart(key) {
  const scriptUrl = await getScriptUrlForConsoleStartMessage();
  sendBotSecurityCommand(key, null, {
    t: 'startAgent',
    scriptUrl,
    d: { agent: 'console', restartMs: 5000 },
  });
}

function registerBotWs(ws, botTokenId, targetKey) {
  const key = sessionKey(botTokenId, targetKey);
  const prev = botSessions.get(key);
  if (prev?.botWs && prev.botWs !== ws) {
    const userS = userSessions.get(key);
    if (userS?.relayBot) prev.botWs.off('message', userS.relayBot);
    try {
      prev.botWs.close(4000, 'replaced');
    } catch {
      /* ignore */
    }
  }
  botSessions.set(key, { botWs: ws, botTokenId, targetKey });

  const userS = userSessions.get(key);
  if (userS?.userWs && isOpen(userS.userWs)) {
    bindUserRelay(key, userS.userWs, ws);
    sendJson(ws, { t: 'userAttached' });
    sendJson(userS.userWs, {
      t: 'output',
      d: '\r\n[bot reconnected]\r\n',
    });
  }

  for (const cmd of takeConsoleCommands(key)) {
    sendJson(ws, cmd);
  }

  ws.on('close', () => {
    const cur = botSessions.get(key);
    if (cur?.botWs === ws) {
      unbindBotRelay(key);
    }
  });
}

async function handleBotConnection(ws, req) {
  try {
    const params = parseQuery(req);
    const { botTokenId, targetKey } = await authenticateBotFromQuery(params);
    registerBotWs(ws, botTokenId, targetKey);
    sendJson(ws, { t: 'hello', d: 'Console channel ready' });
  } catch (err) {
    sendJson(ws, { t: 'error', d: err.message || 'Unauthorized' });
    ws.close(4401, 'unauthorized');
  }
}

async function handleUserConnection(ws, req) {
  try {
    const params = parseQuery(req);
    const { user, target } = await authenticateUserFromQuery(params);
    void user;
    const key = sessionKey(target.botTokenId, target.targetKey);
    replaceUserSession(key, ws);

    if (!isConsoleAgentOnline(key)) {
      sendJson(ws, {
        t: 'error',
        d: 'Bot console offline. Start bot.js or console.js on this target.',
      });
      ws.close(4404, 'bot offline');
      return;
    }

    sendJson(ws, {
      t: 'connected',
      d: `Connected to ${target.hostname ?? target.targetKey}`,
    });

    let botSession = botSessions.get(key);
    let botWsOnline = isBotConsoleWsOnline(key);

    if (!botWsOnline && isPollTransportOnline(key)) {
      sendJson(ws, {
        t: 'status',
        d: 'Starting console.js WebSocket agent (via bot.js)…',
      });
      try {
        await requestConsoleAgentStart(key);
      } catch {
        /* fall back to heartbeat relay */
      }
      botWsOnline = await waitForConsoleWs(key);
      botSession = botSessions.get(key);
    }

    if (botWsOnline && botSession?.botWs) {
      bindUserRelay(key, ws, botSession.botWs);
    } else {
      bindUserPollRelay(key, ws);
      enqueueConsoleCommand(key, { t: 'userAttached' });
    }

    const onUserDone = () => {
      if (userSessions.get(key)?.userWs === ws) {
        detachUser(key);
      }
      ws.off('close', onUserDone);
      ws.off('error', onUserDone);
    };
    ws.on('close', onUserDone);
    ws.on('error', onUserDone);

    const transport = botWsOnline ? 'ws' : 'heartbeat';
    sendJson(ws, { t: 'transport', d: transport });
    sendJson(ws, {
      t: 'status',
      d:
        transport === 'ws'
          ? 'Console WebSocket relay (console.js) — immediate responses.'
          : 'Console heartbeat relay (bot.js only). Responses can take up to ~10s per command.',
    });
    if (botWsOnline && botSession?.botWs) {
      sendJson(botSession.botWs, { t: 'userAttached' });
    }
  } catch (err) {
    sendJson(ws, { t: 'error', d: err.message || 'Unauthorized' });
    ws.close(4401, 'unauthorized');
  }
}

/** Large vulnerability reports can exceed the default 100MB WebSocket frame limit. */
const WS_MAX_PAYLOAD_BYTES = 512 * 1024 * 1024;

function attachTargetConsoleWebSocket(server) {
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ noServer: true, maxPayload: WS_MAX_PAYLOAD_BYTES });

  wss.on('wsClientError', (err, socket) => {
    console.error('[ws] client error:', err.message);
    try {
      socket.destroy();
    } catch {
      /* ignore */
    }
  });

  server.on('upgrade', (req, socket, head) => {
    let pathname;
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/api/bot/console') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        void handleBotConnection(ws, req);
      });
      return;
    }

    if (pathname === '/api/bot/browse') {
      attachBotBrowseUpgrade(wss, req, socket, head);
      return;
    }

    if (pathname === '/api/bot/security') {
      attachBotSecurityUpgrade(wss, req, socket, head);
      return;
    }

    if (pathname === '/api/targets/console') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        void handleUserConnection(ws, req);
      });
      return;
    }

    socket.destroy();
  });
}

module.exports = {
  attachTargetConsoleWebSocket,
  applyBotConsolePollMessage,
  isBotConsoleWsOnline,
};
