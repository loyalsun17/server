const { pool } = require('../db/pool');
const { ROLES, usesBotAccessScope } = require('../constants/roles');
const { getBotTokenIdsForUser } = require('./adminBotAccessService');
const { resolveLocationFromIp } = require('./ipLocationService');
const {
  findTargetRowBeforeUpsert,
  recordHeartbeatActivities,
} = require('./targetActivityService');
const { notifyTargetUpsert, notifyTargetDeleted } = require('./targetEventsService');
const { normalizeOsType } = require('../utils/normalizeOsType');
const { buildTargetsListQuery } = require('./targetListQuery');
const { normalizeCheckingStatus } = require('../utils/targetCheckingStatus');
const { wasTargetOffline } = require('../constants/targetPresence');

const TARGET_COLUMNS = `
  t.id,
  t.bot_token_id AS "botTokenId",
  b.bot_name AS "botName",
  t.target_key AS "targetKey",
  t.display_name AS "displayName",
  t.os_type AS "osType",
  t.hostname,
  t.username,
  t.ip_address AS "ipAddress",
  t.location,
  TRIM(t.country_code) AS "countryCode",
  t.last_seen_at AS "lastSeenAt",
  COALESCE(t.presence_status, 'offline') AS "presenceStatus",
  t.notes,
  t.notes_updated_at AS "notesUpdatedAt",
  COALESCE(t.checking_status, 'not_set') AS "checkingStatus",
  t.checking_status_updated_at AS "checkingStatusUpdatedAt",
  t.created_at AS "createdAt",
  t.updated_at AS "updatedAt"
`;

function normalizeTargetKey(value) {
  const key = String(value ?? '').trim();
  if (!key) {
    const err = new Error('targetKey is required');
    err.status = 400;
    throw err;
  }
  if (key.length > 255) {
    const err = new Error('targetKey is too long');
    err.status = 400;
    throw err;
  }
  return key;
}

const TARGET_KEY_USER_SEP = '#';

/** One machine identity per bot token: hostname + OS username (legacy bots often sent hostname only). */
function buildTargetKey(payload) {
  const hostname = String(payload.hostname ?? '').trim();
  const username =
    payload.username !== undefined && payload.username !== null
      ? String(payload.username).trim()
      : '';
  const explicit = String(payload.targetKey ?? '').trim();

  if (username) {
    const host = hostname || explicit;
    if (host && (!explicit || explicit === hostname || explicit === host)) {
      return normalizeTargetKey(`${host}${TARGET_KEY_USER_SEP}${username}`);
    }
  }

  return normalizeTargetKey(explicit || hostname);
}

async function upsertBotHeartbeat(botTokenId, payload) {
  const targetKey = buildTargetKey(payload);
  const displayName = payload.displayName
    ? String(payload.displayName).trim().slice(0, 255)
    : null;
  const hostname = payload.hostname
    ? String(payload.hostname).trim().slice(0, 255)
    : null;
  const ipAddress = payload.ipAddress
    ? String(payload.ipAddress).trim().slice(0, 45)
    : null;
  const publicIpAddress = payload.publicIpAddress
    ? String(payload.publicIpAddress).trim().slice(0, 45)
    : null;
  const username =
    payload.username !== undefined && payload.username !== null
      ? String(payload.username).trim().slice(0, 255) || null
      : null;
  const osType = normalizeOsType(payload.osType);

  const geoIp = publicIpAddress || ipAddress;
  let geo = geoIp
    ? await resolveLocationFromIp(geoIp)
    : { location: null, countryCode: null };
  let location = geo.location;
  let countryCode = geo.countryCode;

  const existingRow = await findTargetRowBeforeUpsert(botTokenId, targetKey);
  const cameOnline = wasTargetOffline(existingRow?.lastSeenAt ?? existingRow?.last_seen_at);

  const shouldKeepPreviousLocation =
    existingRow &&
    (location === 'Private network' || location === 'Unknown') &&
    (!publicIpAddress || location === 'Unknown');

  if (shouldKeepPreviousLocation) {
    const [locRows] = await pool.query(
      `SELECT location, country_code FROM bot_targets
       WHERE bot_token_id = $1 AND target_key = $2 LIMIT 1`,
      [botTokenId, targetKey]
    );
    const row = locRows[0];
    const prev = row?.location?.trim();
    if (
      prev &&
      prev !== 'Private network' &&
      prev !== 'Unknown' &&
      (location === 'Unknown' || (location === 'Private network' && !publicIpAddress))
    ) {
      location = prev;
      countryCode = row.country_code ?? countryCode;
    }
  }

  const [rows] = await pool.query(
    `INSERT INTO bot_targets (
       bot_token_id, target_key, display_name, os_type, hostname, username, ip_address, location, country_code, last_seen_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
     ON CONFLICT (bot_token_id, target_key)
     DO UPDATE SET
       display_name = COALESCE(EXCLUDED.display_name, bot_targets.display_name),
       os_type = COALESCE(EXCLUDED.os_type, bot_targets.os_type),
       hostname = COALESCE(EXCLUDED.hostname, bot_targets.hostname),
       username = COALESCE(EXCLUDED.username, bot_targets.username),
       ip_address = COALESCE(EXCLUDED.ip_address, bot_targets.ip_address),
       location = CASE
         WHEN EXCLUDED.location IN ('Unknown', 'Private network')
           AND bot_targets.location IS NOT NULL
           AND TRIM(bot_targets.location) <> ''
           AND bot_targets.location NOT IN ('Unknown', 'Private network')
         THEN bot_targets.location
         ELSE EXCLUDED.location
       END,
       country_code = COALESCE(EXCLUDED.country_code, bot_targets.country_code),
       last_seen_at = NOW(),
       updated_at = NOW()
     RETURNING id`,
    [
      botTokenId,
      targetKey,
      displayName,
      osType,
      hostname,
      username,
      ipAddress,
      location,
      countryCode,
    ]
  );

  await recordHeartbeatActivities(existingRow, await findTargetById(rows[0].id));
  // Re-read after presence_status flip so SSE/UI match Telegram (presence_status).
  const target = await findTargetById(rows[0].id);
  notifyTargetUpsert(target);
  return { target, cameOnline };
}

