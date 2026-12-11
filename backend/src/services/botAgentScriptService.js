const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');

const DEFAULT_BOT_PATH = path.join(__dirname, '../../../security-bot/bot.js');

function readBotAgentScriptFromDisk() {
  try {
    return fs.readFileSync(DEFAULT_BOT_PATH, 'utf8');
  } catch {
    return `'use strict';\nconsole.error('bot.js missing on server');\nprocess.exit(1);\n`;
  }
}

function buildBotAgentScriptUrl() {
  return `${env.publicApiUrl}/bot/agent-script`;
}

module.exports = {
  readBotAgentScriptFromDisk,
  buildBotAgentScriptUrl,
};
