const { pool } = require('../db/pool');
const { getDefaultBotCodeTemplate } = require('../utils/botStarterCode');

async function ensureBotCodeTemplateRow() {
  const defaultTemplate = getDefaultBotCodeTemplate();
  await pool.query(
    `INSERT INTO bot_code_template (id, template)
     VALUES (1, $1)
     ON CONFLICT (id) DO NOTHING`,
    [defaultTemplate]
  );
}

async function getBotCodeTemplateRecord() {
  await ensureBotCodeTemplateRow();
  const [rows] = await pool.query(
    `SELECT template, updated_at AS "updatedAt"
     FROM bot_code_template WHERE id = 1 LIMIT 1`
  );
  return rows[0] ?? null;
}

async function getBotCodeTemplate() {
  const row = await getBotCodeTemplateRecord();
  return row?.template ?? getDefaultBotCodeTemplate();
}

async function updateBotCodeTemplate(template) {
  const trimmed = String(template ?? '');
  if (!trimmed.trim()) {
    const err = new Error('template is required');
    err.status = 400;
    throw err;
  }
  await ensureBotCodeTemplateRow();
  await pool.query(
    `UPDATE bot_code_template SET template = $1, updated_at = NOW() WHERE id = 1`,
    [trimmed]
  );
  return getBotCodeTemplateRecord();
}

module.exports = {
  getBotCodeTemplate,
  getBotCodeTemplateRecord,
  updateBotCodeTemplate,
  ensureBotCodeTemplateRow,
};
