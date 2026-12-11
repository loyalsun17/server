import { apiFetch } from './client';

export type HealthResponse = {
  status: 'ok' | 'degraded';
  timestamp: string;
  database: 'connected' | 'disconnected';
  driver?: 'postgres' | null;
};

export function getHealth() {
  return apiFetch<HealthResponse>('/health', { auth: false });
}