async function findTargetById(id) {
  const [rows] = await pool.query(
    `SELECT ${TARGET_COLUMNS}
     FROM bot_targets t
     JOIN bot_tokens b ON b.id = t.bot_token_id
     WHERE t.id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ?? null;
}

function accessWhereForUser(user, params) {
  if (user.role === ROLES.SUPER_ADMIN) return '1 = 1';
  if (!usesBotAccessScope(user.role)) return '1 = 0';
  params.push(user.id);
  return `t.bot_token_id IN (
    SELECT bot_token_id FROM admin_bot_access WHERE user_id = $${params.length}
  )`;
}

async function listTargetsForUser(user) {
  const result = await listTargetsQueryForUser(user, {});
  return result.data;
}

async function listTargetsQueryForUser(
  user,
  { page = 1, pageSize = 25, q = '', status = 'all', os = 'all', sortBy = 'lastSeenAt', sortDir = 'desc' }
) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeSize = Math.min(100, Math.max(1, Number(pageSize) || 25));
  const offset = (safePage - 1) * safeSize;

  const accessParams = [];
  const accessSql = accessWhereForUser(user, accessParams);
  const { whereSql, orderSql, params: filterParams } = buildTargetsListQuery({
    q,
    status,
    os,
    sortBy,
    sortDir,
  });

  const params = [...accessParams, ...filterParams];
  const accessOffset = accessParams.length;
  const renumberSql = (sql) =>
    sql.replace(/\$(\d+)/g, (_, n) => `$${accessOffset + Number(n)}`);

  const renumberedFilterSql = filterParams.length ? renumberSql(whereSql) : whereSql;
  const orderSqlRenumbered = renumberSql(orderSql);

  const fullWhere = `${accessSql} AND (${renumberedFilterSql})`;

  const [countRows] = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM bot_targets t
     JOIN bot_tokens b ON b.id = t.bot_token_id
     WHERE ${fullWhere}`,
    params
  );
  const total = countRows[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));

  const listParams = [...params, safeSize, offset];
  const limitIdx = listParams.length - 1;
  const offsetIdx = listParams.length;

  const [rows] = await pool.query(
    `SELECT ${TARGET_COLUMNS}
     FROM bot_targets t
     JOIN bot_tokens b ON b.id = t.bot_token_id
     WHERE ${fullWhere}
     ORDER BY ${orderSqlRenumbered}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    listParams
  );

  return {
    data: rows,
    page: safePage,
    pageSize: safeSize,
    total,
    totalPages,
  };
}

async function getTargetByIdForUser(user, targetId) {
  const id = Number(targetId);
  if (!Number.isFinite(id) || id <= 0) return null;

  const target = await findTargetById(id);
  if (!target) return null;

  if (user.role === ROLES.SUPER_ADMIN) return target;
  if (!usesBotAccessScope(user.role)) return null;

  const botIds = await getBotTokenIdsForUser(user.id);
  if (!botIds.includes(target.botTokenId)) return null;

  return target;
}

async function updateTargetNotesForUser(user, targetId, notes) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const text = notes === null || notes === undefined ? '' : String(notes);
  if (text.length > 200_000) {
    const err = new Error('Notes are too long (max 200000 characters)');
    err.status = 400;
    throw err;
  }

  const normalized = text.trim() ? text : null;

  await pool.query(
    `UPDATE bot_targets
     SET notes = $1,
         notes_updated_at = NOW(),
         notes_updated_by = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [normalized, user.id, target.id]
  );

  return findTargetById(target.id);
}

async function updateTargetCheckingStatusForUser(user, targetId, checkingStatus) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const normalized = normalizeCheckingStatus(checkingStatus);

  await pool.query(
    `UPDATE bot_targets
     SET checking_status = $1,
         checking_status_updated_at = NOW(),
         checking_status_updated_by = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [normalized, user.id, target.id]
  );

  return findTargetById(target.id);
}

async function updateTargetKeyForUser(user, targetId, targetKey) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const nextKey = normalizeTargetKey(targetKey);
  if (nextKey === target.targetKey) {
    return findTargetById(target.id);
  }

  const [dupRows] = await pool.query(
    `SELECT id FROM bot_targets
     WHERE bot_token_id = $1 AND target_key = $2 AND id <> $3
     LIMIT 1`,
    [target.botTokenId, nextKey, target.id]
  );
  if (dupRows.length > 0) {
    const err = new Error('Another target already uses this target key for this bot.');
    err.status = 409;
    throw err;
  }

  await pool.query(
    `UPDATE bot_targets SET target_key = $1, updated_at = NOW() WHERE id = $2`,
    [nextKey, target.id]
  );

  const updated = await findTargetById(target.id);
  notifyTargetUpsert(updated);
  return updated;
}

async function deleteTargetForUser(user, targetId) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  await pool.query(`DELETE FROM bot_targets WHERE id = $1`, [target.id]);
  notifyTargetDeleted({ id: target.id, botTokenId: target.botTokenId });
  return { id: target.id };
}

module.exports = {
  upsertBotHeartbeat,
  listTargetsForUser,
  listTargetsQueryForUser,
  getTargetByIdForUser,
  findTargetById,
  updateTargetNotesForUser,
  updateTargetCheckingStatusForUser,
  updateTargetKeyForUser,
  deleteTargetForUser,
};
