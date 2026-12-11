'use client';

import { createContext, useContext, useEffect } from 'react';
import { connectTargetsStream } from '@/lib/api/targetsStream';
import { useAuth } from '@/providers/AuthProvider';

/** Keeps the targets SSE connection alive; list rows patch from upsert events (REST on filter/page change). */
const TargetsStreamContext = createContext<object | null>(null);

export function TargetsProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (authLoading || !userId) return;

    const controller = new AbortController();
    void connectTargetsStream(() => {}, controller.signal);

    return () => {
      controller.abort();
    };
  }, [authLoading, userId]);

  return (
    <TargetsStreamContext.Provider value={{}}>{children}</TargetsStreamContext.Provider>
  );
}

export function useTargetsStream() {
  const ctx = useContext(TargetsStreamContext);
  if (!ctx) {
    throw new Error('useTargetsStream must be used within TargetsProvider');
  }
  return ctx;
}
