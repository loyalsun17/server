const {
  getAccountSecurity,
  changePassword,
  setupTwoFactor,
  confirmTwoFactor,
  disableTwoFactor,
  saveTelegramSettings,
  clearTelegramSettings,
  saveNotificationPreferences,
  saveThemeAppearance,
} = require('../services/accountService');

async function getSecurity(req, res, next) {
  try {
    const data = await getAccountSecurity(req.user.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postChangePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body ?? {};
    if (!currentPassword || !newPassword) {
      const err = new Error('currentPassword and newPassword are required');
      err.status = 400;
      throw err;
    }
    await changePassword(req.user.id, { currentPassword, newPassword });
    res.json({ data: { ok: true } });
  } catch (err) {
    next(err);
  }
}

async function postTwoFactorSetup(req, res, next) {
  try {
    const data = await setupTwoFactor(req.user.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTwoFactorConfirm(req, res, next) {
  try {
    const { code } = req.body ?? {};
    if (!code) {
      const err = new Error('code is required');
      err.status = 400;
      throw err;
    }
    await confirmTwoFactor(req.user.id, code);
    res.json({ data: { ok: true } });
  } catch (err) {
    next(err);
  }
}

async function postTwoFactorDisable(req, res, next) {
  try {
    const { password, code } = req.body ?? {};
    if (!password || !code) {
      const err = new Error('password and code are required');
      err.status = 400;
      throw err;
    }
    await disableTwoFactor(req.user.id, { password, code });
    res.json({ data: { ok: true } });
  } catch (err) {
    next(err);
  }
}

async function putTelegramSettings(req, res, next) {
  try {
    const { botToken, chatId, notifyUsername } = req.body ?? {};
    if (chatId === undefined || chatId === null || String(chatId).trim() === '') {
      const err = new Error('chatId is required');
      err.status = 400;
      throw err;
    }
    const data = await saveTelegramSettings(req.user.id, {
      botToken,
      chatId,
      notifyUsername,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function putNotificationPreferences(req, res, next) {
  try {
    const { new: notifyNew, online, offline } = req.body ?? {};
    const data = await saveNotificationPreferences(req.user.id, {
      new: notifyNew,
      online,
      offline,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function putThemeAppearance(req, res, next) {
  try {
    const { appearance } = req.body ?? {};
    if (appearance !== 'light' && appearance !== 'dark') {
      const err = new Error('appearance must be "light" or "dark"');
      err.status = 400;
      throw err;
    }
    const data = await saveThemeAppearance(req.user.id, appearance);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function deleteTelegramSettings(req, res, next) {
  try {
    await clearTelegramSettings(req.user.id);
    res.json({ data: { ok: true } });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSecurity,
  postChangePassword,
  postTwoFactorSetup,
  postTwoFactorConfirm,
  postTwoFactorDisable,
  putTelegramSettings,
  deleteTelegramSettings,
  putNotificationPreferences,
  putThemeAppearance,
};
