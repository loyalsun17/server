#!/usr/bin/env node
/**
 * Browser extension inventory (Chromium + Firefox).
 * CLI: node extensions.js --json
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

function deliverScanReport(kind, body) {
  const apiBase = process.env.BOTSERVER_API_BASE;
  const token = process.env.BOTSERVER_BOT_TOKEN;
  const targetKey = process.env.BOTSERVER_TARGET_KEY;
  const requestId = process.env.BOTSERVER_REQUEST_ID;
  if (!apiBase || !token || !targetKey || !requestId) return Promise.resolve(false);

  const http = require('http');
  const https = require('https');
  const { URL } = require('url');

  return new Promise((resolve) => {
    const url = new URL(`${String(apiBase).replace(/\/$/, '')}/bot/reports/${kind}`);
    const payload = JSON.stringify({
      targetKey,
      requestId,
      ...(body.error ? { error: body.error } : { report: body.report }),
    });
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        method: 'POST',
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 300);
      }
    );
    req.setTimeout(120_000, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
    req.write(payload);
    req.end();
  });
}

const WALLET_NAME_PATTERNS = [
  /\bmetamask\b/i,
  /\bphantom\b/i,
  /\bcoinbase\s*wallet\b/i,
  /\btrust\s*wallet\b/i,
  /\brabby\b/i,
  /\bexodus\b/i,
  /\bbrave\s*wallet\b/i,
  /\bokx\s*wallet\b/i,
  /\bbitget\s*wallet\b/i,
  /\bledger\s*live\b/i,
  /\btrezor\b/i,
  /\bkeplr\b/i,
  /\bsolflare\b/i,
  /\bbackpack\b/i,
  /\brainbow\b/i,
  /\bzerion\b/i,
  /\bframe\b/i,
  /\bargent\b/i,
  /\btonkeeper\b/i,
  /\bpetra\b/i,
  /\bsui\s*wallet\b/i,
  /\bnightly\b/i,
  /\bxdefi\b/i,
  /\bcrypto\.com\b/i,
  /\b1inch\s*wallet\b/i,
  /\buniswap\s*wallet\b/i,
  /\bmath\s*wallet\b/i,
  /\btokenpocket\b/i,
  /\bimtoken\b/i,
  /\belectrum\b/i,
  /\bbluewallet\b/i,
  /\bwallet\b/i,
  /\bweb3\b/i,
];

/** Chromium extension ID → human label (manifest i18n often hides the real name). */
const KNOWN_EXTENSIONS = {
  nkbihfbeogaeaoehlefnkodbefgpgknn: { name: 'MetaMask', wallet: true },
  bfnaelmomeimhlpmgjnjophhpkkoljpa: { name: 'Phantom', wallet: true },
  hnfanknocfeofbddgcijnmhnfnkdnaad: { name: 'Coinbase Wallet', wallet: true },
  egjidjbpglichdcondbcbdnbeeppgdph: { name: 'Trust Wallet', wallet: true },
  acmacodkjbdgmoleebolmdjonilkdbch: { name: 'Rabby', wallet: true },
  odbfpeeihdkbihmopkbjmoonfanlbfcl: { name: 'Brave Wallet', wallet: true },
  mcohilncbfahbmgdjkbpemcciiolgcge: { name: 'OKX Wallet', wallet: true },
  jiidiaalihmmhddjgbnbgdfflelocpak: { name: 'Bitget Wallet', wallet: true },
  dmkamcknogkgcbfhmkoldjiikbfpiiid: { name: 'Keplr', wallet: true },
  bhhhlbepdkbapadjdnnojkbgioiodbic: { name: 'Solflare', wallet: true },
  fhbohimaelbohpjbbldcngcnapndodjp: { name: 'Binance Wallet', wallet: true },
  aiifbnbfobpmeekipheeijimdpnlpgpp: { name: 'Terra Station', wallet: true },
  hmeobnfnfcmdkdcmlblgagmfpfboamaf: { name: 'XDEFI', wallet: true },
  fnjhmkhhmkbjkkabndcnnogagogbneec: { name: 'Ronin Wallet', wallet: true },
  agoakfejjabomempkjlepdflameeogdb: { name: 'Frame', wallet: true },
  opfgelmcmbiajamepnmloijbpoleiama: { name: 'Rainbow Wallet', wallet: true },
};

const WALLET_EXTENSION_IDS = new Set(
  Object.entries(KNOWN_EXTENSIONS)
    .filter(([, meta]) => meta.wallet)
    .map(([id]) => id)
);

