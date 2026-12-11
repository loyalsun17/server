import { checkingStatusLabel, normalizeCheckingStatus } from '@/lib/targets/checkingStatus';
import { normalizeTargetOs, type TargetOsKind } from '@/lib/targets/osType';
import { isTargetOnline } from '@/lib/targets/targetPresence';
import type { BotTarget } from '@/lib/api/targets';

export { isTargetOnline, TARGET_ONLINE_THRESHOLD_MS } from '@/lib/targets/targetPresence';

export type TargetStatusFilter = 'all' | 'online' | 'offline';
export type TargetOsFilter = 'all' | TargetOsKind;

export type TargetSortColumn =
  | 'hostname'
  | 'location'
  | 'username'
  | 'botName'
  | 'status'
  | 'lastSeenAt';

export type SortDirection = 'asc' | 'desc';

export type TargetListFilters = {
  query: string;
  status: TargetStatusFilter;
  os: TargetOsFilter;
};

export type TargetListSort = {
  column: TargetSortColumn;
  direction: SortDirection;
};

function searchHaystack(target: BotTarget) {
  return [
    target.hostname,
    target.targetKey,
    target.username,
    target.botName,
    target.location,
    target.ipAddress,
    target.osType,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function compareStrings(a: string | null | undefined, b: string | null | undefined) {
  return (a ?? '').localeCompare(b ?? '', undefined, { sensitivity: 'base' });
}

export function filterTargets(
  targets: BotTarget[],
  filters: TargetListFilters,
  nowMs: number,
  onlineThresholdMs: number
) {
  const q = filters.query.trim().toLowerCase();
  return targets.filter((t) => {
    if (q && !searchHaystack(t).includes(q)) return false;
    if (filters.os !== 'all' && normalizeTargetOs(t.osType) !== filters.os) return false;
    if (filters.status !== 'all') {
      const online = isTargetOnline(
        t.lastSeenAt,
        nowMs,
        onlineThresholdMs,
        t.presenceStatus
      );
      if (filters.status === 'online' && !online) return false;
      if (filters.status === 'offline' && online) return false;
    }
    return true;
  });
}

export function sortTargets(
  targets: BotTarget[],
  sort: TargetListSort,
  nowMs: number,
  onlineThresholdMs: number
) {
  const dir = sort.direction === 'asc' ? 1 : -1;
  const list = [...targets];
  list.sort((a, b) => {
    let cmp = 0;
    switch (sort.column) {
      case 'hostname':
        cmp = compareStrings(a.hostname ?? a.targetKey, b.hostname ?? b.targetKey);
        break;
      case 'location':
        cmp = compareStrings(a.location, b.location);
        break;
      case 'username':
        cmp = compareStrings(a.username, b.username);
        break;
      case 'botName':
        cmp = compareStrings(a.botName, b.botName);
        break;
      case 'status': {
        cmp = checkingStatusLabel(a.checkingStatus).localeCompare(
          checkingStatusLabel(b.checkingStatus),
          undefined,
          { sensitivity: 'base' }
        );
        break;
      }
      case 'lastSeenAt':
        cmp = new Date(a.lastSeenAt).getTime() - new Date(b.lastSeenAt).getTime();
        break;
      default:
        cmp = 0;
    }
    return cmp * dir;
  });
  return list;
}

export function paginateTargets<T>(items: T[], page: number, pageSize: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total,
    totalPages,
    page: safePage,
    pageSize,
  };
}

export function toggleSort(
  current: TargetListSort,
  column: TargetSortColumn
): TargetListSort {
  if (current.column === column) {
    return { column, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { column, direction: 'asc' };
}

export function countActiveFilters(filters: TargetListFilters) {
  let n = 0;
  if (filters.status !== 'all') n += 1;
  if (filters.os !== 'all') n += 1;
  return n;
}
