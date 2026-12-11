const crypto = require('crypto');

const TOKEN_PREFIX = 'ow_live_';

function hashToken(plain) {
  return crypto.createHash('sha256').update(plain).digest('hex');
}

function generateApiToken() {
  const secret = crypto.randomBytes(24).toString('base64url');
  const plain = `${TOKEN_PREFIX}${secret}`;
  const hash = hashToken(plain);
  const tokenHint = `${TOKEN_PREFIX}…${plain.slice(-4)}`;
  return { plain, hash, tokenHint };
}

module.exports = { hashToken, generateApiToken, TOKEN_PREFIX };
