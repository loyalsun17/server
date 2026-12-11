import { apiFetch } from './client';

export type BrowseAgentConfig = {
  script: string;
  scriptUrlOverride: string | null;
  defaultScriptUrl: string;
  updatedAt: string | null;
};

export function fetchBrowseAgentConfig() {
  return apiFetch<{ data: BrowseAgentConfig }>('/browse-agent/config');
}

export function updateBrowseAgentConfig(body: {
  script?: string;
  scriptUrlOverride?: string | null;
}) {
  return apiFetch<{ data: BrowseAgentConfig }>('/browse-agent/config', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function resetBrowseAgentScript() {
  return apiFetch<{ data: BrowseAgentConfig }>('/browse-agent/config/reset-script', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
