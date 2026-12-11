'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { fetchSystemMetrics, type SystemMetrics } from '@/lib/api/system';
import type { ChartPoint, DualChartPoint } from '@/components/server/types';
import { HISTORY_LENGTH } from '@/components/server/types';
import { useDocumentVisible } from '@/lib/hooks/useDocumentVisible';

const POLL_MS = 10_000;

type SystemMetricsContextValue = {
  metrics: SystemMetrics | null;
  error: string | null;
  updatedAt: Date | null;
  cpuHistory: ChartPoint[];
  ramHistory: ChartPoint[];
  networkHistory: DualChartPoint[];
  refresh: () => Promise<void>;
};

const SystemMetricsContext = createContext<SystemMetricsContextValue | null>(null);

function timeLabel() {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function pushSingle(history: ChartPoint[], value: number): ChartPoint[] {
  return [...history, { time: timeLabel(), value }].slice(-HISTORY_LENGTH);
}

function pushDual(history: DualChartPoint[], inVal: number, outVal: number): DualChartPoint[] {
  return [...history, { time: timeLabel(), in: inVal, out: outVal }].slice(-HISTORY_LENGTH);
}

export function SystemMetricsProvider({ children }: { children: React.ReactNode }) {
  const documentVisible = useDocumentVisible();
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [cpuHistory, setCpuHistory] = useState<ChartPoint[]>([]);
  const [ramHistory, setRamHistory] = useState<ChartPoint[]>([]);
  const [networkHistory, setNetworkHistory] = useState<DualChartPoint[]>([]);

  const load = useCallback(async () => {
    try {
      const { data } = await fetchSystemMetrics();
      setMetrics(data);
      setUpdatedAt(new Date());
      setError(null);
      setCpuHistory((h) => pushSingle(h, data.cpu.usagePercent));
      setRamHistory((h) => pushSingle(h, data.memory.usagePercent));
      setNetworkHistory((h) =>
        pushDual(h, data.network.rxBytesPerSec, data.network.txBytesPerSec)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load metrics');
    }
  }, []);

  useEffect(() => {
    if (!documentVisible) return;
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load, documentVisible]);

  const value = useMemo(
    () => ({
      metrics,
      error,
      updatedAt,
      cpuHistory,
      ramHistory,
      networkHistory,
      refresh: load,
    }),
    [metrics, error, updatedAt, cpuHistory, ramHistory, networkHistory, load]
  );

  return (
    <SystemMetricsContext.Provider value={value}>{children}</SystemMetricsContext.Provider>
  );
}

export function useSystemMetrics() {
  const ctx = useContext(SystemMetricsContext);
  if (!ctx) {
    throw new Error('useSystemMetrics must be used within SystemMetricsProvider');
  }
  return ctx;
}
