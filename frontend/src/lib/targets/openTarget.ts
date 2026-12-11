import type { BotTarget } from '@/lib/api/targets';

export function targetOpenUrl(target: BotTarget): string | null {
  if (target.ipAddress) return `http://${target.ipAddress}`;
  if (target.hostname) return `http://${target.hostname}`;
  return null;
}

export function openTargetInNewTab(target: BotTarget) {
  const url = targetOpenUrl(target);
  if (!url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
