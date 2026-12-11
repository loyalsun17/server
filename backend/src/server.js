const http = require('http');
const { createApp } = require('./app');
const { env } = require('./config/env');
const { attachTargetConsoleWebSocket } = require('./services/targetConsoleService');
const { initDatabase } = require('./db');
const { warmNetworkStats } = require('./services/systemMetricsService');
const { runTargetPresenceSweep } = require('./services/targetActivityService');
const { startTelegramPolling } = require('./services/telegramBotService');

async function main() {
  await initDatabase();
  await warmNetworkStats();
  const app = createApp();
  const server = http.createServer(app);
  attachTargetConsoleWebSocket(server);
  setInterval(() => {
    runTargetPresenceSweep().catch((err) => {
      console.error('[targets] presence sweep failed', err);
    });
  }, 10_000);
  startTelegramPolling();
  server.listen(env.port, env.host, () => {
    console.log(`API listening on http://${env.host}:${env.port} (try http://<this-machine-ip>:${env.port}/api)`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
