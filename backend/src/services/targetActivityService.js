const { pool } = require('../db/pool');
const { ROLES, usesBotAccessScope } = require('../constants/roles');
const { getBotTokenIdsForUser } = require('./adminBotAccessService');
const { notifyActivityCreated } = require('./targetEventsService');
const { TARGET_ONLINE_THRESHOLD_SEC } = require('../constants/targetPresence');

const ONLINE_THRESHOLD_SEC = TARGET_ONLINE_THRESHOLD_SEC;
const ACTIVITY_KINDS = new Set(['new', 'online', 'offline']);

function snapshotFromTarget(target) {
  return {
    botTokenId: target.botTokenId,
    targetId: target.id,
    botName: target.botName,
    hostname: target.hostname ?? target.targetKey,
    username: target.username,
    location: target.location,
    countryCode: target.countryCode,
  };
}

async function insertActivity(kind, target) {
  if (!ACTIVITY_KINDS.has(kind)) return null;
  const s = snapshotFromTarget(target);
  const [rows] = await pool.query(
    `INSERT INTO target_activities (
       kind, bot_token_id, target_id, bot_name, hostname, username, location, country_code, occurred_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     RETURNING id, kind, bot_token_id AS "botTokenId", target_id AS "targetId",
       bot_name AS "botName", hostname, username, location,
       TRIM(country_code) AS "countryCode", occurred_at AS "occurredAt"`,
    [
      kind,
      s.botTokenId,
      s.targetId,
      s.botName,
      s.hostname,
      s.username,
      s.location,
      s.countryCode,
    ]
  );
  const activity = rows[0] ?? null;
  if (activity) {
    notifyActivityCreated(activity);
    const { notifyActivityTelegram } = require('./telegramBotService');
    void notifyActivityTelegram(activity);
  }
  return activity;
}

async function findTargetRowBeforeUpsert(botTokenId, targetKey) {
  const [rows] = await pool.query(
    `SELECT id, last_seen_at AS "lastSeenAt", presence_status AS "presenceStatus"
     FROM bot_targets
     WHERE bot_token_id = $1 AND target_key = $2 LIMIT 1`,
    [botTokenId, targetKey]
  );
  return rows[0] ?? null;
}

async function setPresenceOnline(targetId) {
  await pool.query(
    `UPDATE bot_targets SET presence_status = 'online', updated_at = NOW() WHERE id = $1`,
    [targetId]
  );
}

async function recordHeartbeatActivities(existingRow, target) {
  if (!existingRow) {
    await insertActivity('new', target);
    await setPresenceOnline(target.id);
    return;
  }

  // Only notify "online" when presence was offline (same flag Telegram/UI use).
  // Late heartbeats must not spam "online" while presence is already online.
  const wasOffline =
    existingRow.presenceStatus === 'offline' || existingRow.presenceStatus == null;

  if (wasOffline) {
    await insertActivity('online', target);
  }
  await setPresenceOnline(target.id);
}

async function runTargetPresenceSweep() {
  const [rows] = await pool.query(
    `SELECT t.id
     FROM bot_targets t
     WHERE t.last_seen_at < NOW() - ($1 * INTERVAL '1 second')
       AND COALESCE(t.presence_status, 'offline') = 'online'`,
    [ONLINE_THRESHOLD_SEC]
  );

  for (const row of rows) {
    const { findTargetById } = require('./targetService');
    const target = await findTargetById(row.id);
    if (!target) continue;
    await pool.query(
      `UPDATE bot_targets SET presence_status = 'offline', updated_at = NOW() WHERE id = $1`,
      [row.id]
    );
    await insertActivity('offline', target);
  }
}

function accessFilterSql(user, params) {
  if (user.role === ROLES.SUPER_ADMIN) return '1 = 1';
  if (!usesBotAccessScope(user.role)) return '1 = 0';
  params.push(user.id);
  return `a.bot_token_id IN (
    SELECT bot_token_id FROM admin_bot_access WHERE user_id = $${params.length}
  )`;
}

async function listActivitiesForUser(user, { page = 1, pageSize = 10, q = '', kind = '' }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeSize = Math.min(50, Math.max(1, Number(pageSize) || 10));
  const offset = (safePage - 1) * safeSize;

  const params = [];
  const where = [accessFilterSql(user, params)];
  if (kind && ACTIVITY_KINDS.has(kind)) {
    params.push(kind);
    where.push(`a.kind = $${params.length}`);
  }
  const query = String(q ?? '').trim();
  if (query) {
    params.push(`%${query.toLowerCase()}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(a.bot_name) LIKE ${p} OR LOWER(a.hostname) LIKE ${p} OR LOWER(COALESCE(a.username, '')) LIKE ${p} OR LOWER(COALESCE(a.location, '')) LIKE ${p})`
    );
  }

  const whereSql = where.join(' AND ');

  const [countRows] = await pool.query(
    `SELECT COUNT(*)::int AS total FROM target_activities a WHERE ${whereSql}`,
    params
  );
  const total = countRows[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));

  const listParams = [...params, safeSize, offset];
  const [rows] = await pool.query(
    `SELECT a.id, a.kind, a.bot_token_id AS "botTokenId", a.target_id AS "targetId",
            a.bot_name AS "botName", a.hostname, a.username, a.location,
            TRIM(a.country_code) AS "countryCode", a.occurred_at AS "occurredAt"
     FROM target_activities a
     WHERE ${whereSql}
     ORDER BY a.occurred_at DESC, a.id DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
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

module.exports = {
  recordHeartbeatActivities,
  runTargetPresenceSweep,
  listActivitiesForUser,
  findTargetRowBeforeUpsert,
};
