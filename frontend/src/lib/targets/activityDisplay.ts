import type { TargetActivity } from '@/lib/api/targetActivities';
import { inferCountryCode, shortCountryLabel } from '@/lib/targets/countryDisplay';

export function shortLocation(activity: TargetActivity) {
  const code = inferCountryCode(activity.location, activity.countryCode);
  if (code) return shortCountryLabel(code);
  if (!activity.location) return '—';
  if (activity.location === 'Private network') return 'LAN';
  const parts = activity.location.split(',').map((p) => p.trim());
  return parts[parts.length - 1] ?? activity.location;
}

export function activityCountryCode(activity: TargetActivity) {
  return inferCountryCode(activity.location, activity.countryCode);
}

export function activitySummaryParts(activity: TargetActivity) {
  return {
    botName: activity.botName,
    hostname: activity.hostname?.trim() || '—',
    location: shortLocation(activity),
    countryCode: activityCountryCode(activity),
    username: activity.username?.trim() || '—',
  };
}

export function activityKindLabel(kind: TargetActivity['kind']) {
  switch (kind) {
    case 'new':
      return 'New';
    case 'online':
      return 'Online';
    case 'offline':
      return 'Offline';
  }
}

export function activityKindStyles(kind: TargetActivity['kind']) {
  switch (kind) {
    case 'new':
      return {
        border: 'var(--red-a7)',
        background: 'var(--red-a2)',
        badgeColor: 'red' as const,
        badgeVariant: 'solid' as const,
      };
    case 'online':
      return {
        border: 'var(--green-a6)',
        background: 'var(--green-a2)',
        badgeColor: 'green' as const,
        badgeVariant: 'soft' as const,
      };
    case 'offline':
      return {
        border: 'var(--gray-a5)',
        background: 'var(--gray-a2)',
        badgeColor: 'gray' as const,
        badgeVariant: 'soft' as const,
      };
  }
}
