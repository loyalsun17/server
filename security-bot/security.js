#!/usr/bin/env node
/**
 * Security posture scan for the local machine.
 * CLI: node security.js --json
 * Module: require('./security').scanSecurity()
 */

const { execFile } = require('child_process');
const os = require('os');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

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

const EXEC_OPTS = { windowsHide: true, timeout: 25_000, maxBuffer: 2 * 1024 * 1024 };

async function runCmd(file, args) {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, EXEC_OPTS);
    return { ok: true, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') };
  } catch (err) {
    const stdout = err.stdout != null ? String(err.stdout) : '';
    const stderr = err.stderr != null ? String(err.stderr) : '';
    return {
      ok: false,
      stdout,
      stderr: stderr || (err instanceof Error ? err.message : 'Command failed'),
    };
  }
}

function check(id, name, status, detail, severity = 'important') {
  return { id, name, status, detail: detail?.slice(0, 2000) ?? '', severity };
}

function parseEnabled(text, enabledPatterns, disabledPatterns) {
  const t = text.toLowerCase();
  if (disabledPatterns.some((p) => t.includes(p))) return 'disabled';
  if (enabledPatterns.some((p) => t.includes(p))) return 'enabled';
  return 'unknown';
}

async function scanWindows() {
  const checks = [];

  const fw = await runCmd('netsh', ['advfirewall', 'show', 'allprofiles', 'state']);
  const fwStatus = parseEnabled(
    fw.stdout,
    ['state on', 'on'],
    ['state off', 'off']
  );
  checks.push(
    check(
      'firewall',
      'Windows Firewall',
      fwStatus,
      fw.stdout.trim().split('\n').slice(0, 6).join('\n') || fw.stderr
    )
  );

  const psDefender =
    'Get-MpComputerStatus | Select-Object AMServiceEnabled,AntivirusEnabled,RealTimeProtectionEnabled,IoavProtectionEnabled | ConvertTo-Json -Compress';
  const def = await runCmd('powershell.exe', ['-NoProfile', '-Command', psDefender]);
  let defenderStatus = 'unknown';
  let defenderDetail = def.stdout.trim() || def.stderr;
  try {
    const j = JSON.parse(def.stdout.trim());
    const on =
      j.RealTimeProtectionEnabled === true ||
      j.AntivirusEnabled === true ||
      j.AMServiceEnabled === true;
    defenderStatus = on ? 'enabled' : 'disabled';
  } catch {
    defenderStatus = parseEnabled(def.stdout, ['true', 'enabled'], ['false', 'disabled']);
  }
  checks.push(check('defender', 'Microsoft Defender', defenderStatus, defenderDetail, 'critical'));

  const uac = await runCmd('reg', [
    'query',
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
    '/v',
    'EnableLUA',
  ]);
  const uacStatus = parseEnabled(uac.stdout, ['0x1', '1'], ['0x0', '0x0']);
  checks.push(check('uac', 'User Account Control (UAC)', uacStatus, uac.stdout.trim() || uac.stderr));

  const updates = await runCmd('reg', [
    'query',
    'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU',
    '/v',
    'AUOptions',
  ]);
  let updateStatus = 'unknown';
  if (/AUOptions/.test(updates.stdout)) {
    if (/0x4|0x3|\s4\s|\s3\s/.test(updates.stdout)) updateStatus = 'enabled';
    else if (/0x1|\s1\s/.test(updates.stdout)) updateStatus = 'disabled';
    else updateStatus = 'enabled';
  }
  checks.push(
    check(
      'windows_update',
      'Automatic updates policy',
      updateStatus,
      updates.stdout.trim() || 'No AU policy key (may use Windows defaults).'
    )
  );

  const bitlocker = await runCmd('manage-bde', ['-status']);
  const blOn = /protection on|percentage encrypted/i.test(bitlocker.stdout);
  const blOff = /fully decrypted|protection off/i.test(bitlocker.stdout);
  checks.push(
    check(
      'bitlocker',
      'BitLocker drive encryption',
      blOn ? 'enabled' : blOff ? 'disabled' : 'unknown',
      bitlocker.stdout.trim().split('\n').slice(0, 8).join('\n') || bitlocker.stderr
    )
  );

  return checks;
}

