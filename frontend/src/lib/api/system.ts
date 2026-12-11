import { apiFetch } from './client';

export type SystemMetrics = {
  timestamp: string;
  host: string;
  platform: string;
  uptimeSec: number;
  cpu: { usagePercent: number; cores: number };
  memory: { totalBytes: number; usedBytes: number; usagePercent: number };
  storage: {
    mount: string;
    totalBytes: number;
    usedBytes: number;
    usagePercent: number;
  } | null;
  network: {
    iface: string | null;
    rxBytesPerSec: number;
    txBytesPerSec: number;
  };
  database: { status: 'connected' | 'disconnected'; driver: string | null };
};

export function fetchSystemMetrics() {
  return apiFetch<{ data: SystemMetrics }>('/system/metrics');
}
