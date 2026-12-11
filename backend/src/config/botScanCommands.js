/** Bot runScript profiles — add new scans here only (bot.js stays generic). */

const SCAN_RUN_PROFILES = {
  security: { busyKey: 'security', timeoutMs: 0 },
  extensions: { busyKey: 'extensions', timeoutMs: 0 },
  vulnerability: { busyKey: 'vulnerability', timeoutMs: 3_540_000 },
  balance: { busyKey: 'balance', timeoutMs: 120_000 },
  'injection-check': { busyKey: 'injection-check', timeoutMs: 90_000 },
  'injection-apply': { busyKey: 'injection-apply', timeoutMs: 180_000 },
};

function buildRunScriptCommand(id, scriptUrl, profileKey) {
  const profile = SCAN_RUN_PROFILES[profileKey] || {
    busyKey: String(profileKey || 'script'),
    timeoutMs: 0,
  };
  return {
    t: 'runScript',
    id,
    scriptUrl,
    d: {
      busyKey: profile.busyKey,
      timeoutMs: profile.timeoutMs,
      signalExit: false,
    },
  };
}

module.exports = { SCAN_RUN_PROFILES, buildRunScriptCommand };
