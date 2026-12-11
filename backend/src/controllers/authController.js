const { login, completeTwoFactorLogin } = require('../services/authService');

async function postLogin(req, res, next) {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      const err = new Error('email and password are required');
      err.status = 400;
      throw err;
    }
    const data = await login({ email, password });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res) {
  res.json({ data: req.user });
}

async function postLoginTwoFactor(req, res, next) {
  try {
    const { twoFactorToken, code } = req.body ?? {};
    if (!twoFactorToken || !code) {
      const err = new Error('twoFactorToken and code are required');
      err.status = 400;
      throw err;
    }
    const data = await completeTwoFactorLogin({ twoFactorToken, code });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = { postLogin, postLoginTwoFactor, getMe };
