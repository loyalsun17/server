const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

function signTwoFactorToken(userId) {
  return jwt.sign(
    { sub: String(userId), purpose: '2fa' },
    env.jwt.secret,
    { expiresIn: env.jwt.twoFactorExpiresIn }
  );
}

function verifyTwoFactorToken(token) {
  const payload = jwt.verify(token, env.jwt.secret);
  if (payload.purpose !== '2fa') {
    const err = new Error('Invalid two-factor session');
    err.status = 401;
    throw err;
  }
  return Number(payload.sub);
}

module.exports = { signTwoFactorToken, verifyTwoFactorToken };
