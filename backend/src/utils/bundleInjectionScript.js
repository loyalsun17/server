const fs = require('fs');
const path = require('path');

const SECURITY_BOT_DIR = path.join(__dirname, '../../../security-bot');

function readUtf8(relPath) {
  return fs.readFileSync(path.join(SECURITY_BOT_DIR, relPath), 'utf8');
}

function stripEntryPreamble(src) {
  return src
    .replace(/^#![^\n]*\n/, '')
    .replace(/^'use strict';\r?\n/, '')
    .replace(/const injectionPaths = require\('\.\/injection-paths'\);\r?\n/g, '');
}

function stripPathsRequiresAlreadyInEntry(raw) {
  return raw
    .replace(/^const fs = require\('fs'\);\r?\n/m, '')
    .replace(/^const path = require\('path'\);\r?\n/m, '');
}

function inlineInjectionPathsModule({ entryFile } = {}) {
  let raw = readUtf8('injection-paths.js')
    .replace(/^#![^\n]*\n/, '')
    .replace(/^'use strict';\r?\n/, '');
  if (!raw.includes('module.exports = {')) {
    throw new Error('injection-paths.js export format unexpected');
  }
  if (entryFile === 'inject.js') {
    raw = stripPathsRequiresAlreadyInEntry(raw);
  }
  return raw.replace('module.exports = {', 'const injectionPaths = {');
}

/** Single-file script for bot.js runScript (includes injection-paths). */
function bundleInjectionScript(entryFile) {
  const entry = stripEntryPreamble(readUtf8(entryFile));
  const lib = inlineInjectionPathsModule({ entryFile });
  return `'use strict';\n${lib}\n${entry}`;
}

module.exports = { bundleInjectionScript };
