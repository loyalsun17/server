const { pool } = require('../db/pool');

async function getBotTokenIdsForUser(userId) {
  const [rows] = await pool.query(
    `SELECT bot_token_id AS "botTokenId"
     FROM admin_bot_access
     WHERE user_id = $1
     ORDER BY bot_token_id ASC`,
    [userId]
  );
  return rows.map((r) => r.botTokenId);
}

async function getBotAccessMapForUserIds(userIds) {
  if (userIds.length === 0) return new Map();
  const [rows] = await pool.query(
    `SELECT user_id AS "userId", bot_token_id AS "botTokenId"
     FROM admin_bot_access
     WHERE user_id = ANY($1::int[])
     ORDER BY user_id, bot_token_id`,
    [userIds]
  );
  const map = new Map();
  for (const row of rows) {
    const list = map.get(row.userId) ?? [];
    list.push(row.botTokenId);
    map.set(row.userId, list);
  }
  return map;
}

async function validateBotTokenIds(botTokenIds) {
  if (!Array.isArray(botTokenIds) || botTokenIds.length === 0) return;
  const ids = [...new Set(botTokenIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (ids.length !== botTokenIds.length) {
    const err = new Error('Invalid bot token ids');
    err.status = 400;
    throw err;
  }
  const [rows] = await pool.query(
    `SELECT id FROM bot_tokens WHERE id = ANY($1::int[])`,
    [ids]
  );
  if (rows.length !== ids.length) {
    const err = new Error('One or more bot tokens not found');
    err.status = 400;
    throw err;
  }
  return ids;
}

async function setAdminBotAccess(userId, botTokenIds) {
  const ids = botTokenIds?.length ? await validateBotTokenIds(botTokenIds) : [];
  await pool.query('DELETE FROM admin_bot_access WHERE user_id = $1', [userId]);
  if (ids.length === 0) return [];
  for (const botTokenId of ids) {
    await pool.query(
      `INSERT INTO admin_bot_access (user_id, bot_token_id) VALUES ($1, $2)`,
      [userId, botTokenId]
    );
  }
  return ids;
}

async function clearAdminBotAccess(userId) {
  await pool.query('DELETE FROM admin_bot_access WHERE user_id = $1', [userId]);
}

module.exports = {
  getBotTokenIdsForUser,
  getBotAccessMapForUserIds,
  setAdminBotAccess,
  clearAdminBotAccess,
  validateBotTokenIds,
};
