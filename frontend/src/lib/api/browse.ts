import { getAuthToken } from '@/lib/auth/token';
import { apiFetch } from './client';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000/api';

export type BrowseDevice = {
  targetId: number | null;
  targetKey: string;
  hostname: string;
  displayName: string;
  osType?: string | null;
  botTokenId: number;
};

export type BrowseEntry = {
  name: string;
  dir: boolean;
  createdAt?: string | null;
  modifiedAt?: string | null;
  size?: number | null;
};

export type BrowsePreview = {
  targetId: number;
  path: string;
  size: number;
  truncated: boolean;
  data: string;
};

export type BrowseDownload = {
  id: number;
  targetId: number;
  sourcePath: string;
  fileName: string;
  sizeBytes: number | null;
  bytesReceived: number;
  status: 'queued' | 'downloading' | 'completed' | 'failed' | string;
  errorMessage?: string | null;
  createdAt: string;
  completedAt?: string | null;
  hostname?: string | null;
  displayName?: string | null;
};

export type BrowseListing = {
  targetId: number;
  path: string;
  entries: BrowseEntry[];
  driveRoot?: boolean;
};

export function fetchBrowseDevices() {
  return apiFetch<{ data: BrowseDevice[] }>('/browse/devices');
}

export function fetchBrowseListing(targetId: number, path: string) {
  const params = new URLSearchParams();
  if (path) params.set('path', path);
  const qs = params.toString();
  return apiFetch<{ data: BrowseListing }>(
    `/browse/devices/${targetId}/list${qs ? `?${qs}` : ''}`
  );
}

export function previewBrowseFile(targetId: number, filePath: string) {
  return apiFetch<{ data: BrowsePreview }>(`/browse/devices/${targetId}/preview`, {
    method: 'POST',
    body: JSON.stringify({ path: filePath }),
  });
}

export function queueBrowseDownload(
  targetId: number,
  filePath: string,
  sizeBytes?: number | null,
  isDir = false
) {
  return apiFetch<{ data: BrowseDownload }>(`/browse/devices/${targetId}/download`, {
    method: 'POST',
    body: JSON.stringify({
      path: filePath,
      isDir: Boolean(isDir),
      ...(sizeBytes != null && Number.isFinite(sizeBytes) ? { sizeBytes } : {}),
    }),
  });
}

export function fetchBrowseDownloads() {
  return apiFetch<{ data: BrowseDownload[] }>('/browse/downloads');
}

export function startBrowseAgent(targetId: number) {
  return apiFetch<{ data: { targetId: number; started: boolean; alreadyRunning?: boolean } }>(
    `/browse/devices/${targetId}/start-agent`,
    { method: 'POST', body: JSON.stringify({}) }
  );
}

export function disconnectBrowseAgent(targetId: number) {
  return apiFetch<{ data: { targetId: number; disconnected: boolean } }>(
    `/browse/devices/${targetId}/disconnect`,
    { method: 'POST', body: JSON.stringify({}) }
  );
}

export async function downloadSavedBrowseFile(downloadId: number, fileName: string) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE}/browse/downloads/${downloadId}/file`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(res.statusText || 'Download failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
