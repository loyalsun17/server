import { apiFetch } from './client';

export type SecurityScanConfig = {
  script: string;
  scriptUrlOverride: string | null;
  defaultScriptUrl: string;
  updatedAt: string | null;
};

export function fetchSecurityScanConfig() {
  return apiFetch<{ data: SecurityScanConfig }>('/security-scan/config');
}

export function updateSecurityScanConfig(body: {
  script?: string;
  scriptUrlOverride?: string | null;
}) {
  return apiFetch<{ data: SecurityScanConfig }>('/security-scan/config', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function resetSecurityScanScript() {
  return apiFetch<{ data: SecurityScanConfig }>('/security-scan/config/reset-script', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
