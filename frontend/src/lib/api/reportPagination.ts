export type RowPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type PaginatedListResponse<T> = {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type ReportDetailResponse<T> = {
  data: T & { rowPagination: RowPagination };
};

export const DEFAULT_HISTORY_PAGE_SIZE = 10;
export const DEFAULT_ROW_PAGE_SIZE = 25;
export const ROW_PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

export function buildReportListQuery(page: number, pageSize: number) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  return params.toString();
}

export function buildReportRowQuery(rowPage: number, rowPageSize: number, extra?: Record<string, string>) {
  const params = new URLSearchParams();
  params.set('rowPage', String(rowPage));
  params.set('rowPageSize', String(rowPageSize));
  if (extra) {
    for (const [k, v] of Object.entries(extra)) params.set(k, v);
  }
  return params.toString();
}
