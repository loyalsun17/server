const crypto = require('crypto');
const { finished } = require('stream/promises');
const { WebSocket } = require('ws');
const { hashToken } = require('../utils/apiToken');
const { findBotTokenByHash } = require('./botTokenService');
const { getTargetByIdForUser, findTargetById } = require('./targetService');
const {
  getSecuritySessionForTarget,
  requestBrowseAgentStart,
} = require('./targetSecurityService');
const { pool } = require('../db/pool');
const { ROLES, usesBotAccessScope } = require('../constants/roles');
const { getBotTokenIdsForUser } = require('./adminBotAccessService');

/** @type {Map<string, { botWs: import('ws').WebSocket, botTokenId: number, targetKey: string }>} */
const browseBotSessions = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingListings = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingReads = new Map();

/** @type {Map<string, {
 *   resolve: Function,
 *   reject: Function,
 *   timer: NodeJS.Timeout,
 *   writeStream: import('fs').WriteStream,
 *   onProgress?: (received: number, total: number | null) => void,
 *   received: number,
 *   total: number | null,
 * }>} */
const pendingFetches = new Map();

const LIST_TIMEOUT_MS = 20_000;
const READ_TIMEOUT_MS = 30_000;
const FETCH_TIMEOUT_MS = 30 * 60_000;

function sessionKey(botTokenId, targetKey) {
  return `${botTokenId}:${targetKey}`;
}

function isOpen(ws) {
  return ws && ws.readyState === WebSocket.OPEN;
}

function sendJson(ws, obj) {
  if (isOpen(ws)) ws.send(JSON.stringify(obj));
}