async function scanDarwin() {
  const checks = [];

  const fw = await runCmd('/usr/libexec/ApplicationFirewall/socketfilterfw', ['--getglobalstate']);
  checks.push(
    check(
      'firewall',
      'Application Firewall',
      parseEnabled(fw.stdout, ['enabled'], ['disabled']),
      fw.stdout.trim() || fw.stderr
    )
  );

  const fv = await runCmd('/usr/bin/fdesetup', ['status']);
  checks.push(
    check(
      'filevault',
      'FileVault disk encryption',
      parseEnabled(fv.stdout, ['filevault is on'], ['filevault is off']),
      fv.stdout.trim() || fv.stderr,
      'critical'
    )
  );

  const gk = await runCmd('/usr/sbin/spctl', ['--status']);
  checks.push(
    check(
      'gatekeeper',
      'Gatekeeper',
      parseEnabled(gk.stdout, ['assessments enabled'], ['assessments disabled']),
      gk.stdout.trim() || gk.stderr
    )
  );

  const sip = await runCmd('/usr/bin/csrutil', ['status']);
  checks.push(
    check(
      'sip',
      'System Integrity Protection',
      parseEnabled(sip.stdout, ['enabled'], ['disabled']),
      sip.stdout.trim() || sip.stderr
    )
  );

  return checks;
}

async function scanLinux() {
  const checks = [];

  const ufw = await runCmd('ufw', ['status']);
  if (ufw.ok || /ufw/i.test(ufw.stdout + ufw.stderr)) {
    checks.push(
      check(
        'ufw',
        'UFW firewall',
        parseEnabled(ufw.stdout, ['active'], ['inactive']),
        ufw.stdout.trim().split('\n').slice(0, 5).join('\n') || ufw.stderr
      )
    );
  }

  const sel = await runCmd('getenforce', []);
  if (sel.ok || sel.stdout) {
    const s = sel.stdout.trim().toLowerCase();
    checks.push(
      check(
        'selinux',
        'SELinux',
        s === 'enforcing' ? 'enabled' : s === 'disabled' ? 'disabled' : 'unknown',
        sel.stdout.trim() || sel.stderr
      )
    );
  }

  if (checks.length === 0) {
    checks.push(
      check(
        'firewall',
        'Host firewall',
        'unknown',
        'Could not detect ufw or SELinux status on this system.'
      )
    );
  }

  return checks;
}

function scoreLevel(checks) {
  const critical = checks.filter((c) => c.severity === 'critical');
  const important = checks.filter((c) => c.severity !== 'critical');

  const critEnabled = critical.filter((c) => c.status === 'enabled').length;
  const critTotal = critical.length;
  const impEnabled = important.filter((c) => c.status === 'enabled').length;
  const impDisabled = important.filter((c) => c.status === 'disabled').length;

  if (critTotal > 0 && critEnabled === 0) return 'low';
  if (impDisabled >= 2 && critEnabled < critTotal) return 'low';
  if (critEnabled === critTotal && impEnabled >= Math.max(1, important.length - 1)) {
    return 'high';
  }
  if (critEnabled > 0 || impEnabled > 0) return 'medium';
  return 'unknown';
}

function buildSummary(level, checks) {
  const enabled = checks.filter((c) => c.status === 'enabled').map((c) => c.name);
  const disabled = checks.filter((c) => c.status === 'disabled').map((c) => c.name);
  const parts = [`Overall security level: ${level}.`];
  if (enabled.length) parts.push(`Enabled: ${enabled.join(', ')}.`);
  if (disabled.length) parts.push(`Needs attention: ${disabled.join(', ')}.`);
  return parts.join(' ');
}

async function scanSecurity() {
  const platform = process.platform;
  let checks;
  if (platform === 'win32') checks = await scanWindows();
  else if (platform === 'darwin') checks = await scanDarwin();
  else checks = await scanLinux();

  const overallLevel = scoreLevel(checks);
  return {
    platform,
    hostname: os.hostname(),
    scannedAt: new Date().toISOString(),
    overallLevel,
    checks,
    summary: buildSummary(overallLevel, checks),
  };
}

module.exports = { scanSecurity };

if (require.main === module) {
  const json = process.argv.includes('--json');
  scanSecurity()
    .then(async (report) => {
      const delivered = await deliverScanReport('security', { report });
      if (process.env.BOTSERVER_REQUEST_ID) {
        if (!delivered) {
          console.error('Failed to submit security scan report to BotServer');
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
        await deliverScanReport('security', { error: message });
        process.exit(1);
      }
      console.error(message);
      process.exit(1);
    });
}
