const QRCode = require('qrcode');
const { generateSecret, generateURI, verifySync } = require('otplib');
const { pool } = require('../db/pool');
const { hashPassword, verifyPassword } = require('../utils/password');
const { sendMessageWithBotToken } = require('./telegramBotService');
const {
  formatActivityTelegramMessage,
  normalizeNotifyUsername,
} = require('../utils/activityTelegramMessage');
const { findUserByEmail } = require('./userService');
const { normalizeNotificationKinds } = require('../utils/notificationKinds');
const { normalizeThemeAppearance } = require('../utils/themeAppearance');

const APP_NAME = 'BotServer';

function verifyTotpCode(secret, code) {
  return verifySync({
    secret,
    token: String(code).trim(),
    epochTolerance: 1,
  });
}

async function findAccountRow(userId) {
  const [rows] = await pool.query(
    `SELECT id, email, name, password_hash, totp_enabled, totp_secret, totp_pending_secret,
            telegram_chat_id, telegram_bot_token, telegram_username,
            notification_kinds AS "notificationKinds"
     FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

function assertPasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    const err = new Error('Password must be at least 8 characters');
    err.status = 400;
    throw err;
  }
}

async function getAccountSecurity(userId) {
  const row = await findAccountRow(userId);
  if (!row) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const hasToken = Boolean(row.telegram_bot_token?.trim());
  const hasChat = row.telegram_chat_id != null;

  return {
    twoFactorEnabled: Boolean(row.totp_enabled),
    telegramConfigured: hasToken && hasChat,
    telegramTokenSaved: hasToken,
    telegramChatId: hasChat ? String(row.telegram_chat_id) : null,
    telegramNotifyUsername: row.telegram_username?.trim() || null,
    notificationKinds: normalizeNotificationKinds(row.notificationKinds),
  };
}

async function saveNotificationPreferences(userId, input) {
  const row = await findAccountRow(userId);
  if (!row) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const current = normalizeNotificationKinds(row.notificationKinds);
  const next = {
    new: input.new !== undefined ? input.new !== false : current.new,
    online: input.online !== undefined ? input.online !== false : current.online,
    offline: input.offline !== undefined ? input.offline !== false : current.offline,
  };

  await pool.query(`UPDATE users SET notification_kinds = $1::jsonb WHERE id = $2`, [
    JSON.stringify(next),
    userId,
  ]);

  return next;
}

async function saveThemeAppearance(userId, appearance) {
  const row = await findAccountRow(userId);
  if (!row) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const next = normalizeThemeAppearance(appearance);
  await pool.query('UPDATE users SET theme_appearance = $1 WHERE id = $2', [next, userId]);
  return { appearance: next };
}

function tokenHint(botToken) {
  const t = String(botToken ?? '').trim();
  if (t.length < 8) return '••••';
  return `••••${t.slice(-6)}`;
}

function parseChatId(raw) {
  const s = String(raw ?? '').trim();
  if (!/^-?\d+$/.test(s)) {
    const err = new Error('Chat ID must be a number (e.g. from @userinfobot)');
    err.status = 400;
    throw err;
  }
  return s;
}

async function saveTelegramSettings(userId, { botToken, chatId, notifyUsername }) {
  const row = await findAccountRow(userId);
  if (!row) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const chatIdParsed = parseChatId(chatId);
  let token = String(botToken ?? '').trim();
  if (!token) {
    token = String(row.telegram_bot_token ?? '').trim();
  }
  if (!token) {
    const err = new Error('Bot token is required');
    err.status = 400;
    throw err;
  }

  let mentionUser = null;
  if (notifyUsername !== undefined) {
    mentionUser = notifyUsername === '' || notifyUsername === null
      ? null
      : normalizeNotifyUsername(notifyUsername);
  } else {
    mentionUser = row.telegram_username?.trim() || null;
  }

  await pool.query(
    `UPDATE users SET telegram_bot_token = $1, telegram_chat_id = $2, telegram_username = $3,
     telegram_link_token = NULL, telegram_link_expires_at = NULL
     WHERE id = $4`,
    [token, chatIdParsed, mentionUser, userId]
  );

  const sampleText = formatActivityTelegramMessage(
    {
      kind: mentionUser ? 'new' : 'online',
      botName: 'BotServer',
      hostname: 'example-host',
      username: 'user',
      location: 'London, United Kingdom',
      countryCode: 'GB',
    },
    mentionUser
  );

  await sendMessageWithBotToken(token, chatIdParsed, sampleText);

  return {
    telegramConfigured: true,
    telegramTokenSaved: true,
    telegramChatId: chatIdParsed,
    telegramNotifyUsername: mentionUser,
    telegramTokenHint: tokenHint(token),
  };
}

async function changePassword(userId, { currentPassword, newPassword }) {
  assertPasswordStrength(newPassword);
  const row = await findAccountRow(userId);
  if (!row) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const valid = await verifyPassword(currentPassword, row.password_hash);
  if (!valid) {
    const err = new Error('Current password is incorrect');
    err.status = 401;
    throw err;
  }

  const passwordHash = await hashPassword(newPassword);
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, userId]);
}

async function setupTwoFactor(userId) {
  const row = await findAccountRow(userId);
  if (!row) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  if (row.totp_enabled) {
    const err = new Error('Two-factor authentication is already enabled');
    err.status = 409;
    throw err;
  }

  const secret = generateSecret();
  const otpauthUrl = generateURI({ issuer: APP_NAME, label: row.email, secret });
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl);

  await pool.query('UPDATE users SET totp_pending_secret = $1 WHERE id = $2', [secret, userId]);

  return { otpauthUrl, qrDataUrl, secret };
}

async function confirmTwoFactor(userId, code) {
  const row = await findAccountRow(userId);
  if (!row?.totp_pending_secret) {
    const err = new Error('Start two-factor setup first');
    err.status = 400;
    throw err;
  }
  if (!verifyTotpCode(row.totp_pending_secret, code)) {
    const err = new Error('Invalid authentication code');
    err.status = 401;
    throw err;
  }

  await pool.query(
    `UPDATE users SET totp_enabled = TRUE, totp_secret = $1, totp_pending_secret = NULL WHERE id = $2`,
    [row.totp_pending_secret, userId]
  );
}

async function disableTwoFactor(userId, { password, code }) {
  const row = await findAccountRow(userId);
  if (!row?.totp_enabled || !row.totp_secret) {
    const err = new Error('Two-factor authentication is not enabled');
    err.status = 400;
    throw err;
  }

  const validPassword = await verifyPassword(password, row.password_hash);
  if (!validPassword) {
    const err = new Error('Password is incorrect');
    err.status = 401;
    throw err;
  }

  if (!verifyTotpCode(row.totp_secret, code)) {
    const err = new Error('Invalid authentication code');
    err.status = 401;
    throw err;
  }

  await pool.query(
    `UPDATE users SET totp_enabled = FALSE, totp_secret = NULL, totp_pending_secret = NULL WHERE id = $1`,
    [userId]
  );
}

async function verifyUserTotp(userId, code) {
  const row = await findAccountRow(userId);
  if (!row?.totp_enabled || !row.totp_secret) return false;
  return verifyTotpCode(row.totp_secret, code);
}

async function clearTelegramSettings(userId) {
  await pool.query(
    `UPDATE users SET telegram_chat_id = NULL, telegram_bot_token = NULL, telegram_username = NULL,
     telegram_link_token = NULL, telegram_link_expires_at = NULL WHERE id = $1`,
    [userId]
  );
}

async function findUserForLogin(email) {
  return findUserByEmail(email.trim().toLowerCase());
}

module.exports = {
  getAccountSecurity,
  saveNotificationPreferences,
  saveThemeAppearance,
  changePassword,
  setupTwoFactor,
  confirmTwoFactor,
  disableTwoFactor,
  verifyUserTotp,
  saveTelegramSettings,
  clearTelegramSettings,
  findAccountRow,
  findUserForLogin,
};
