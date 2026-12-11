import type { AuthUser } from '@/lib/auth/types';
import { apiFetch } from './client';

export type LoginResult =
  | { token: string; user: AuthUser; requiresTwoFactor?: false }
  | {
      requiresTwoFactor: true;
      twoFactorToken: string;
      user: Pick<AuthUser, 'id' | 'email' | 'name'>;
    };

export function login(input: { email: string; password: string }) {
  return apiFetch<{ data: LoginResult }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
    auth: false,
  });
}

export function loginTwoFactor(input: { twoFactorToken: string; code: string }) {
  return apiFetch<{ data: { token: string; user: AuthUser } }>('/auth/login/2fa', {
    method: 'POST',
    body: JSON.stringify(input),
    auth: false,
  });
}

export function fetchMe() {
  return apiFetch<{ data: AuthUser }>('/auth/me');
}
