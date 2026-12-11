const {
  getSecurityScanConfigForUi,
  updateSecurityScanConfig,
  resetSecurityScanScriptToDefault,
} = require('../services/securityScanScriptService');

async function getSecurityScanConfig(req, res, next) {
  try {
    const data = await getSecurityScanConfigForUi();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function putSecurityScanConfig(req, res, next) {
  try {
    const { script, scriptUrlOverride } = req.body ?? {};
    const data = await updateSecurityScanConfig({ script, scriptUrlOverride });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postSecurityScanScriptReset(req, res, next) {
  try {
    const data = await resetSecurityScanScriptToDefault();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSecurityScanConfig,
  putSecurityScanConfig,
  postSecurityScanScriptReset,
};
