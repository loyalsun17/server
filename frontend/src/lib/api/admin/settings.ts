import { apiFetch } from '@/lib/api/client';

export type InjectionTargetMeta = {
  id: string;
  label: string;
  description: string;
};

export type AdminSystemSettings = {
  autoInjectionEnabled: boolean;
  autoInjectionApps: string[];
  updatedAt: string | null;
  updatedBy: number | null;
  injectionTargets: InjectionTargetMeta[];
};

export function getAdminSettings() {
  return apiFetch<{ data: AdminSystemSettings }>('/admin/settings');
}

export function saveAdminSettings(payload: {
  autoInjectionEnabled: boolean;
  autoInjectionApps: string[];
}) {
  return apiFetch<{ data: AdminSystemSettings }>('/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
