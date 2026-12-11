#!/usr/bin/env node
/** Started by bot.js (downloads this script from the server). Standalone: set env or edit CONFIG. */

const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CONFIG = {
  apiBase: process.env.BOTSERVER_API_BASE || 'http://localhost:4000/api',
  botToken: process.env.BOTSERVER_BOT_TOKEN || '',
};

const apiBase = CONFIG.apiBase.replace(/\/$/, '');
const token = CONFIG.botToken.trim();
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
const isWin = process.platform === 'win32';

const wsBase = apiBase.startsWith('https://')
  ? `wss://${apiBase.slice(8)}`
  : `ws://${apiBase.replace(/^http:\/\//, '')}`;
const browseUrl = `${wsBase}/bot/browse?token=${encodeURIComponent(token)}&targetKey=${encodeURIComponent(targetKey)}`;

function wsSend(ws, obj) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(obj));
}

const FETCH_CHUNK_BYTES = 192 * 1024;
const READ_MAX_BYTES = 512 * 1024;

function statEntry(fullPath, isDir) {
  try {
    const st = fs.statSync(fullPath);
    const created =
      st.birthtime && st.birthtime.getTime() > 0 ? st.birthtime : st.ctime;
    return {
      createdAt: created.toISOString(),
      modifiedAt: st.mtime.toISOString(),
      size: isDir ? null : st.size,
    };
  } catch {
    return { createdAt: null, modifiedAt: null, size: null };
  }
}

function listWindowsDrives() {
  const entries = [];
  for (let code = 65; code <= 90; code++) {
    const drive = `${String.fromCharCode(code)}:\\`;
    try {
      fs.accessSync(drive);
      entries.push({
        name: drive,
        dir: true,
        createdAt: null,
        modifiedAt: null,
        size: null,
      });
    } catch {
      /* not mounted */
    }
  }
  return { path: '', entries, driveRoot: true };
}

function sanitizeWinPath(raw) {
  let s = String(raw ?? '')
    .trim()
    .replace(/\//g, '\\');
  if (!s) return '';
  // C::\ or C:: → C:\
  s = s.replace(/^([A-Za-z])::\\?/i, (_, letter) => `${letter}:\\`);
  // C:\:\ or C:\: → C:\
  s = s.replace(/^([A-Za-z]:)\\:+\\?/i, '$1\\');
  s = path.win32.normalize(s);
  if (/^[A-Za-z]:\\:$/i.test(s)) s = s.slice(0, 3);
  if (/^[A-Za-z]:$/i.test(s)) s = `${s}\\`;
  return s;
}

function normalizeRequestPath(requestPath) {
  const raw = typeof requestPath === 'string' ? requestPath.trim() : '';
  if (!raw) return '';
  if (isWin) return sanitizeWinPath(raw);
  // Unix: repair Windows-mangled paths (e.g. \home\sstar/Documents → /home/sstar/Documents).
  return path.resolve(raw.replace(/\\/g, '/'));
}

function listPath(requestPath) {
  const normalized = normalizeRequestPath(requestPath);

  if (isWin && normalized === '') {
    return listWindowsDrives();
  }

  const dirPath = normalized || os.homedir();

  const entries = fs.readdirSync(dirPath, { withFileTypes: true }).map((d) => {
    const full = path.join(dirPath, d.name);
    const meta = statEntry(full, d.isDirectory());
    return {
      name: d.name,
      dir: d.isDirectory(),
      createdAt: meta.createdAt,
      modifiedAt: meta.modifiedAt,
      size: meta.size,
    };
  });

  return { path: dirPath, entries };
}

function readFilePreview(requestPath, maxBytes) {
  const filePath = normalizeRequestPath(requestPath);
  if (!filePath) throw new Error('Path is required');
  const st = fs.statSync(filePath);
  if (!st.isFile()) throw new Error('Not a file');
  const limit = Math.min(Math.max(Number(maxBytes) || READ_MAX_BYTES, 1), READ_MAX_BYTES);
  const toRead = Math.min(st.size, limit);
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(toRead);
    fs.readSync(fd, buf, 0, toRead, 0);
    return {
      size: st.size,
      truncated: st.size > toRead,
      data: buf.toString('base64'),
    };
  } finally {
    fs.closeSync(fd);
  }
}

function runCmd(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error((stderr || `${cmd} failed`).trim().slice(0, 500)));
    });
  });
}

