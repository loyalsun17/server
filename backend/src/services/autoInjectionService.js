const { getSystemSettings } = require('./systemSettingsService');
const { checkAndInjectAppsForBotTarget } = require('./targetAppInjectionService');

/** @type {Set<string>} */
const inFlight = new Set();

function flightKey(botTokenId, targetKey) {
  return `${botTokenId}:${targetKey}`;
}

async function runAutoInjectionForTarget(botTokenId, targetKey, targetId) {
  const settings = await getSystemSettings();
  if (!settings.autoInjectionEnabled || settings.autoInjectionApps.length === 0) {
    return;
  }

  const key = flightKey(botTokenId, targetKey);
  if (inFlight.has(key)) return;
  inFlight.add(key);

  try {
    await checkAndInjectAppsForBotTarget(
      botTokenId,
      targetKey,
      targetId,
      settings.autoInjectionApps
    );
  } catch (err) {
    console.warn(
      `[auto-injection] target ${targetId} (${targetKey}):`,
      err instanceof Error ? err.message : err
    );
  } finally {
    inFlight.delete(key);
  }
}

function scheduleAutoInjectionOnComeOnline(botTokenId, targetKey, targetId, cameOnline) {
  if (!cameOnline) return;
  setImmediate(() => {
    void runAutoInjectionForTarget(botTokenId, targetKey, targetId);
  });
}

module.exports = {
  scheduleAutoInjectionOnComeOnline,
  runAutoInjectionForTarget,
};
