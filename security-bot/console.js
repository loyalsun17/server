#!/usr/bin/env node
/**
 * Interactive console agent — real-time WebSocket only (/api/bot/console).
 * Does not use bot.js heartbeat. bot.js keeps the slow (~10s) console path when
 * this process is not running.
 */
'use strict';

const { spawn } = require('child_process');
const os = require('os');

const CONFIG = {
  apiBase: process.env.BOTSERVER_API_BASE || 'http://localhost:4000/api',
  botToken: process.env.BOTSERVER_BOT_TOKEN || '',
};

const RECONNECT_MS = Number(process.env.BOTSERVER_CONSOLE_RECONNECT_MS) > 0
  ? Number(process.env.BOTSERVER_CONSOLE_RECONNECT_MS)
  : 2000;

const apiBase = String(CONFIG.apiBase).replace(/\/$/, '');
const token = String(CONFIG.botToken).trim();
const hostname = os.hostname();

function machineTargetKey() {
  let user = '';
  try {
    user = String(os.userInfo().username || '').trim();
  } catch {
    /* ignore */
  }
  return user ? `${hostname}#${user}` : hostname;
}

const targetKey = process.env.BOTSERVER_TARGET_KEY?.trim() || machineTargetKey();
const IS_WIN = process.platform === 'win32';

function childSpawnOptions(extra) {
  return IS_WIN ? { windowsHide: true, ...extra } : { ...extra };
}

function httpToWs(base) {
  if (base.startsWith('https://')) return `wss://${base.slice(8)}`;
  if (base.startsWith('http://')) return `ws://${base.slice(7)}`;
  return `ws://${base}`;
}

function consoleWebSocketUrl() {
  const wsBase = httpToWs(apiBase);
  const params = new URLSearchParams({
    token,
    targetKey,
  });
  return `${wsBase}/bot/console?${params.toString()}`;
}

function sendJson(ws, obj) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

let pendingInput = '';

function shellEnv() {
  return {
    ...process.env,
    PYTHONUNBUFFERED: '1',
  };
}

/** Prefer line-buffered child stdout when not attached to a TTY (pipe buffering). */
function spawnCommand(cmd) {
  if (IS_WIN) {
    return spawn(cmd, childSpawnOptions({ shell: true, cwd: process.cwd(), env: shellEnv() }));
  }
  if (process.platform === 'linux') {
    return spawn(
      'stdbuf',
      ['-oL', '-eL', 'sh', '-c', cmd],
      childSpawnOptions({ cwd: process.cwd(), env: shellEnv() })
    );
  }
  return spawn('sh', ['-c', cmd], childSpawnOptions({ cwd: process.cwd(), env: shellEnv() }));
}

function runShellLine(line, emit) {
  const cmd = line.trim();
  if (!cmd) return;

  if (/^cd(\s|$)/i.test(cmd)) {
    const dest =
      cmd.replace(/^cd\s*/i, '').trim().replace(/^["']|["']$/g, '') || os.homedir();
    try {
      process.chdir(dest);
      emit(`\r\n${process.cwd()}>\r\n`);
    } catch (e) {
      emit(`\r\n${e.message}\r\n`);
    }
    return;
  }

  const child = spawnCommand(cmd);
  child.stdout.on('data', (b) => emit(b.toString()));
  child.stderr.on('data', (b) => emit(b.toString()));
  child.on('error', (e) => emit(`\r\n${e.message}\r\n`));
  child.on('close', (code) => {
    if (code && code !== 0) emit(`\r\n[exit ${code}]\r\n`);
  });
}

function handleConsoleInput(ws, text) {
  const preview = String(text).replace(/\r?\n/g, ' ').trim();
  if (preview) sendJson(ws, { t: 'ack', d: preview });

  pendingInput += text;
  const lines = pendingInput.split(/\r?\n/);
  pendingInput = lines.pop() ?? '';
  const emit = (out) => sendJson(ws, { t: 'output', d: out });
  for (const line of lines) runShellLine(line, emit);
}

function handleWireMessage(ws, raw) {
  const text = typeof raw === 'string' ? raw : String(raw);
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    msg = { t: 'input', d: text };
  }
  if (!msg || typeof msg !== 'object') return;

  if (msg.t === 'hello') return;

  if (msg.t === 'userAttached') {
    sendJson(ws, {
      t: 'output',
      d: `\r\n[${hostname}] console ready (${process.cwd()}).\r\n`,
    });
    return;
  }

  if (msg.t === 'input' && typeof msg.d === 'string') {
    handleConsoleInput(ws, msg.d);
    return;
  }

  if (msg.t === 'error' && typeof msg.d === 'string') {
    process.stderr.write(`[console] ${msg.d}\n`);
  }
}

function runSession() {
  const url = consoleWebSocketUrl();
  return new Promise((resolve) => {
    const ws = new WebSocket(url);

    ws.onmessage = (ev) => {
      handleWireMessage(ws, ev.data);
    };

    ws.onclose = () => resolve();

    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  });
}

async function main() {
  if (!token) {
    process.exit(1);
  }
  for (;;) {
    try {
      await runSession();
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, RECONNECT_MS));
  }
}

main();
