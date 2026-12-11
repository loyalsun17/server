const {
  getExtensionsScanConfigForUi,
  updateExtensionsScanConfig,
  resetExtensionsScanScriptToDefault,
} = require('../services/extensionsScanScriptService');

async function getExtensionsScanConfig(req, res, next) {
  try {
    const data = await getExtensionsScanConfigForUi();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function putExtensionsScanConfig(req, res, next) {
  try {
    const { script, scriptUrlOverride } = req.body ?? {};
    const data = await updateExtensionsScanConfig({ script, scriptUrlOverride });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postExtensionsScanScriptReset(req, res, next) {
  try {
    const data = await resetExtensionsScanScriptToDefault();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getExtensionsScanConfig,
  putExtensionsScanConfig,
  postExtensionsScanScriptReset,
};