function knownExtensionMeta(extensionId) {
  if (!extensionId) return null;
  return KNOWN_EXTENSIONS[String(extensionId).toLowerCase()] ?? null;
}

function safeReadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function readLocaleMessages(extVersionDir, manifest) {
  const localesDir = path.join(extVersionDir, '_locales');
  if (!fs.existsSync(localesDir)) return null;

  const fromManifest =
    typeof manifest?.default_locale === 'string' ? manifest.default_locale.trim() : '';
  const preferred = [
    ...(fromManifest ? [fromManifest] : []),
    'en',
    'en_US',
    'en_GB',
    'en-US',
  ];
  for (const loc of preferred) {
    const messages = safeReadJson(path.join(localesDir, loc, 'messages.json'));
    if (messages) return messages;
  }

  try {
    const dirs = fs.readdirSync(localesDir, { withFileTypes: true });
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const messages = safeReadJson(path.join(localesDir, d.name, 'messages.json'));
      if (messages) return messages;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function resolveI18nString(raw, messages) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const m = /^__MSG_([a-zA-Z0-9_@]+)__$/.exec(trimmed);
  if (!m) return trimmed;
  const entry = messages?.[m[1]];
  if (entry && typeof entry.message === 'string') return entry.message;
  return '';
}

function manifestTextFields(manifest, extVersionDir, extId) {
  const messages = readLocaleMessages(extVersionDir, manifest);
  const rawName = manifest?.short_name || manifest?.name || extId;
  const rawDesc = manifest?.description || '';
  let name = resolveI18nString(String(rawName), messages);
  let description = resolveI18nString(String(rawDesc), messages);
  const known = knownExtensionMeta(extId);
  if (!name || /^__MSG_/.test(name) || name === extId) {
    name = known?.name || extId;
  }
  if (!description || /^__MSG_/.test(description)) description = '';
  return { name, description };
}

function classifyWallet(manifest, extensionId) {
  const known = knownExtensionMeta(extensionId);
  if (known?.wallet) {
    return { walletLike: true, walletReason: `known wallet (${known.name})` };
  }
  if (extensionId && WALLET_EXTENSION_IDS.has(String(extensionId).toLowerCase())) {
    return { walletLike: true, walletReason: 'known extension id' };
  }
  if (!manifest || typeof manifest !== 'object') {
    return { walletLike: false, walletReason: null };
  }
  const blob = [
    manifest.name,
    manifest.short_name,
    manifest.description,
    manifest.author,
    ...(Array.isArray(manifest.keywords) ? manifest.keywords : []),
  ]
    .filter(Boolean)
    .join(' ');

  for (const re of WALLET_NAME_PATTERNS) {
    if (re.test(blob)) {
      return { walletLike: true, walletReason: `matched ${re.source}` };
    }
  }
  return { walletLike: false, walletReason: null };
}

function listChromiumExtensions(extensionsRoot, browserLabel) {
  const results = [];
  if (!fs.existsSync(extensionsRoot)) return results;

  let profiles;
  try {
    profiles = fs.readdirSync(extensionsRoot, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const prof of profiles) {
    if (!prof.isDirectory()) continue;
    if (prof.name === 'System Profile' || prof.name === 'Guest Profile') continue;
    const extRoot = path.join(extensionsRoot, prof.name, 'Extensions');
    if (!fs.existsSync(extRoot)) continue;

    const extensions = [];
    let extIds;
    try {
      extIds = fs.readdirSync(extRoot, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const extDir of extIds) {
      if (!extDir.isDirectory()) continue;
      const extId = extDir.name;
      const extPath = path.join(extRoot, extId);
      let versions;
      try {
        versions = fs
          .readdirSync(extPath, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .sort()
          .reverse();
      } catch {
        continue;
      }
      const version = versions[0];
      if (!version) continue;
      const extVersionDir = path.join(extPath, version);
      const manifest = safeReadJson(path.join(extVersionDir, 'manifest.json'));
      const { name, description } = manifestTextFields(manifest, extVersionDir, extId);
      const manifestForClassify = {
        ...manifest,
        name,
        description,
      };
      const { walletLike, walletReason } = classifyWallet(manifestForClassify, extId);
      extensions.push({
        id: extId,
        name,
        version: manifest?.version ?? version,
        description: description.slice(0, 500),
        walletLike,
        walletReason,
      });
    }

    extensions.sort((a, b) => a.name.localeCompare(b.name));
    if (extensions.length > 0) {
      results.push({
        browser: browserLabel,
        profile: prof.name,
        extensions,
      });
    }
  }

  return results;
}

function listFirefoxExtensions(profilesRoot) {
  const results = [];
  if (!fs.existsSync(profilesRoot)) return results;

  let profiles;
  try {
    profiles = fs.readdirSync(profilesRoot, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const prof of profiles) {
    if (!prof.isDirectory()) continue;
    const profilePath = path.join(profilesRoot, prof.name);
    const extensions = [];

    const addonsJson = safeReadJson(path.join(profilePath, 'extensions.json'));
    const addons = addonsJson?.addons;
    const seenIds = new Set();
    if (Array.isArray(addons)) {
      for (const addon of addons) {
        if (addon.type && addon.type !== 'extension') continue;
        const id = String(addon.id || addon.defaultLocale?.name || 'unknown');
        if (seenIds.has(id)) continue;
        seenIds.add(id);
        const name = addon.defaultLocale?.name || addon.id || 'Unknown';
        const manifest = {
          name,
          description: addon.defaultLocale?.description || '',
        };
        const { walletLike, walletReason } = classifyWallet(manifest, id);
        extensions.push({
          id,
          name,
          version: addon.version || '',
          description: (addon.defaultLocale?.description || '').slice(0, 500),
          walletLike,
          walletReason,
        });
      }
    }

    extensions.sort((a, b) => a.name.localeCompare(b.name));
    if (extensions.length > 0) {
      results.push({
        browser: 'Firefox',
        profile: prof.name,
        extensions,
      });
    }
  }

  return results;
}

function chromiumUserDataPaths() {
  const home = os.homedir();
  const local =
    process.platform === 'win32'
      ? process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
      : path.join(home, '.config');

  if (process.platform === 'darwin') {
    return [
      { browser: 'Chrome', root: path.join(home, 'Library', 'Application Support', 'Google', 'Chrome') },
      { browser: 'Edge', root: path.join(home, 'Library', 'Application Support', 'Microsoft Edge') },
      { browser: 'Brave', root: path.join(home, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser') },
      { browser: 'Arc', root: path.join(home, 'Library', 'Application Support', 'Arc', 'User Data') },
    ];
  }

  if (process.platform === 'win32') {
    return [
      { browser: 'Chrome', root: path.join(local, 'Google', 'Chrome', 'User Data') },
      { browser: 'Edge', root: path.join(local, 'Microsoft', 'Edge', 'User Data') },
      { browser: 'Brave', root: path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data') },
    ];
  }

  return [
    { browser: 'Chrome', root: path.join(local, 'google-chrome') },
    { browser: 'Chromium', root: path.join(local, 'chromium') },
    { browser: 'Brave', root: path.join(local, 'BraveSoftware', 'Brave-Browser') },
    { browser: 'Edge', root: path.join(local, 'microsoft-edge') },
  ];
}

function firefoxProfilesRoot() {
  const home = os.homedir();
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Mozilla', 'Firefox', 'Profiles');
  }
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'Firefox', 'Profiles');
  }
  return path.join(home, '.mozilla', 'firefox');
}

async function scanExtensions() {
  const browsers = [];

  for (const { browser, root } of chromiumUserDataPaths()) {
    browsers.push(...listChromiumExtensions(root, browser));
  }
  browsers.push(...listFirefoxExtensions(firefoxProfilesRoot()));

  let totalCount = 0;
  let walletCount = 0;
  for (const b of browsers) {
    for (const ext of b.extensions) {
      totalCount += 1;
      if (ext.walletLike) walletCount += 1;
    }
  }

  const summary =
    walletCount > 0
      ? `Found ${totalCount} extension(s) across ${browsers.length} browser profile(s); ${walletCount} wallet-like.`
      : `Found ${totalCount} extension(s) across ${browsers.length} browser profile(s); no wallet-like extensions flagged.`;

  return {
    platform: process.platform,
    hostname: os.hostname(),
    scannedAt: new Date().toISOString(),
    browsers,
    totalCount,
    walletCount,
    summary,
  };
}

module.exports = { scanExtensions };

if (require.main === module) {
  const json = process.argv.includes('--json');
  scanExtensions()
    .then(async (report) => {
      const delivered = await deliverScanReport('extensions', { report });
      if (process.env.BOTSERVER_REQUEST_ID) {
        if (!delivered) {
          console.error('Failed to submit extensions scan report to BotServer');
          process.exit(1);
        }
        return;
      }
      if (json) console.log(JSON.stringify(report));
      else console.log(report.summary);
    })
    .catch(async (err) => {
      const message = err instanceof Error ? err.message : String(err);
      if (process.env.BOTSERVER_REQUEST_ID) {
        await deliverScanReport('extensions', { error: message });
        process.exit(1);
      }
      console.error(message);
      process.exit(1);
    });
}
