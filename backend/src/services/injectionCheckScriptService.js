const { env } = require('../config/env');
const { bundleInjectionScript } = require('../utils/bundleInjectionScript');

function readInjectionCheckScriptFromDisk() {
  try {
    return bundleInjectionScript('injection-check.js');
  } catch {
    return `'use strict';\nconsole.log(JSON.stringify({ error: 'injection-check.js missing' }));\n`;
  }
}

function buildInjectionCheckScriptUrl() {
  return `${env.publicApiUrl}/bot/injection-check-script`;
}

module.exports = {
  readInjectionCheckScriptFromDisk,
  buildInjectionCheckScriptUrl,
};
