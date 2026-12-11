'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Theme } from '@radix-ui/themes';

import { saveThemeAppearance } from '@/lib/api/account';
import { getAuthToken } from '@/lib/auth/token';
import type { ThemeAppearance } from '@/lib/auth/types';
import { useAuth } from '@/providers/AuthProvider';

const STORAGE_KEY = 'ow-appearance';

export type { ThemeAppearance };

type ThemeAppearanceContextValue = {
  appearance: ThemeAppearance;
  setAppearance: (value: ThemeAppearance) => void;
  toggleAppearance: () => void;
};

const ThemeAppearanceContext = createContext<ThemeAppearanceContextValue | null>(
  null
);

function readStoredAppearance(): ThemeAppearance {
  if (typeof window === 'undefined') return 'light';
  return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
}

function normalizeAppearance(value: string | null | undefined): ThemeAppearance {
  return value === 'dark' ? 'dark' : 'light';
}

export function ThemeAppearanceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [appearance, setAppearanceState] = useState<ThemeAppearance>('light');
  const lastSyncedUserId = useRef<number | null>(null);

  useEffect(() => {
    setAppearanceState(readStoredAppearance());
  }, []);

  useEffect(() => {
    if (!user) {
      lastSyncedUserId.current = null;
      return;
    }
    const fromAccount = normalizeAppearance(user.themeAppearance);
    if (lastSyncedUserId.current === user.id) return;
    lastSyncedUserId.current = user.id;
    setAppearanceState(fromAccount);
  }, [user]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, appearance);
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(appearance);
  }, [appearance]);

  const persistAppearance = useCallback((value: ThemeAppearance) => {
    if (!getAuthToken()) return;
    void saveThemeAppearance(value).catch(() => {
      /* keep local choice if save fails */
    });
  }, []);

  const setAppearance = useCallback(
    (value: ThemeAppearance) => {
      setAppearanceState(value);
      persistAppearance(value);
    },
    [persistAppearance]
  );

  const toggleAppearance = useCallback(() => {
    setAppearanceState((current) => {
      const next = current === 'light' ? 'dark' : 'light';
      persistAppearance(next);
      return next;
    });
  }, [persistAppearance]);

  const value = useMemo(
    () => ({ appearance, setAppearance, toggleAppearance }),
    [appearance, setAppearance, toggleAppearance]
  );

  return (
    <ThemeAppearanceContext.Provider value={value}>
      <Theme
        appearance={appearance}
        accentColor="iris"
        grayColor="slate"
        radius="medium"
        scaling="100%"
        panelBackground="translucent"
        hasBackground={false}
      >
        {children}
      </Theme>
    </ThemeAppearanceContext.Provider>
  );
}

export function useThemeAppearance() {
  const ctx = useContext(ThemeAppearanceContext);
  if (!ctx) {
    throw new Error('useThemeAppearance must be used within ThemeAppearanceProvider');
  }
  return ctx;
}
