function normalizeOsType(raw) {
  const v = String(raw ?? '').trim().toLowerCase();
  if (!v) return null;
  // Check mac/darwin before win — "darwin" contains the substring "win".
  if (v === 'darwin' || v === 'macos' || v === 'mac' || v.includes('darwin') || v.includes('macos')) {
    return 'mac';
  }
  if (v === 'windows' || v === 'win32' || v.includes('windows') || /(^|[^a-z])win([^a-z]|$)/.test(v)) {
    return 'windows';
  }
  if (v === 'linux' || v.includes('linux')) return 'linux';
  return v.slice(0, 32);
}

module.exports = { normalizeOsType };
