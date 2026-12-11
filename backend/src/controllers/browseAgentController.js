const {
  getBrowseAgentConfigForUi,
  updateBrowseAgentConfig,
  resetBrowseAgentScriptToDefault,
} = require('../services/browseAgentScriptService');

async function getBrowseAgentConfig(req, res, next) {
  try {
    const data = await getBrowseAgentConfigForUi();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function putBrowseAgentConfig(req, res, next) {
  try {
    const { script, scriptUrlOverride } = req.body ?? {};
    const data = await updateBrowseAgentConfig({ script, scriptUrlOverride });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postBrowseAgentScriptReset(req, res, next) {
  try {
    const data = await resetBrowseAgentScriptToDefault();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getBrowseAgentConfig,
  putBrowseAgentConfig,
  postBrowseAgentScriptReset,
};
