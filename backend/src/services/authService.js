const { findUserById } = require('./userService');
const { findUserForLogin, verifyUserTotp } = require('./accountService');
const { verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/jwt');
const { signTwoFactorToken, verifyTwoFactorToken } = require('../utils/twoFactorToken');
const { normalizeThemeAppearance } = require('../utils/themeAppearance');

function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.createdAt ?? row.created_at,
    updatedAt: row.updatedAt ?? row.updated_at,
    twoFactorEnabled: Boolean(row.totp_enabled),
    themeAppearance: normalizeThemeAppearance(row.themeAppearance ?? row.theme_appearance),
  };
}

async function login({ email, password }) {
  const user = await findUserForLogin(email);
  if (!user) {
    const err = new Error('Invalid email or password');
    err.status = 401;
    throw err;
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    const err = new Error('Invalid email or password');
    err.status = 401;
    throw err;
  }

  const publicUser = toPublicUser(user);

  if (user.totp_enabled && user.totp_secret) {
    return {
      requiresTwoFactor: true,
      twoFactorToken: signTwoFactorToken(publicUser.id),
      user: {
        id: publicUser.id,
        email: publicUser.email,
        name: publicUser.name,
      },
    };
  }

  const token = signToken({
    sub: String(publicUser.id),
    role: publicUser.role,
  });

  return { token, user: publicUser };
}

async function completeTwoFactorLogin({ twoFactorToken, code }) {
  const userId = verifyTwoFactorToken(twoFactorToken);
  const valid = await verifyUserTotp(userId, code);
  if (!valid) {
    const err = new Error('Invalid authentication code');
    err.status = 401;
    throw err;
  }

  const user = await findUserById(userId);
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const publicUser = {
    ...user,
    twoFactorEnabled: true,
  };

  const token = signToken({
    sub: String(publicUser.id),
    role: publicUser.role,
  });

  return { token, user: publicUser };
}

async function getSessionUser(userId) {
  const user = await findUserById(userId);
  if (!user) return null;
  return {
    ...user,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    themeAppearance: normalizeThemeAppearance(user.themeAppearance),
  };
}

module.exports = { login, completeTwoFactorLogin, getSessionUser, toPublicUser };
