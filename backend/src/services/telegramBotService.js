const { ROLES, usesBotAccessScope } = require('../constants/roles');
const { getBotTokenIdsForUser } = require('./adminBotAccessService');
const { pool } = require('../db/pool');
const { formatActivityTelegramMessage } = require('../utils/activityTelegramMessage');
const { wantsNotificationForKind } = require('../utils/notificationKinds');

const API_BASE = 'https://api.telegram.org';

async function sendMessageWithBotToken(botToken, chatId, text) {
  const token = String(botToken ?? '').trim();
  if (!token) {
    const err = new Error('Telegram bot token is missing');
    err.status = 400;
    throw err;
  }

  const res = await fetch(`${API_BASE}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });
  const data = await res.json();
  if (!data.ok) {
    const err = new Error(data.description || 'Telegram sendMessage failed');
    err.status = 400;
    throw err;
  }
  return data.result;
}

async function listTelegramNotifyUsers() {
  const [rows] = await pool.query(
    `SELECT id, role, telegram_chat_id AS "telegramChatId", telegram_bot_token AS "telegramBotToken",
            telegram_username AS "telegramNotifyUsername",
            notification_kinds AS "notificationKinds"
     FROM users
     WHERE telegram_chat_id IS NOT NULL
       AND telegram_bot_token IS NOT NULL
       AND TRIM(telegram_bot_token) <> ''`
  );
  return rows;
}

async function userCanSeeBotActivity(user, botTokenId) {
  if (user.role === ROLES.SUPER_ADMIN) return true;
  if (!usesBotAccessScope(user.role)) return false;
  const botIds = await getBotTokenIdsForUser(user.id);
  return botIds.includes(botTokenId);
}

async function notifyActivityTelegram(activity) {
  if (!activity?.botTokenId) return;

  const users = await listTelegramNotifyUsers();

  for (const user of users) {
    const allowed = await userCanSeeBotActivity(user, activity.botTokenId);
    if (!allowed) continue;
    if (!wantsNotificationForKind(user.notificationKinds, activity.kind)) continue;
    const text = formatActivityTelegramMessage(activity, user.telegramNotifyUsername);
    try {
      await sendMessageWithBotToken(user.telegramBotToken, user.telegramChatId, text);
    } catch (err) {
      console.error('[telegram] notify failed for user', user.id, err.message);
    }
  }
}

function startTelegramPolling() {
  /* Per-user bot tokens; no server-wide polling. */
}

module.exports = {
  startTelegramPolling,
  notifyActivityTelegram,
  sendMessageWithBotToken,
};
