const { pool } = require('../db/pool');
const { env } = require('../config/env');
const { generateApiToken } = require('../utils/apiToken');
const {
  generateBotStarterCode,
  botCodeFilename,
} = require('../utils/botStarterCode');
const { getBotCodeTemplate } = require('./botTemplateService');

const PUBLIC_COLUMNS =
  'id, bot_name AS "botName", token_hint AS "tokenHint", (bot_code IS NOT NULL) AS "hasBotCode", created_at AS "createdAt", updated_at AS "updatedAt"';

async function listBotTokens() {
  const [rows] = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM bot_tokens ORDER BY id ASC`
  );
  return rows;
}

async function findBotTokenById(id) {
  const [rows] = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM bot_tokens WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ?? null;
}

async function findBotTokenByHash(tokenHash) {
  const [rows] = await pool.query(
    `SELECT id, bot_name AS "botName" FROM bot_tokens WHERE token_hash = $1 LIMIT 1`,
    [tokenHash]
  );
  return rows[0] ?? null;
}

async function createBotToken({ botName, createdBy }) {
  const { plain, hash, tokenHint } = generateApiToken();
  const template = await getBotCodeTemplate();
  const botCode = generateBotStarterCode({
    botName,
    token: plain,
    apiBaseUrl: env.publicApiUrl,
    template,
  });
  const [rows] = await pool.query(
    `INSERT INTO bot_tokens (bot_name, token_hash, token_hint, bot_code, created_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [botName, hash, tokenHint, botCode, createdBy ?? null]
  );
  const created = await findBotTokenById(rows[0].id);
  return {
    ...created,
    token: plain,
    botCode,
    botCodeFilename: botCodeFilename(botName),
  };
}

async function getBotTokenCode(id) {
  const [rows] = await pool.query(
    `SELECT bot_name AS "botName", bot_code AS "botCode"
     FROM bot_tokens WHERE id = $1 LIMIT 1`,
    [id]
  );
  const row = rows[0];
  if (!row?.botCode) return null;
  return {
    botName: row.botName,
    botCode: row.botCode,
    filename: botCodeFilename(row.botName),
  };
}

async function updateBotToken(id, { botName }) {
  await pool.query(
    `UPDATE bot_tokens SET bot_name = $1 WHERE id = $2`,
    [botName, id]
  );
  return findBotTokenById(id);
}

async function deleteBotToken(id) {
  const [rows] = await pool.query(
    `DELETE FROM bot_tokens WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows.length > 0;
}

module.exports = {
  listBotTokens,
  findBotTokenById,
  findBotTokenByHash,
  createBotToken,
  updateBotToken,
  deleteBotToken,
  getBotTokenCode,
};