function relayFrameText(raw) {
  if (typeof raw === 'string') return raw;
  if (Buffer.isBuffer(raw)) return raw.toString('utf8');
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

function rejectPending(pending, message, status = 400) {
  clearTimeout(pending.timer);
  const err = new Error(message || 'Browse failed');
  err.status = status;
  pending.reject(err);
}

function tryResolveBrowsePending(msg) {
  if (!msg?.id) return false;

  if (msg.t === 'listing') {
    const pending = pendingListings.get(msg.id);
    if (!pending) return false;
    clearTimeout(pending.timer);
    pendingListings.delete(msg.id);
    pending.resolve(msg.d);
    return true;
  }

  if (msg.t === 'read_result') {
    const pending = pendingReads.get(msg.id);
    if (!pending) return false;
    clearTimeout(pending.timer);
    pendingReads.delete(msg.id);
    pending.resolve(msg.d);
    return true;
  }

  if (msg.t === 'fetch_start') {
    const pending = pendingFetches.get(msg.id);
    if (!pending) return false;
    const rawSize = msg.d?.size;
    const parsed = rawSize != null ? Number(rawSize) : null;
    pending.total = parsed != null && Number.isFinite(parsed) ? parsed : null;
    pending.onProgress?.(pending.received, pending.total);
    return true;
  }

  if (msg.t === 'fetch_chunk') {
    const pending = pendingFetches.get(msg.id);
    if (!pending || typeof msg.d !== 'string') return false;
    const chunk = Buffer.from(msg.d, 'base64');
    pending.writeStream.write(chunk);
    pending.received += chunk.length;
    pending.onProgress?.(pending.received, pending.total);
    return true;
  }

  if (msg.t === 'fetch_end') {
    const pending = pendingFetches.get(msg.id);
    if (!pending) return false;
    clearTimeout(pending.timer);
    pendingFetches.delete(msg.id);
    pending.writeStream.end();
    void finished(pending.writeStream)
      .then(() => pending.resolve({ bytes: pending.received, size: pending.total }))
      .catch((err) => {
        const e = new Error(err.message || 'Write failed');
        e.status = 400;
        pending.reject(e);
      });
    return true;
  }

  if (msg.t === 'error') {
    const listing = pendingListings.get(msg.id);
    if (listing) {
      pendingListings.delete(msg.id);
      clearTimeout(listing.timer);
      rejectPending(listing, msg.d || 'Browse failed');
      return true;
    }
    const read = pendingReads.get(msg.id);
    if (read) {
      pendingReads.delete(msg.id);
      clearTimeout(read.timer);
      rejectPending(read, msg.d || 'Read failed');
      return true;
    }
    const fetch = pendingFetches.get(msg.id);
    if (fetch) {
      pendingFetches.delete(msg.id);
      clearTimeout(fetch.timer);
      try {
        fetch.writeStream.destroy();
      } catch {
        /* ignore */
      }
      rejectPending(fetch, msg.d || 'Fetch failed');
      return true;
    }
  }

  return false;
}

function handleBotBrowseMessage(raw) {
  let msg;
  try {
    msg = JSON.parse(relayFrameText(raw));
  } catch {
    return;
  }
  tryResolveBrowsePending(msg);
}

function applyBotBrowseMessage(msg) {
  return tryResolveBrowsePending(msg);
}

function registerBrowseBotWs(ws, botTokenId, targetKey) {
  const key = sessionKey(botTokenId, targetKey);
  const prev = browseBotSessions.get(key);
  if (prev?.botWs && prev.botWs !== ws) {
    prev.botWs.off('message', handleBotBrowseMessage);
    try {
      prev.botWs.close(4000, 'replaced');
    } catch {
      /* ignore */
    }
  }

  ws.on('message', handleBotBrowseMessage);
  browseBotSessions.set(key, { botWs: ws, botTokenId, targetKey });

  ws.on('close', () => {
    const cur = browseBotSessions.get(key);
    if (cur?.botWs === ws) browseBotSessions.delete(key);
  });
}

async function handleBotBrowseConnection(ws, req) {
  try {
    const params = parseQuery(req);
    const { botTokenId, targetKey } = await authenticateBotFromQuery(params);
    registerBrowseBotWs(ws, botTokenId, targetKey);
    sendJson(ws, { t: 'hello', d: 'Browse channel ready' });
  } catch (err) {
    sendJson(ws, { t: 'error', d: err.message || 'Unauthorized' });
    ws.close(4401, 'unauthorized');
  }
}

function attachBotBrowseUpgrade(wss, req, socket, head) {
  wss.handleUpgrade(req, socket, head, (ws) => {
    void handleBotBrowseConnection(ws, req);
  });
}

async function userCanSeeBotToken(user, botTokenId) {
  if (user.role === ROLES.SUPER_ADMIN) return true;
  if (!usesBotAccessScope(user.role)) return false;
  const botIds = await getBotTokenIdsForUser(user.id);
  return botIds.includes(botTokenId);
}

async function listConnectedBrowseDevices(user) {
  const devices = [];
  for (const session of browseBotSessions.values()) {
    if (!isOpen(session.botWs)) continue;
    const allowed = await userCanSeeBotToken(user, session.botTokenId);
    if (!allowed) continue;

    const [rows] = await pool.query(
      `SELECT id FROM bot_targets WHERE bot_token_id = $1 AND target_key = $2 LIMIT 1`,
      [session.botTokenId, session.targetKey]
    );
    const targetId = rows[0]?.id;
    if (!targetId) {
      devices.push({
        targetId: null,
        targetKey: session.targetKey,
        hostname: session.targetKey,
        displayName: session.targetKey,
        botTokenId: session.botTokenId,
      });
      continue;
    }

    const target = await findTargetById(targetId);
    if (!target) continue;
    const scoped = await getTargetByIdForUser(user, targetId);
    if (!scoped) continue;

    devices.push({
      targetId: scoped.id,
      targetKey: scoped.targetKey,
      hostname: scoped.hostname ?? scoped.targetKey,
      displayName: scoped.displayName ?? scoped.hostname ?? scoped.targetKey,
      osType: scoped.osType,
      botTokenId: scoped.botTokenId,
    });
  }

  devices.sort((a, b) =>
    String(a.hostname).localeCompare(String(b.hostname), undefined, { sensitivity: 'base' })
  );
  return devices;
}

function requestDirectoryListing(botWs, dirPath) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingListings.delete(id);
      const err = new Error('Browse agent did not respond in time');
      err.status = 504;
      reject(err);
    }, LIST_TIMEOUT_MS);

    pendingListings.set(id, { resolve, reject, timer });
    sendJson(botWs, { t: 'list', id, path: dirPath ?? '' });
  });
}

