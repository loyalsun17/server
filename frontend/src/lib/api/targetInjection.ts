import { apiFetch } from '@/lib/api/client';

export type InjectionTargetMeta = {
  id: string;
  label: string;
  description: string;
};

export type InjectionTargetStatus = InjectionTargetMeta & {
  injected: boolean;
  available?: boolean;
  detail: string;
  hookPath?: string | null;
  stubPath: string | null;
  payloadPath: string | null;
  markerPath: string | null;
  installedAt: string | null;
  botScriptUrl: string | null;
};

export type InjectionStatusResponse = {
  targetId: number;
  checkedAt: string | null;
  saved?: boolean;
  targets: InjectionTargetStatus[];
};

export type InjectionStoredResponse = InjectionStatusResponse & {
  saved: boolean;
};

export async function fetchInjectionCatalog() {
  return apiFetch<{ data: { targets: InjectionTargetMeta[] } }>(
    '/targets/injection/catalog'
  );
}

export async function fetchTargetInjectionStored(targetId: number) {
  return apiFetch<{ data: InjectionStoredResponse }>(
    `/targets/${targetId}/injection/stored`
  );
}

export async function fetchTargetInjectionStatus(targetId: number) {
  return apiFetch<{ data: InjectionStatusResponse }>(
    `/targets/${targetId}/injection/status`
  );
}

export async function injectTargetApp(targetId: number, appId: string) {
  return apiFetch<{ data: InjectionStatusResponse & { apply: unknown } }>(
    `/targets/${targetId}/injection/${encodeURIComponent(appId)}/inject`,
    { method: 'POST', body: '{}' }
  );
}

export async function removeTargetAppInjection(targetId: number, appId: string) {
  return apiFetch<{ data: InjectionStatusResponse & { apply: unknown } }>(
    `/targets/${targetId}/injection/${encodeURIComponent(appId)}/remove`,
    { method: 'POST', body: '{}' }
  );
}

export async function checkAndInjectAllTargetApps(targetId: number) {
  return apiFetch<{
    data: InjectionStatusResponse & { applied: { appId: string; report: unknown }[] };
  }>(`/targets/${targetId}/injection/check-and-inject-all`, {
    method: 'POST',
    body: '{}',
  });
}
