import type { AuthUser, UserRole } from '@/lib/auth/types';
import { apiFetch } from '../client';

export function listAdminUsers() {
  return apiFetch<{ data: AuthUser[] }>('/admin/users');
}

export function createAdminUser(input: {
  email: string;
  name: string;
  password: string;
  role: UserRole;
  botTokenIds?: number[];
}) {
  return apiFetch<{ data: AuthUser }>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAdminUser(
  id: number,
  input: {
    email?: string;
    name?: string;
    password?: string;
    role?: UserRole;
    botTokenIds?: number[];
  }
) {
  return apiFetch<{ data: AuthUser }>(`/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteAdminUser(id: number) {
  return apiFetch<void>(`/admin/users/${id}`, { method: 'DELETE' });
}
