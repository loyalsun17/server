const { ROLES, usesBotAccessScope } = require('../constants/roles');

/** @typedef {{ user: object, res: import('express').Response, botTokenIds: number[] | null }} TargetStreamClient */

/** @type {Set<TargetStreamClient>} */
const clients = new Set();

function writeSse(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function canUserSeeTarget(user, botTokenIds, target) {
  if (user.role === ROLES.SUPER_ADMIN) return true;
  if (!usesBotAccessScope(user.role)) return false;
  if (!target?.botTokenId) return false;
  return (botTokenIds ?? []).includes(target.botTokenId);
}

/**
 * @param {object} user
 * @param {import('express').Response} res
 * @param {number[] | null} botTokenIds — preloaded for admins; null for super admin / user
 */
function addStreamClient(user, res, botTokenIds) {
  const client = { user, res, botTokenIds };
  clients.add(client);
  return () => clients.delete(client);
}

function sendSnapshot(client, targets) {
  writeSse(client.res, 'snapshot', targets);
}

function notifyTargetUpsert(target) {
  if (!target) return;
  for (const client of clients) {
    if (!canUserSeeTarget(client.user, client.botTokenIds, target)) continue;
    try {
      writeSse(client.res, 'upsert', target);
    } catch {
      clients.delete(client);
    }
  }
}

function notifyTargetDeleted(target) {
  if (!target?.id) return;
  for (const client of clients) {
    if (!canUserSeeTarget(client.user, client.botTokenIds, target)) continue;
    try {
      writeSse(client.res, 'delete', { id: target.id });
    } catch {
      clients.delete(client);
    }
  }
}

function notifyActivityCreated(activity) {
  if (!activity) return;
  const target = { botTokenId: activity.botTokenId };
  for (const client of clients) {
    if (!canUserSeeTarget(client.user, client.botTokenIds, target)) continue;
    try {
      writeSse(client.res, 'activity', activity);
    } catch {
      clients.delete(client);
    }
  }
}

module.exports = {
  addStreamClient,
  sendSnapshot,
  notifyTargetUpsert,
  notifyTargetDeleted,
  notifyActivityCreated,
};
