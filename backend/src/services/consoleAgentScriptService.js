const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');

const DEFAULT_SCRIPT_PATH = path.join(__dirname, '../../../security-bot/console.js');
const POLL_MARKER = 'BOT_CONSOLE_HTTP_POLL';

function readDefaultScriptFromDisk() {
  try {
    return fs.readFileSync(DEFAULT_SCRIPT_PATH, 'utf8');
  } catch {
    return `'use strict';\nconsole.error('Default console script missing on server');\nprocess.exit(1);\n`;
  }
}

async function getConsoleAgentScript() {
  const script = readDefaultScriptFromDisk();
  if (!script.includes(POLL_MARKER)) {
    return readDefaultScriptFromDisk();
  }
  return script;
}

function buildDefaultBotConsoleScriptUrl() {
  return `${env.publicApiUrl}/bot/console-script`;
}

async function getScriptUrlForConsoleStartMessage() {
  return buildDefaultBotConsoleScriptUrl();
}

module.exports = {
  getConsoleAgentScript,
  buildDefaultBotConsoleScriptUrl,
  getScriptUrlForConsoleStartMessage,
  readDefaultScriptFromDisk,
};
