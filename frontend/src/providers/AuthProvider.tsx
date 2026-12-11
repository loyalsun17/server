'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  fetchMe,
  login as loginRequest,
  loginTwoFactor,
} from '@/lib/api/auth';
import { setAuthToken, getAuthToken } from '@/lib/auth/token';
import type { AuthUser } from '@/lib/auth/types';

type LoginResponse =
  | { requiresTwoFactor: false }
  | {
      requiresTwoFactor: true;
      twoFactorToken: string;
      user: Pick<AuthUser, 'id' | 'email' | 'name'>;
    };

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResponse>;
  completeTwoFactorLogin: (twoFactorToken: string, code: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getAuthToken()) {
      setUser(null);
      return;
    }
    const { data } = await fetchMe();
    setUser(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (getAuthToken()) {
          const { data } = await fetchMe();
          if (!cancelled) setUser(data);
        }
      } catch {
        setAuthToken(null);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await loginRequest({ email, password });
    if ('requiresTwoFactor' in data && data.requiresTwoFactor) {
      return {
        requiresTwoFactor: true as const,
        twoFactorToken: data.twoFactorToken,
        user: data.user,
      };
    }
    setAuthToken(data.token);
    setUser(data.user);
    return { requiresTwoFactor: false as const };
  }, []);

  const completeTwoFactorLogin = useCallback(async (twoFactorToken: string, code: string) => {
    const { data } = await loginTwoFactor({ twoFactorToken, code });
    setAuthToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, completeTwoFactorLogin, logout, refresh }),
    [user, loading, login, completeTwoFactorLogin, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
