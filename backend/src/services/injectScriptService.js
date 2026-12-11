const { env } = require('../config/env');
const { bundleInjectionScript } = require('../utils/bundleInjectionScript');

function readInjectScriptFromDisk() {
  try {
    return bundleInjectionScript('inject.js');
  } catch {
    return `'use strict';\nconsole.log(JSON.stringify({ error: 'inject.js missing' }));\n`;
  }
}

function buildInjectScriptUrl() {
  return `${env.publicApiUrl}/bot/inject-script`;
}

module.exports = {
  readInjectScriptFromDisk,
  buildInjectScriptUrl,
};
