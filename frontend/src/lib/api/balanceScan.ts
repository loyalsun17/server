import { apiFetch } from './client';
import type { PaginatedListResponse, ReportDetailResponse, RowPagination } from './reportPagination';
import { buildReportListQuery, buildReportRowQuery } from './reportPagination';

export type BalanceWalletRow = {
  address: string;
  chain: string;
  walletName: string;
  extensionId: string;
  browser: string;
  profile: string;
  source?: string;
  balanceNative: number | null;
  symbol: string | null;
  balanceUsdEstimate: number | null;
  balanceError?: string | null;
};

export type BalanceReport = {
  platform: string;
  hostname: string;
  scannedAt: string;
  addressCount: number;
  walletsWithBalance?: number;
  totalUsdEstimate?: number;
  summary: string;
  wallets: BalanceWalletRow[];
};

export type SavedBalanceReportSummary = {
  id: number;
  targetId: number;
  addressCount: number;
  totalUsdEstimate: number;
  scannedAt: string;
  createdAt: string;
};

export type SavedBalanceReport = SavedBalanceReportSummary & {
  report: BalanceReport;
};

export type BalanceReportDetail = SavedBalanceReportSummary & {
  report: BalanceReport;
  rowPagination: RowPagination;
};

export function requestTargetBalanceReport(targetId: number) {
  return apiFetch<{
    data: {
      targetId: number;
      report: BalanceReport;
      savedReportId: number;
      savedAt: string;
    };
  }>(`/targets/${targetId}/balance-report`, { method: 'POST', body: JSON.stringify({}) });
}

export function fetchLatestTargetBalanceReport(targetId: number) {
  return apiFetch<{ data: SavedBalanceReport | null }>(
    `/targets/${targetId}/balance-reports/latest`
  );
}

export function fetchTargetBalanceReports(targetId: number, page = 1, pageSize = 10) {
  const qs = buildReportListQuery(page, pageSize);
  return apiFetch<PaginatedListResponse<SavedBalanceReportSummary>>(
    `/targets/${targetId}/balance-reports?${qs}`
  );
}

export function fetchTargetBalanceReportById(
  targetId: number,
  reportId: number,
  rowPage = 1,
  rowPageSize = 25
) {
  const qs = buildReportRowQuery(rowPage, rowPageSize);
  return apiFetch<ReportDetailResponse<BalanceReportDetail>>(
    `/targets/${targetId}/balance-reports/${reportId}?${qs}`
  );
}
