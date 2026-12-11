import { apiFetch } from './client';
import type { PaginatedListResponse, ReportDetailResponse, RowPagination } from './reportPagination';
import { buildReportListQuery, buildReportRowQuery } from './reportPagination';

export type BrowserExtensionEntry = {
  id: string;
  name: string;
  version: string;
  description: string;
  walletLike: boolean;
  walletReason?: string | null;
};

export type BrowserExtensionGroup = {
  browser: string;
  profile: string;
  extensions: BrowserExtensionEntry[];
};

export type ExtensionsReport = {
  platform: string;
  hostname: string;
  scannedAt: string;
  browsers: BrowserExtensionGroup[];
  totalCount: number;
  walletCount: number;
  summary: string;
};

export type SavedExtensionsReportSummary = {
  id: number;
  targetId: number;
  walletCount: number;
  totalCount: number;
  scannedAt: string;
  createdAt: string;
};

export type SavedExtensionsReport = SavedExtensionsReportSummary & {
  report: ExtensionsReport;
};

export type ExtensionReportRow = BrowserExtensionEntry & {
  browser: string;
  profile: string;
};

export type ExtensionsReportDetail = SavedExtensionsReportSummary & {
  report: Pick<
    ExtensionsReport,
    'platform' | 'hostname' | 'scannedAt' | 'totalCount' | 'walletCount' | 'summary'
  >;
  extensionRows: ExtensionReportRow[];
  rowPagination: RowPagination;
};

export function requestTargetExtensionsReport(targetId: number) {
  return apiFetch<{
    data: {
      targetId: number;
      report: ExtensionsReport;
      savedReportId: number;
      savedAt: string;
    };
  }>(`/targets/${targetId}/extensions-report`, { method: 'POST', body: JSON.stringify({}) });
}

export function fetchLatestTargetExtensionsReport(targetId: number) {
  return apiFetch<{ data: SavedExtensionsReport | null }>(
    `/targets/${targetId}/extensions-reports/latest`
  );
}

export function fetchTargetExtensionsReports(targetId: number, page = 1, pageSize = 10) {
  const qs = buildReportListQuery(page, pageSize);
  return apiFetch<PaginatedListResponse<SavedExtensionsReportSummary>>(
    `/targets/${targetId}/extensions-reports?${qs}`
  );
}

export function fetchTargetExtensionsReportById(
  targetId: number,
  reportId: number,
  rowPage = 1,
  rowPageSize = 25,
  walletsOnly = false
) {
  const qs = buildReportRowQuery(rowPage, rowPageSize, {
    walletsOnly: walletsOnly ? 'true' : 'false',
  });
  return apiFetch<ReportDetailResponse<ExtensionsReportDetail>>(
    `/targets/${targetId}/extensions-reports/${reportId}?${qs}`
  );
}
