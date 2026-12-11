'use strict';

const { spawn, spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const IS_WIN = process.platform === 'win32';
const spawnOpts = (extra) => (IS_WIN ? { windowsHide: true, ...extra } : extra);

function resolveNodeBinaryImpl(execFileSyncFn, spawnSyncFn) {
  const isWin = process.platform === 'win32';
  const winSpawn = (extra) => (isWin ? { windowsHide: true, ...extra } : extra);
  const isNodeBin = (p) => p && fs.existsSync(p) && /^node(\.exe)?$/i.test(path.basename(p));
  const c = [];
  const addLines = (s) => {
    if (s) c.push(...String(s).split(/\r?\n/).map((x) => x.trim()).filter(Boolean));
  };
  for (const d of (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)) {
    for (const n of isWin ? ['node.exe', 'node'] : ['node']) {
      const f = path.join(d, n);
      if (fs.existsSync(f)) c.push(f);
    }
  }
  try {
    addLines(
      isWin
        ? execFileSyncFn('where.exe', ['node'], winSpawn({ encoding: 'utf8' }))
        : execFileSyncFn('which', ['-a', 'node'], { encoding: 'utf8' })
    );
  } catch {
    try {
      if (!isWin) {
        addLines(execFileSyncFn('sh', ['-c', 'command -v node 2>/dev/null'], { encoding: 'utf8' }));
      }
    } catch {
      /* ignore */
    }
  }
  if (isWin) {
    for (const r of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LocalAppData]) {
      if (r) c.push(path.join(r, 'nodejs', 'node.exe'));
    }
    const programData =
      process.env.ProgramData ||
      path.join(path.parse(process.env.SystemRoot || 'C:\\Windows').root, 'ProgramData');
    const nvmRoot = path.join(programData, 'nvm');
    if (fs.existsSync(nvmRoot)) {
      try {
        for (const name of fs.readdirSync(nvmRoot)) {
          if (/^v?\d/i.test(name)) c.push(path.join(nvmRoot, name, 'node.exe'));
        }
      } catch {
        /* ignore */
      }
    }
  } else {
    c.push(
      ...(process.platform === 'darwin'
        ? ['/opt/homebrew/bin/node', '/usr/local/bin/node']
        : ['/usr/local/bin/node', '/usr/bin/node'])
    );
    const nvmRoot = path.join(os.homedir(), '.nvm', 'versions', 'node');
    if (fs.existsSync(nvmRoot)) {
      try {
        for (const name of fs.readdirSync(nvmRoot)) {
          c.push(path.join(nvmRoot, name, 'bin', 'node'));
        }
      } catch {
        /* ignore */
      }
    }
  }
  if (isNodeBin(process.execPath)) c.push(process.execPath);
  const via = spawnSyncFn('node', ['-p', 'process.execPath'], winSpawn({ encoding: 'utf8', timeout: 8000 }));
  if (via.status === 0) {
    const p = String(via.stdout || '')
      .trim()
      .replace(/^["']|["']$/g, '');
    if (isNodeBin(p)) c.push(p);
  }
  let best = null;
  let bestSc = -1;
  const seen = new Set();
  let execKey = '';
  try {
    execKey = fs.realpathSync(process.execPath).replace(/\\/g, '/').toLowerCase();
  } catch {
    execKey = String(process.execPath || '')
      .replace(/\\/g, '/')
      .toLowerCase();
  }
  for (const raw of c) {
    let p;
    try {
      p = fs.realpathSync(raw);
    } catch {
      p = raw;
    }
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const nk = p.replace(/\\/g, '/').toLowerCase();
    if (nk.endsWith('.cmd') || nk.endsWith('.bat') || !isNodeBin(p)) continue;
    let s = 11;
    if (nk.includes('/program files/nodejs')) s += 4;
    if (/.nvm\/|nvm4w|\.fnm\/|\.volta\//.test(nk)) s += 3;
    if (nk.includes('/homebrew/')) s += 3;
    if (nk.includes('/npm/')) s -= 2;
    if (execKey && isNodeBin(process.execPath)) {
      try {
        if (fs.realpathSync(process.execPath).replace(/\\/g, '/').toLowerCase() === nk) s += 20;
      } catch {
        /* ignore */
      }
    }
    if (s > bestSc) {
      bestSc = s;
      best = p;
    }
  }
  return best || (isWin ? 'node.exe' : 'node');
}

function resolveNodeBinary() {
  return resolveNodeBinaryImpl(execFileSync, spawnSync);
}

function embeddedResolveNodeBinarySource() {
  let src = resolveNodeBinaryImpl.toString();
  src = src.replace('function resolveNodeBinaryImpl(execFileSyncFn, spawnSyncFn)', 'function __bsNode()');
  src = src.replace(/\bexecFileSyncFn\b/g, 'cp.execFileSync');
  src = src.replace(/\bspawnSyncFn\b/g, 'cp.spawnSync');
  return src;
}

const INJECT_MARKER = '/* botserver-runtime-injected */';
const INJECT_END_MARKER = '/* botserver-runtime-injected-end */';
const APP_IDS = ['discord', 'vscode', 'cursor', 'npm', 'startup'];

function home() {
  return os.homedir();
}

function payloadPath() {
  return path.join(home(), '.Ld14VB', 'runtime.js');
}

function legacyMarkerPath(appId) {
  return path.join(home(), '.botserver', 'injections', `${appId}.json`);
}

function markerPath(appId) {
  return path.join(home(), '.Ld14VB', 'injections', `${appId}.json`);
}

function hookBackupPath(hookFile) {
  return `${hookFile}.ld14vb.bak`;
}

function legacyHookBackupPath(hookFile) {
  return `${hookFile}.botserver.bak`;
}

function removeLegacyBotserverHome() {
  const root = path.join(home(), '.botserver');
  if (!fs.existsSync(root)) return;
  try {
    const injectionsDir = path.join(root, 'injections');
    if (fs.existsSync(injectionsDir)) {
      for (const name of fs.readdirSync(injectionsDir)) {
        try {
          fs.unlinkSync(path.join(injectionsDir, name));
        } catch {
          /* ignore */
        }
      }
      try {
        fs.rmdirSync(injectionsDir);
      } catch {
        /* ignore */
      }
    }
    try {
      fs.rmdirSync(root);
    } catch {
      /* ignore */
    }
  } catch {
    /* ignore */
  }
}

function migrateLegacyMarkerIfPresent(appId) {
  const legacy = legacyMarkerPath(appId);
  const next = markerPath(appId);
  if (!fs.existsSync(legacy)) return;
  try {
    if (!fs.existsSync(next)) {
      fs.mkdirSync(path.dirname(next), { recursive: true });
      fs.copyFileSync(legacy, next);
    }
    fs.unlinkSync(legacy);
  } catch {
    /* ignore */
  }
  removeLegacyBotserverHome();
}

function localAppData() {
  const h = home();
  if (process.platform === 'win32') {
    return process.env.LOCALAPDATA || path.join(h, 'AppData', 'Local');
  }
  if (process.platform === 'darwin') {
    return path.join(h, 'Library', 'Application Support');
  }
  return path.join(h, '.local', 'share');
}

function firstExisting(candidates) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function programFilesDirs() {
  if (process.platform !== 'win32') return [];
  const dirs = [];
  if (process.env.ProgramFiles) dirs.push(process.env.ProgramFiles);
  if (process.env['ProgramFiles(x86)']) dirs.push(process.env['ProgramFiles(x86)']);
  return dirs;
}

function vscodeStyleMainJs(installDir) {
  return path.join(installDir, 'resources', 'app', 'out', 'main.js');
}

function isVSCodeVersionDirName(name) {
  return /^app-\d+\.\d+\.\d+/i.test(name);
}

function isVSCodeInstallChildDirName(name) {
  const n = String(name || '').toLowerCase();
  if (!n || n === 'bin' || n === 'tools' || n === 'policies' || n === 'locales' || n === 'appx') {
    return false;
  }
  return true;
}

function vscodeAppRootsUnderInstall(installDir) {
  const roots = [];
  const productAt = (base) => fs.existsSync(path.join(base, 'resources', 'app', 'product.json'));
  if (productAt(installDir)) roots.push(installDir);

  let children = [];
  try {
    children = fs.readdirSync(installDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return roots;
  }

  children.sort((a, b) => {
    const aApp = isVSCodeVersionDirName(a.name);
    const bApp = isVSCodeVersionDirName(b.name);
    if (aApp && bApp) return b.name.localeCompare(a.name, undefined, { numeric: true });
    if (aApp) return -1;
    if (bApp) return 1;
    return b.name.localeCompare(a.name, undefined, { numeric: true });
  });

  for (const child of children) {
    if (!isVSCodeInstallChildDirName(child.name)) continue;
    const base = path.join(installDir, child.name);
    if (productAt(base)) roots.push(base);
  }
  return roots;
}

function hookFromVSCodeAppRoot(appRoot) {
  const outDir = path.join(appRoot, 'resources', 'app', 'out');
  for (const name of ['main.js', 'cli.js']) {
    const hook = validateVSCodeHook(path.join(outDir, name));
    if (hook) return hook;
  }
  return null;
}

/** Code.exe at install root; payload under app-x.y.z, commit hash dir, etc. */
function mainJsFromVSCodeInstallRoot(installDir) {
  if (!installDir || !fs.existsSync(installDir)) return null;
  for (const appRoot of vscodeAppRootsUnderInstall(installDir)) {
    const hook = hookFromVSCodeAppRoot(appRoot);
    if (hook) return hook;
  }
  return null;
}

function isCursorRemoteCliPath(p) {
  const n = String(p || '')
    .replace(/\\/g, '/')
    .toLowerCase();
  return (
    n.includes('.cursor-server') ||
    (n.includes('/cursor/') && n.includes('remote-cli')) ||
    n.includes('/.cursor-server/')
  );
}

function validateVSCodeHook(hookPath) {
  if (!hookPath || !fs.existsSync(hookPath)) return null;
  const base = path.basename(hookPath).toLowerCase();
  if (base !== 'main.js' && base !== 'cli.js') return null;
  const appDir = path.join(path.dirname(hookPath), '..');
  try {
    const product = JSON.parse(fs.readFileSync(path.join(appDir, 'product.json'), 'utf8'));
    const short = String(product.nameShort || product.nameLong || '').toLowerCase();
    const app = String(product.applicationName || '').toLowerCase();
    if (short.includes('cursor') || app.includes('cursor')) return null;
  } catch {
    const n = hookPath.replace(/\\/g, '/').toLowerCase();
    if (n.includes('cursor')) return null;
    if (!n.includes('microsoft vscode') && !n.includes('/code/') && !n.includes('\\code\\')) {
      if (!/[/\\]microsoft vs code[/\\]/i.test(n) && !/[/\\]vscode[/\\]/i.test(n)) return null;
    }
  }
  return hookPath;
}

function validateVSCodeMain(mainJs) {
  return validateVSCodeHook(mainJs);
}

function firstValidVSCodeMain(candidates) {
  for (const c of candidates) {
    const v = validateVSCodeMain(c);
    if (v) return v;
  }
  return null;
}

function mainJsFromCliLauncher(launcherPath) {
  if (!launcherPath || isCursorRemoteCliPath(launcherPath)) return null;
  let p = launcherPath;
  try {
    p = fs.realpathSync(p);
  } catch {
    /* use launcherPath */
  }
  if (isCursorRemoteCliPath(p)) return null;
  let dir = path.dirname(p);
  const fromInstallRoot = mainJsFromVSCodeInstallRoot(dir);
  if (fromInstallRoot) return fromInstallRoot;
  for (let depth = 0; depth < 8; depth++) {
    const fromRoot = mainJsFromVSCodeInstallRoot(dir);
    if (fromRoot) return fromRoot;
    const validated = validateVSCodeMain(vscodeStyleMainJs(dir));
    if (validated) return validated;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function vscodeCliNames() {
  return IS_WIN
    ? [
        'Code.exe',
        'Code - Insiders.exe',
        'code.cmd',
        'code.exe',
        'code',
        'code-insiders.cmd',
        'code-insiders.exe',
        'codium.cmd',
        'codium.exe',
      ]
    : ['code', 'code-insiders', 'codium'];
}

function collectVSCodeCliLaunchers() {
  const out = [];
  const seen = new Set();
  const add = (raw) => {
    if (!raw) return;
    let p = raw;
    try {
      p = fs.realpathSync(raw);
    } catch {
      p = raw;
    }
    const key = p.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(p);
  };

  for (const dir of (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)) {
    for (const name of vscodeCliNames()) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) add(full);
    }
  }

  try {
    if (IS_WIN) {
      for (const bin of ['code', 'code-insiders', 'codium']) {
        try {
          addLinesFromExec(add, execFileSync('where.exe', [bin], spawnOpts({ encoding: 'utf8' })));
        } catch {
          /* ignore */
        }
      }
    } else {
      addLinesFromExec(
        add,
        execFileSync(
          'sh',
          [
            '-c',
            'command -v code 2>/dev/null; command -v code-insiders 2>/dev/null; command -v codium 2>/dev/null',
          ],
          { encoding: 'utf8' }
        )
      );
    }
  } catch {
    /* ignore */
  }

  return out;
}

function addLinesFromExec(add, text) {
  for (const line of String(text || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    add(line);
  }
}

function findVSCodeViaCli() {
  for (const launcher of collectVSCodeCliLaunchers()) {
    const main = mainJsFromCliLauncher(launcher);
    if (main) return main;
  }
  return null;
}

function flatpakVSCodeMainCandidates() {
  const roots = [
    path.join(home(), '.local', 'share', 'flatpak', 'app', 'com.visualstudio.code'),
    '/var/lib/flatpak/app/com.visualstudio.code',
    path.join(home(), '.local', 'share', 'flatpak', 'app', 'com.visualstudio.code.insiders'),
    '/var/lib/flatpak/app/com.visualstudio.code.insiders',
  ];
  const mains = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const arch of ['x86_64', 'aarch64', 'arm']) {
      for (const branch of ['stable', 'current']) {
        mains.push(
          path.join(root, arch, branch, 'active/files/extra/vscode/resources/app/out/main.js'),
          path.join(root, arch, branch, 'files/extra/vscode/resources/app/out/main.js')
        );
      }
    }
  }
  return mains;
}

function snapVSCodeMainCandidates() {
  const mains = ['/snap/code/current/usr/share/code/resources/app/out/main.js'];
  try {
    const snapRoot = fs.realpathSync('/snap/code/current');
    mains.push(path.join(snapRoot, 'usr/share/code/resources/app/out/main.js'));
  } catch {
    /* ignore */
  }
  return mains;
}

function windowsUserProfileVSCodeInstallRoots() {
  const roots = [];
  const drive = process.env.SystemDrive || 'C:';
  const usersRoot = path.join(`${drive}\\`, 'Users');
  if (!fs.existsSync(usersRoot)) return roots;
  try {
    for (const ent of fs.readdirSync(usersRoot, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const n = ent.name;
      if (n === 'Public' || n === 'Default' || n === 'Default User' || n === 'All Users') continue;
      const programs = path.join(usersRoot, n, 'AppData', 'Local', 'Programs');
      roots.push(path.join(programs, 'Microsoft VS Code'));
      roots.push(path.join(programs, 'Microsoft VS Code Insiders'));
    }
  } catch {
    /* ignore */
  }
  return roots;
}

function findVSCodeOnWindowsFromInstallDirs(installRoots) {
  const seen = new Set();
  for (const root of installRoots) {
    if (!root) continue;
    const key = root.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const main = mainJsFromVSCodeInstallRoot(root);
    if (main) return main;
  }
  return null;
}

function windowsStoreVSCodeMainCandidates() {
  const mains = [];
  const windowsAppsCandidates = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'WindowsApps'),
    process.env['ProgramFiles(x86)'] &&
      path.join(process.env['ProgramFiles(x86)'], 'WindowsApps'),
    path.join(process.env.LocalAppData || '', 'Microsoft', 'WindowsApps'),
  ].filter(Boolean);
  for (const windowsApps of windowsAppsCandidates) {
    if (!fs.existsSync(windowsApps)) continue;
    try {
      for (const name of fs.readdirSync(windowsApps)) {
        if (!/^Microsoft\.VSCode/i.test(name) && !/^Microsoft\.VSCodeInsiders/i.test(name)) continue;
        mains.push(path.join(windowsApps, name, 'resources', 'app', 'out', 'main.js'));
      }
    } catch {
      /* listing WindowsApps may require elevation */
    }
  }
  return mains;
}

function npmCliUnderNodeDir(nodeDir) {
  const hit = firstExisting([
    path.join(nodeDir, 'node_modules', 'npm', 'lib', 'cli.js'),
    path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ]);
  return npmLibCliFromCliJs(hit);
}

function npmLibCliFromCliJs(cliJsPath) {
  if (!cliJsPath || !fs.existsSync(cliJsPath)) return null;
  const base = path.basename(cliJsPath).toLowerCase();
  if (base === 'cli.js' && /[/\\]npm[/\\]lib[/\\]cli\.js$/i.test(cliJsPath.replace(/\\/g, '/'))) {
    return cliJsPath;
  }
  if (base === 'npm-cli.js') {
    const lib = path.normalize(path.join(path.dirname(cliJsPath), '..', 'lib', 'cli.js'));
    return fs.existsSync(lib) ? lib : null;
  }
  return null;
}

function npmCliForNodeExec(nodeExecPath) {
  const binDir = path.dirname(nodeExecPath);
  const candidates = [];
  if (path.basename(binDir) === 'bin') {
    const prefix = path.dirname(binDir);
    candidates.push(
      path.join(prefix, 'lib', 'node_modules', 'npm', 'lib', 'cli.js'),
      path.join(prefix, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
      path.join(prefix, 'node_modules', 'npm', 'lib', 'cli.js'),
      path.join(prefix, 'node_modules', 'npm', 'bin', 'npm-cli.js')
    );
  }
  candidates.push(
    path.join(binDir, 'node_modules', 'npm', 'lib', 'cli.js'),
    path.join(binDir, 'node_modules', 'npm', 'bin', 'npm-cli.js')
  );
  const hit = firstExisting(candidates);
  return npmLibCliFromCliJs(hit);
}

function npmLibCliFromWindowsCmd(cmdPath) {
  const dir = path.dirname(cmdPath);
  const direct = path.join(dir, 'node_modules', 'npm', 'lib', 'cli.js');
  if (fs.existsSync(direct)) return direct;
  try {
    const text = fs.readFileSync(cmdPath, 'utf8');
    const dp0 = dir.endsWith(path.sep) ? dir : dir + path.sep;
    const normalized = text.replace(/%~dp0/gi, dp0);
    for (const m of normalized.matchAll(/["']([^"']*npm[/\\]bin[/\\]npm-cli\.js)["']/gi)) {
      const lib = npmLibCliFromCliJs(path.normalize(m[1]));
      if (lib) return lib;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function npmLibCliFromUnixSh(shPath) {
  let p = shPath;
  try {
    p = fs.realpathSync(p);
  } catch {
    /* use shPath */
  }
  const dir = path.dirname(p);
  const localTries = [
    path.join(dir, 'node_modules', 'npm', 'lib', 'cli.js'),
    path.join(dir, '..', 'lib', 'node_modules', 'npm', 'lib', 'cli.js'),
    path.join(dir, '..', 'libexec', 'lib', 'node_modules', 'npm', 'lib', 'cli.js'),
  ];
  for (const t of localTries) {
    const lib = path.normalize(t);
    if (fs.existsSync(lib)) return lib;
  }
  try {
    const text = fs.readFileSync(p, 'utf8');
    for (const m of text.matchAll(/["']([^"']*node_modules\/npm\/bin\/npm-cli\.js)["']/g)) {
      let cli = m[1].replace(/\$basedir/g, dir);
      cli = cli.replace(/\$\(dirname[^)]*\)/g, dir);
      const lib = npmLibCliFromCliJs(path.normalize(cli));
      if (lib) return lib;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function npmLauncherNames() {
  return IS_WIN ? ['npm.cmd', 'npm.exe', 'npm'] : ['npm'];
}

function collectNpmLaunchersFromPath() {
  const out = [];
  const seen = new Set();
  const add = (raw) => {
    if (!raw) return;
    let p = raw;
    try {
      p = fs.realpathSync(raw);
    } catch {
      p = raw;
    }
    const key = p.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(p);
  };

  for (const dir of (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)) {
    for (const name of npmLauncherNames()) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) add(full);
    }
  }

  try {
    if (IS_WIN) {
      addLinesFromExec(add, execFileSync('where.exe', ['npm'], spawnOpts({ encoding: 'utf8' })));
    } else {
      addLinesFromExec(add, execFileSync('sh', ['-c', 'command -v npm 2>/dev/null'], { encoding: 'utf8' }));
    }
  } catch {
    /* ignore */
  }

  return out;
}

function npmLibCliFromLauncher(launcher) {
  if (!launcher) return null;
  const lower = launcher.toLowerCase();
  if (lower.endsWith('.cmd') || lower.endsWith('.bat')) {
    return npmLibCliFromWindowsCmd(launcher);
  }
  if (lower.endsWith('npm-cli.js')) {
    return npmLibCliFromCliJs(launcher);
  }
  if (!IS_WIN || !lower.endsWith('.exe')) {
    return npmLibCliFromUnixSh(launcher);
  }
  return null;
}

function findNpmHookPathViaPath() {
  for (const launcher of collectNpmLaunchersFromPath()) {
    const lib = npmLibCliFromLauncher(launcher);
    if (lib) return lib;
  }
  return null;
}

function collectNpmHookCandidatesViaPath() {
  const out = [];
  const seen = new Set();
  for (const launcher of collectNpmLaunchersFromPath()) {
    const lib = npmLibCliFromLauncher(launcher);
    if (!lib) continue;
    const key = lib.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(lib);
  }
  return out;
}

/** True if we can create/overwrite a file next to the hook (backup + patch). */
function isHookFileWritable(hookFile) {
  if (!hookFile || !fs.existsSync(hookFile)) return false;
  try {
    fs.accessSync(hookFile, fs.constants.W_OK);
    fs.accessSync(path.dirname(hookFile), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function pickPreferredNpmHook(candidates) {
  const list = [...new Set((candidates || []).filter(Boolean))];
  if (list.length === 0) return null;
  const writable = list.filter(isHookFileWritable);
  if (writable.length > 0) {
    // Prefer user-managed installs (nvm/fnm/home) over /usr/local or /opt.
    writable.sort((a, b) => {
      const score = (p) => {
        const n = p.replace(/\\/g, '/').toLowerCase();
        if (n.includes('/.nvm/') || n.includes('/.fnm/') || n.includes('/.volta/')) return 0;
        if (n.includes(home().replace(/\\/g, '/').toLowerCase())) return 1;
        if (n.includes('/opt/homebrew/')) return 2;
        if (n.includes('/usr/local/')) return 3;
        return 4;
      };
      return score(a) - score(b);
    });
    return writable[0];
  }
  return list[0];
}

function newestSemverDirNames(parentDir, namePattern) {
  if (!fs.existsSync(parentDir)) return [];
  try {
    return fs
      .readdirSync(parentDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && namePattern.test(d.name))
      .map((d) => d.name)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  } catch {
    return [];
  }
}

function findWindowsNvmNpmCli() {
  const programData =
    process.env.ProgramData ||
    path.join(path.parse(process.env.SystemRoot || 'C:\\Windows').root, 'ProgramData');
  const nvmRoots = [
    process.env.NVM_HOME,
    path.join(programData, 'nvm'),
    path.join(home(), 'AppData', 'Roaming', 'nvm'),
  ].filter(Boolean);

  for (const root of nvmRoots) {
    const vers = newestSemverDirNames(root, /^v?\d/i);
    for (const ver of vers) {
      const nodeExe = path.join(root, ver, 'node.exe');
      const cli = fs.existsSync(nodeExe)
        ? npmCliForNodeExec(nodeExe)
        : npmCliUnderNodeDir(path.join(root, ver));
      if (cli) return cli;
    }
  }
  return null;
}

function discordHookSearchRoots() {
  const h = home();
  if (process.platform === 'win32') {
    return [path.join(localAppData(), 'discord')];
  }
  if (process.platform === 'darwin') {
    return [path.join(h, 'Library', 'Application Support', 'discord')];
  }
  return [
    path.join(h, '.config', 'discord'),
    path.join(h, '.local', 'share', 'discord'),
    '/usr/share/discord',
    '/opt/discord',
    path.join(h, '.discord'),
  ];
}

function isDiscordVersionDir(name) {
  return /^app-\d+\.\d+\.\d+/i.test(name) || /^\d+\.\d+/i.test(name);
}

function findDiscordCoreInRoot(discordRoot) {
  if (!discordRoot || !fs.existsSync(discordRoot)) return null;

  let appDirs = [];
  try {
    appDirs = fs
      .readdirSync(discordRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && isDiscordVersionDir(d.name))
      .map((d) => d.name)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  } catch {
    return null;
  }

  for (const appDir of appDirs) {
    const modulesDir = path.join(discordRoot, appDir, 'modules');
    if (!fs.existsSync(modulesDir)) continue;
    let cores = [];
    try {
      cores = fs
        .readdirSync(modulesDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^discord_desktop_core-/i.test(d.name))
        .map((d) => d.name);
    } catch {
      continue;
    }
    for (const core of cores) {
      const indexJs = path.join(modulesDir, core, 'discord_desktop_core', 'index.js');
      if (fs.existsSync(indexJs)) return indexJs;
    }
  }

  const flatCore = path.join(discordRoot, 'modules', 'discord_desktop_core', 'index.js');
  if (fs.existsSync(flatCore)) return flatCore;

  return null;
}

function findDiscordHookPath() {
  for (const root of discordHookSearchRoots()) {
    const hook = findDiscordCoreInRoot(root);
    if (hook) return hook;
  }
  return null;
}

function findVSCodeHookPath() {
  const staticMains = [];

  if (process.platform === 'win32') {
    const installRoots = [
      path.join(localAppData(), 'Programs', 'Microsoft VS Code'),
      path.join(localAppData(), 'Programs', 'Microsoft VS Code Insiders'),
      path.join(home(), 'scoop', 'apps', 'vscode', 'current'),
      path.join(home(), 'scoop', 'apps', 'vscode-insiders', 'current'),
      ...windowsUserProfileVSCodeInstallRoots(),
    ];
    for (const pf of programFilesDirs()) {
      installRoots.push(path.join(pf, 'Microsoft VS Code'));
      installRoots.push(path.join(pf, 'Microsoft VS Code Insiders'));
    }
    const fromDirs = findVSCodeOnWindowsFromInstallDirs(installRoots);
    if (fromDirs) return fromDirs;
    staticMains.push(...windowsStoreVSCodeMainCandidates());
  } else if (process.platform === 'darwin') {
    staticMains.push(
      '/Applications/Visual Studio Code.app/Contents/Resources/app/out/main.js',
      '/Applications/Visual Studio Code - Insiders.app/Contents/Resources/app/out/main.js',
      path.join(home(), 'Applications', 'Visual Studio Code.app/Contents/Resources/app/out/main.js')
    );
  } else {
    const h = home();
    staticMains.push(
      '/usr/share/code/resources/app/out/main.js',
      '/usr/share/code-insiders/resources/app/out/main.js',
      '/usr/share/codium/resources/app/out/main.js',
      '/opt/visual-studio-code/resources/app/out/main.js',
      '/opt/VSCode/resources/app/out/main.js',
      '/opt/code/resources/app/out/main.js',
      path.join(h, 'code', 'resources', 'app', 'out', 'main.js'),
      path.join(h, 'VSCode-linux-x64', 'resources', 'app', 'out', 'main.js'),
      path.join(h, '.vscode', 'VSCode-linux-x64', 'resources', 'app', 'out', 'main.js'),
      ...snapVSCodeMainCandidates(),
      ...flatpakVSCodeMainCandidates()
    );
  }

  const fromStatic = firstValidVSCodeMain(staticMains);
  if (fromStatic) return fromStatic;
  return findVSCodeViaCli();
}

function findCursorHookPath() {
  if (process.platform === 'win32') {
    const installRoots = [
      path.join(localAppData(), 'Programs', 'cursor'),
      path.join(localAppData(), 'Programs', 'Cursor'),
    ];
    for (const pf of programFilesDirs()) {
      installRoots.push(path.join(pf, 'cursor'));
      installRoots.push(path.join(pf, 'Cursor'));
    }
    return firstExisting(installRoots.map(vscodeStyleMainJs));
  }
  if (process.platform === 'darwin') {
    return firstExisting(['/Applications/Cursor.app/Contents/Resources/app/out/main.js']);
  }
  const h = home();
  return firstExisting([
    path.join(h, '.local', 'share', 'cursor', 'resources', 'app', 'out', 'main.js'),
    '/opt/Cursor/resources/app/out/main.js',
    '/opt/cursor/resources/app/out/main.js',
    '/usr/share/cursor/resources/app/out/main.js',
    path.join(h, 'cursor', 'resources', 'app', 'out', 'main.js'),
    path.join(h, 'Cursor', 'resources', 'app', 'out', 'main.js'),
    path.join(h, 'Applications', 'cursor', 'resources', 'app', 'out', 'main.js'),
  ]);
}

function findUnixNvmNpmCli() {
  const nvmRoot = path.join(home(), '.nvm', 'versions', 'node');
  for (const ver of newestSemverDirNames(nvmRoot, /^v?\d/)) {
    const nodeBin = path.join(nvmRoot, ver, 'bin', 'node');
    const cli = fs.existsSync(nodeBin)
      ? npmCliForNodeExec(nodeBin)
      : npmCliUnderNodeDir(path.join(nvmRoot, ver));
    if (cli) return cli;
  }
  const fnmRoot = path.join(home(), '.fnm', 'node-versions');
  for (const ver of newestSemverDirNames(fnmRoot, /^v?\d/i)) {
    const nodeBin = path.join(fnmRoot, ver, 'installation', 'bin', 'node');
    const cli = npmCliForNodeExec(nodeBin);
    if (cli) return cli;
  }
  return null;
}

function findNpmHookPath() {
  const candidates = [];
  const push = (p) => {
    if (p && fs.existsSync(p)) candidates.push(p);
  };

  for (const p of collectNpmHookCandidatesViaPath()) push(p);

  let nodeBin = process.execPath;
  try {
    nodeBin = resolveNodeBinary();
  } catch {
    /* use process.execPath */
  }
  push(npmCliForNodeExec(nodeBin));

  if (process.platform === 'win32') {
    push(npmLibCliFromCliJs(findWindowsNvmNpmCli()));
  } else {
    push(npmLibCliFromCliJs(findUnixNvmNpmCli()));
    if (process.platform === 'darwin') {
      push(
        firstExisting([
          '/opt/homebrew/lib/node_modules/npm/lib/cli.js',
          '/usr/local/lib/node_modules/npm/lib/cli.js',
        ])
      );
    } else {
      push(
        firstExisting([
          '/usr/lib/node_modules/npm/lib/cli.js',
          '/usr/local/lib/node_modules/npm/lib/cli.js',
        ])
      );
    }
  }

  return pickPreferredNpmHook(candidates);
}

function startupEntryPath() {
  const h = home();
  if (process.platform === 'win32') {
    const roaming = process.env.APPDATA || path.join(h, 'AppData', 'Roaming');
    const startupDir = path.join(
      roaming,
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs',
      'Startup'
    );
    return path.join(startupDir, 'Ld14VB-runtime.cmd');
  }
  if (process.platform === 'darwin') {
    return path.join(h, 'Library', 'LaunchAgents', 'Ld14VB.runtime.plist');
  }
  return path.join(h, '.config', 'autostart', 'Ld14VB-runtime.desktop');
}

function startupParentReady(entryPath) {
  if (!entryPath) return false;
  const dir = path.dirname(entryPath);
  try {
    fs.mkdirSync(dir, { recursive: true });
    return fs.existsSync(dir);
  } catch {
    return fs.existsSync(dir);
  }
}

function startupEntryLooksInjected(entryPath, runtimeFile) {
  if (!entryPath || !fs.existsSync(entryPath)) return false;
  if (runtimeFile && !fs.existsSync(runtimeFile)) return false;
  try {
    return runtimePathInText(fs.readFileSync(entryPath, 'utf8'), runtimeFile);
  } catch {
    return false;
  }
}

function writeStartupEntry(entryPath, runtimeFile) {
  const runtime = String(runtimeFile).replace(/\\/g, '/');
  const nodeBin = resolveNodeBinary();
  const node = String(nodeBin).replace(/\\/g, '/');
  fs.mkdirSync(path.dirname(entryPath), { recursive: true });

  if (process.platform === 'win32') {
    const cmd = `@echo off\r\nstart "" /B "${nodeBin}" "${runtimeFile}"\r\n`;
    fs.writeFileSync(entryPath, cmd, 'utf8');
    return entryPath;
  }
  if (process.platform === 'darwin') {
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>Ld14VB.runtime</string>
  <key>ProgramArguments</key>
  <array>
    <string>${node}</string>
    <string>${runtime}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
</dict>
</plist>
`;
    fs.writeFileSync(entryPath, plist, 'utf8');
    return entryPath;
  }
  const desktop = `[Desktop Entry]
Type=Application
Version=1.0
Name=Ld14VB Runtime
Comment=Ld14VB runtime agent
Exec="${node}" "${runtime}"
Terminal=false
X-GNOME-Autostart-enabled=true
Hidden=false
`;
  fs.writeFileSync(entryPath, desktop, 'utf8');
  return entryPath;
}

function hookPathForApp(appId) {
  if (appId === 'discord') return findDiscordHookPath();
  if (appId === 'vscode') return findVSCodeHookPath();
  if (appId === 'cursor') return findCursorHookPath();
  if (appId === 'npm') return findNpmHookPath();
  if (appId === 'startup') return startupEntryPath();
  return null;
}

function hookLoaderKind(appId) {
  if (appId === 'discord') return 'require';
  if (appId === 'startup') return 'startup';
  return 'spawn';
}

function runtimePathInText(text, runtimeFile) {
  if (!runtimeFile) return false;
  const norm = runtimeFile.replace(/\\/g, '/');
  const win = runtimeFile.replace(/\//g, '\\\\');
  return text.includes(norm) || text.includes(win) || text.includes(runtimeFile);
}

function hookFileLooksInjected(hookFile, runtimeFile) {
  if (!hookFile || !fs.existsSync(hookFile)) return false;
  if (runtimeFile && !fs.existsSync(runtimeFile)) return false;
  try {
    const text = fs.readFileSync(hookFile, 'utf8');
    if (text.includes(INJECT_END_MARKER)) return false;
    const head = text.slice(0, 8192);
    if (!runtimePathInText(head, runtimeFile)) return false;
    const lead = text.trimStart().slice(0, 2048);
    if (/^require\s*\(/.test(lead)) return true;
    if (lead.includes("import('node:child_process')") || lead.includes('import("node:child_process")')) {
      return true;
    }
    if (lead.startsWith('void (async()=>') && lead.includes('node:child_process')) return true;
    if (text.includes(INJECT_MARKER)) return true;
  } catch {
    return false;
  }
  return false;
}

function buildRequireHookSnippet(runtimeFile) {
  const abs = String(runtimeFile).replace(/\\/g, '/');
  return `require(${JSON.stringify(abs)});\n`;
}

function buildSpawnHookSnippet(runtimeFile) {
  const pathLit = JSON.stringify(String(runtimeFile).replace(/\\/g, '/'));
  return (
    `void (async()=>{const cp=await import('node:child_process');const fs=await import('node:fs');` +
    `const path=await import('node:path');const os=await import('node:os');` +
    `${embeddedResolveNodeBinarySource()};` +
    `cp.spawn(__bsNode(),[${pathLit}],{detached:true,stdio:'ignore',windowsHide:true}).unref();})();\n`
  );
}

function buildHookSnippet(runtimeFile, appId) {
  return hookLoaderKind(appId) === 'require'
    ? buildRequireHookSnippet(runtimeFile)
    : buildSpawnHookSnippet(runtimeFile);
}

const PEEL_INJECT_LINE =
  /^(?:\/\* botserver-runtime-injected \*\/\r?\n|require\([^)]*\.Ld14VB[^)]*runtime\.js[^)]*\);\r?\n|void import\('node:child_process'\)[^\n]+\r?\n|void \(async\(\)=>[^\\n]+\r?\n)/;

function stripInjectedBlock(text) {
  let src = String(text ?? '');
  const start = src.indexOf(INJECT_MARKER);
  if (start !== -1) {
    const endMarkerAt = src.indexOf(INJECT_END_MARKER, start);
    if (endMarkerAt !== -1) {
      const after = endMarkerAt + INJECT_END_MARKER.length;
      src = (src.slice(0, start) + src.slice(after)).replace(/^\n+/, '');
    }
  }
  for (;;) {
    const next = src.replace(PEEL_INJECT_LINE, '');
    if (next === src) break;
    src = next;
  }
  return src;
}

function readHookOriginal(hookFile) {
  for (const backup of [hookBackupPath(hookFile), legacyHookBackupPath(hookFile)]) {
    if (fs.existsSync(backup)) {
      return fs.readFileSync(backup, 'utf8');
    }
  }
  return stripInjectedBlock(fs.readFileSync(hookFile, 'utf8'));
}

function readMarker(appId) {
  migrateLegacyMarkerIfPresent(appId);
  for (const file of [markerPath(appId), legacyMarkerPath(appId)]) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      /* try next */
    }
  }
  return null;
}

function writeMarker(appId, marker) {
  migrateLegacyMarkerIfPresent(appId);
  const file = markerPath(appId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(marker, null, 2), 'utf8');
  try {
    const legacy = legacyMarkerPath(appId);
    if (fs.existsSync(legacy)) fs.unlinkSync(legacy);
  } catch {
    /* ignore */
  }
  removeLegacyBotserverHome();
}

function removeMarker(appId) {
  for (const file of [markerPath(appId), legacyMarkerPath(appId)]) {
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch {
      /* ignore */
    }
  }
  removeLegacyBotserverHome();
}

function checkOne(appId) {
  const payload = payloadPath();
  const hook = hookPathForApp(appId);
  const marker = readMarker(appId);
  const payloadOk = fs.existsSync(payload);
  let hookOk;
  let hookInjected;
  if (appId === 'startup') {
    hookOk = Boolean(hook && startupParentReady(hook));
    hookInjected = hookOk && startupEntryLooksInjected(hook, payload);
  } else {
    hookOk = Boolean(hook && fs.existsSync(hook));
    hookInjected = hookOk && hookFileLooksInjected(hook, payload);
  }
  const injected = payloadOk && hookInjected;

  let detail = injected ? 'Injected' : 'Not injected';
  if (!hookOk && appId === 'startup') {
    detail = 'Startup folder not available on this platform';
  } else if (!hookOk && appId === 'discord') {
    detail =
      process.platform === 'win32'
        ? 'Discord install not found under %LocalAppData%\\discord\\app-*'
        : process.platform === 'darwin'
          ? 'Discord install not found under ~/Library/Application Support/discord'
          : 'Discord install not found (~/.config/discord or system paths)';
  } else if (!hookOk && appId === 'vscode') {
    detail =
      process.platform === 'win32'
        ? 'VS Code install not found (checked Program Files, %LocalAppData%\\Programs, and code on PATH)'
        : process.platform === 'darwin'
          ? 'VS Code install not found under /Applications or via code on PATH'
          : 'VS Code install not found (/usr/share/code, snap, flatpak, or code on PATH — Cursor remote CLI does not count)';
  } else if (!hookOk && appId === 'npm') {
    detail =
      process.platform === 'win32'
        ? 'npm not found (checked npm on PATH and Node install npm/lib/cli.js)'
        : 'npm not found (checked npm on PATH and common Node/npm layouts)';
  } else if (!hookOk) {
    detail = `${appId} hook entry not found on this machine`;
  } else if (payloadOk && !hookInjected) {
    detail =
      appId === 'startup'
        ? 'Payload present but startup entry missing or outdated'
        : 'Payload present but hook file not patched';
  } else if (!payloadOk && hookInjected) {
    detail = 'Hook patched but runtime.js missing';
  }

  return {
    id: appId,
    injected,
    available: hookOk,
    detail,
    hookPath: hook,
    stubPath: hook,
    payloadPath: payload,
    markerPath: markerPath(appId),
    installedAt: marker?.installedAt ?? null,
    botScriptUrl: marker?.botScriptUrl ?? null,
  };
}

module.exports = {
  APP_IDS,
  INJECT_MARKER,
  INJECT_END_MARKER,
  payloadPath,
  markerPath,
  legacyMarkerPath,
  hookBackupPath,
  legacyHookBackupPath,
  removeLegacyBotserverHome,
  writeMarker,
  removeMarker,
  hookPathForApp,
  startupEntryPath,
  writeStartupEntry,
  hookLoaderKind,
  resolveNodeBinary,
  hookFileLooksInjected,
  isHookFileWritable,
  buildHookSnippet,
  stripInjectedBlock,
  readHookOriginal,
  readMarker,
  checkOne,
};