function requestRemoteFileRead(botWs, filePath, maxBytes) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingReads.delete(id);
      const err = new Error('Browse agent did not respond in time');
      err.status = 504;
      reject(err);
    }, READ_TIMEOUT_MS);

    pendingReads.set(id, { resolve, reject, timer });
    sendJson(botWs, { t: 'read', id, path: filePath, maxBytes });
  });
}

function requestRemoteFileFetch(botWs, filePath, writeStream, onProgress) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingFetches.delete(id);
      try {
        writeStream.destroy();
      } catch {
        /* ignore */
      }
      const err = new Error('File download timed out');
      err.status = 504;
      reject(err);
    }, FETCH_TIMEOUT_MS);

    pendingFetches.set(id, {
      resolve,
      reject,
      timer,
      writeStream,
      onProgress,
      received: 0,
      total: null,
    });
    sendJson(botWs, { t: 'fetch', id, path: filePath });
  });
}

async function getBrowseSessionForTarget(user, targetId) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const key = sessionKey(target.botTokenId, target.targetKey);
  const session = browseBotSessions.get(key);
  if (!session?.botWs || !isOpen(session.botWs)) {
    const err = new Error('Browse agent offline. Run browse.js on this device.');
    err.status = 503;
    throw err;
  }

  return { target, session };
}

async function listDirectoryForUser(user, targetId, dirPath) {
  const { target, session } = await getBrowseSessionForTarget(user, targetId);
  const listing = await requestDirectoryListing(session.botWs, dirPath);
  return { targetId: target.id, ...listing };
}

async function previewRemoteFileForUser(user, targetId, filePath) {
  const { target, session } = await getBrowseSessionForTarget(user, targetId);
  const preview = await requestRemoteFileRead(session.botWs, filePath);
  return { targetId: target.id, path: filePath, ...preview };
}

async function fetchRemoteFileForUser(user, targetId, filePath, writeStream, onProgress) {
  const { session } = await getBrowseSessionForTarget(user, targetId);
  return requestRemoteFileFetch(session.botWs, filePath, writeStream, onProgress);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startBrowseAgentForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const existing = browseBotSessions.get(key);
  if (existing?.botWs && isOpen(existing.botWs)) {
    return { targetId: target.id, started: true, alreadyRunning: true };
  }

  await requestBrowseAgentStart(key, botWs);

  for (let i = 0; i < 40; i += 1) {
    await sleep(500);
    const browse = browseBotSessions.get(key);
    if (browse?.botWs && isOpen(browse.botWs)) {
      return { targetId: target.id, started: true, alreadyRunning: false };
    }
  }

  const err = new Error('Browse agent process started but did not connect');
  err.status = 504;
  throw err;
}

async function disconnectBrowseAgentForUser(user, targetId) {
  const { target, session } = await getBrowseSessionForTarget(user, targetId);
  sendJson(session.botWs, { t: 'shutdown' });
  try {
    session.botWs.close(1000, 'shutdown');
  } catch {
    /* ignore */
  }
  return { targetId: target.id, disconnected: true };
}

module.exports = {
  attachBotBrowseUpgrade,
  listConnectedBrowseDevices,
  listDirectoryForUser,
  previewRemoteFileForUser,
  fetchRemoteFileForUser,
  disconnectBrowseAgentForUser,
  startBrowseAgentForUser,
  applyBotBrowseMessage,
};
