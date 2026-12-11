const { INJECTION_TARGETS } = require('../config/injectionTargets');
const {
  getSystemSettings,
  updateAutoInjectionSettings,
} = require('../services/systemSettingsService');

async function getAdminSettings(req, res, next) {
  try {
    const settings = await getSystemSettings();
    res.json({
      data: {
        ...settings,
        injectionTargets: INJECTION_TARGETS,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function patchAdminSettings(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const settings = await updateAutoInjectionSettings(req.user.id, {
      autoInjectionEnabled: body.autoInjectionEnabled,
      autoInjectionApps: body.autoInjectionApps,
    });
    res.json({
      data: {
        ...settings,
        injectionTargets: INJECTION_TARGETS,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getAdminSettings, patchAdminSettings };
