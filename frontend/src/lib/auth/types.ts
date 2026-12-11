export type UserRole = 'super_admin' | 'admin' | 'user';

export type ThemeAppearance = 'light' | 'dark';

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  twoFactorEnabled?: boolean;
  themeAppearance?: ThemeAppearance;
  botTokenIds?: number[];
  createdAt: string;
  updatedAt: string;
};

export function isAdmin(user: AuthUser | null): boolean {
  return user?.role === 'super_admin' || user?.role === 'admin';
}

export function isSuperAdmin(user: AuthUser | null): boolean {
  return user?.role === 'super_admin';
}
