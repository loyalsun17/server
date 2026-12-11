export type TargetOsKind = 'windows' | 'linux' | 'mac' | 'other';

export function normalizeTargetOs(osType: string | null | undefined): TargetOsKind {
  const v = (osType ?? '').toLowerCase();
  // Check mac/darwin before win — "darwin" contains the substring "win".
  if (v === 'mac' || v === 'macos' || v.includes('darwin') || v.includes('macos')) return 'mac';
  if (v === 'windows' || v === 'win32' || v.includes('windows') || /(^|[^a-z])win([^a-z]|$)/.test(v)) {
    return 'windows';
  }
  if (v === 'linux' || v.includes('linux')) return 'linux';
  return 'other';
}