/** Pack a folder to a temp .zip (no npm deps — uses OS zip/tar/ditto). */
async function archiveDirectoryToZip(dirPath, outZip) {
  const parent = path.dirname(dirPath);
  const base = path.basename(dirPath);
  if (isWin) {
    await runCmd('tar.exe', ['-a', '-cf', outZip, '-C', parent, base], { windowsHide: true });
    return;
  }
  try {
    await runCmd('zip', ['-r', '-q', outZip, base], { cwd: parent });
    return;
  } catch {
    /* try macOS ditto */
  }
  if (process.platform === 'darwin') {
    await runCmd('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', dirPath, outZip]);
    return;
  }
  throw new Error('Could not archive folder (zip not available on this system)');
}

function streamLocalFileToWs(ws, id, filePath, cleanup) {
  let st;
  try {
    st = fs.statSync(filePath);
  } catch (err) {
    if (cleanup) cleanup();
    throw err;
  }
  wsSend(ws, { t: 'fetch_start', id, d: { size: st.size } });

  const stream = fs.createReadStream(filePath, { highWaterMark: FETCH_CHUNK_BYTES });
  stream.on('data', (chunk) => {
    wsSend(ws, { t: 'fetch_chunk', id, d: chunk.toString('base64') });
  });
  stream.on('end', () => {
    wsSend(ws, { t: 'fetch_end', id });
    if (cleanup) cleanup();
  });
  stream.on('error', (err) => {
    if (cleanup) cleanup();
    wsSend(ws, {
      t: 'error',
      id,
      d: err instanceof Error ? err.message : 'Read failed',
    });
  });
}

function streamFileToWs(ws, id, requestPath) {
  const filePath = normalizeRequestPath(requestPath);
  if (!filePath) throw new Error('Path is required');
  const st = fs.statSync(filePath);
  if (st.isFile()) {
    streamLocalFileToWs(ws, id, filePath);
    return;
  }
  if (!st.isDirectory()) throw new Error('Not a file or folder');

  const tmpZip = path.join(os.tmpdir(), `browse-folder-${crypto.randomUUID()}.zip`);
  const cleanup = () => {
    try {
      fs.unlinkSync(tmpZip);
    } catch {
      /* ignore */
    }
  };

  void archiveDirectoryToZip(filePath, tmpZip)
    .then(() => {
      streamLocalFileToWs(ws, id, tmpZip, cleanup);
    })
    .catch((err) => {
      cleanup();
      wsSend(ws, {
        t: 'error',
        id,
        d: err instanceof Error ? err.message : 'Could not archive folder',
      });
    });
}

function startBrowse() {
  let backoff = 1000;
  let exitAfterClose = false;

  function connect() {
    const ws = new WebSocket(browseUrl);

    ws.addEventListener('open', () => {
      backoff = 1000;
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg.t === 'shutdown') {
        exitAfterClose = true;
        try {
          ws.close(1000, 'shutdown');
        } catch {
          /* ignore */
        }
        process.exit(0);
        return;
      }
      if (!msg.id) return;

      if (msg.t === 'list') {
        try {
          const listing = listPath(typeof msg.path === 'string' ? msg.path : '');
          wsSend(ws, { t: 'listing', id: msg.id, d: listing });
        } catch (err) {
          wsSend(ws, {
            t: 'error',
            id: msg.id,
            d: err instanceof Error ? err.message : 'Could not read directory',
          });
        }
        return;
      }

      if (msg.t === 'read') {
        try {
          const preview = readFilePreview(msg.path, msg.maxBytes);
          wsSend(ws, { t: 'read_result', id: msg.id, d: preview });
        } catch (err) {
          wsSend(ws, {
            t: 'error',
            id: msg.id,
            d: err instanceof Error ? err.message : 'Could not read file',
          });
        }
        return;
      }

      if (msg.t === 'fetch') {
        try {
          streamFileToWs(ws, msg.id, msg.path);
        } catch (err) {
          wsSend(ws, {
            t: 'error',
            id: msg.id,
            d: err instanceof Error ? err.message : 'Could not fetch file',
          });
        }
      }
    });

    ws.addEventListener('close', () => {
      if (exitAfterClose) return;
      setTimeout(connect, backoff);
      backoff = Math.min(backoff * 2, 30_000);
    });
  }

  connect();
}

if (!token) {
  process.exit(1);
}

startBrowse();
