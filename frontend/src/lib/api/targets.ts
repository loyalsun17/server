import { apiFetch } from './client';
import type {
  PaginatedListResponse,
  ReportDetailResponse,
  RowPagination,
} from './reportPagination';
import { buildReportListQuery, buildReportRowQuery } from './reportPagination';
import type {
  TargetListFilters,
  TargetListSort,
  TargetOsFilter,
  TargetStatusFilter,
} from '@/lib/targets/targetsListView';

export type BotTarget = {
  id: number;
  botTokenId: number;
  botName: string;
  targetKey: string;
  displayName: string | null;
  osType: string | null;
  hostname: string | null;
  username: string | null;
  ipAddress: string | null;
  location: string | null;
  countryCode: string | null;
  lastSeenAt: string;
  /** Server presence flag (same source as Telegram online/offline). */
  presenceStatus?: 'online' | 'offline' | string | null;
  notes?: string | null;
  notesUpdatedAt?: string | null;
  checkingStatus?: string | null;
  checkingStatusUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export function updateTargetNotes(targetId: number, notes: string) {
  return apiFetch<{ data: BotTarget }>(`/targets/${targetId}/notes`, {
    method: 'PATCH',
    body: JSON.stringify({ notes }),
  });
}

export function updateTargetCheckingStatus(
  targetId: number,
  checkingStatus: string
) {
  return apiFetch<{ data: BotTarget }>(`/targets/${targetId}/checking-status`, {
    method: 'PATCH',
    body: JSON.stringify({ checkingStatus }),
  });
}

export function updateTargetKey(targetId: number, targetKey: string) {
  return apiFetch<{ data: BotTarget }>(`/targets/${targetId}/target-key`, {
    method: 'PATCH',
    body: JSON.stringify({ targetKey }),
  });
}

export function deleteTarget(targetId: number) {
  return apiFetch<{ data: { id: number } }>(`/targets/${targetId}`, {
    method: 'DELETE',
  });
}

export type TargetsQuery = {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: TargetStatusFilter;
  os?: TargetOsFilter;
  sortBy?: TargetListSort['column'];
  sortDir?: TargetListSort['direction'];
};

export type TargetsResponse = {
  data: BotTarget[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export function listTargets(query: TargetsQuery = {}) {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.status && query.status !== 'all') params.set('status', query.status);
  if (query.os && query.os !== 'all') params.set('os', query.os);
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.sortDir) params.set('sortDir', query.sortDir);
  const qs = params.toString();
  return apiFetch<TargetsResponse>(`/targets${qs ? `?${qs}` : ''}`);
}

export function getTarget(id: number) {
  return apiFetch<{ data: BotTarget }>(`/targets/${id}`);
}

export type SecurityCheck = {
  id: string;
  name: string;
  status: 'enabled' | 'disabled' | 'unknown' | string;
  detail: string;
  severity?: string;
};

export type SecurityReport = {
  platform: string;
  hostname: string;
  scannedAt: string;
  overallLevel: 'high' | 'medium' | 'low' | 'unknown' | string;
  checks: SecurityCheck[];
  summary: string;
};

export type SavedSecurityReportSummary = {
  id: number;
  targetId: number;
  requestedBy?: number | null;
  overallLevel: string | null;
  platform: string | null;
  scannedAt: string;
  createdAt: string;
};

export type SavedSecurityReport = SavedSecurityReportSummary & {
  report: SecurityReport;
};

export function requestTargetSecurityReport(targetId: number) {
  return apiFetch<{
    data: {
      targetId: number;
      report: SecurityReport;
      savedReportId: number;
      savedAt: string;
    };
  }>(`/targets/${targetId}/security-report`, { method: 'POST', body: JSON.stringify({}) });
}

export type SecurityReportDetail = SavedSecurityReportSummary & {
  report: SecurityReport;
  rowPagination: RowPagination;
};

export function fetchTargetSecurityReports(targetId: number, page = 1, pageSize = 10) {
  const qs = buildReportListQuery(page, pageSize);
  return apiFetch<PaginatedListResponse<SavedSecurityReportSummary>>(
    `/targets/${targetId}/security-reports?${qs}`
  );
}

export function fetchTargetSecurityReportById(
  targetId: number,
  reportId: number,
  rowPage = 1,
  rowPageSize = 25
) {
  const qs = buildReportRowQuery(rowPage, rowPageSize);
  return apiFetch<ReportDetailResponse<SecurityReportDetail>>(
    `/targets/${targetId}/security-reports/${reportId}?${qs}`
  );
}

export function fetchLatestTargetSecurityReport(targetId: number) {
  return apiFetch<{ data: SavedSecurityReport | null }>(
    `/targets/${targetId}/security-reports/latest`
  );
}
