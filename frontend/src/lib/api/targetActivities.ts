import { apiFetch } from './client';

export type TargetActivityKind = 'new' | 'online' | 'offline';

export type TargetActivity = {
  id: number;
  kind: TargetActivityKind;
  botTokenId: number;
  targetId: number;
  botName: string;
  hostname: string | null;
  username: string | null;
  location: string | null;
  countryCode: string | null;
  occurredAt: string;
};

export type TargetActivitiesQuery = {
  page?: number;
  pageSize?: number;
  q?: string;
  kind?: TargetActivityKind | 'all' | '';
};

export type TargetActivitiesResponse = {
  data: TargetActivity[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export function listTargetActivities(query: TargetActivitiesQuery = {}) {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.kind && query.kind !== 'all') params.set('kind', query.kind);
  const qs = params.toString();
  return apiFetch<TargetActivitiesResponse>(
    `/target-activities${qs ? `?${qs}` : ''}`
  );
}
