export type NavIconKey =
  | 'home'
  | 'targets'
  | 'browse'
  | 'settings'
  | 'users'
  | 'liveBots'
  | 'adminSettings';

export const MAIN_NAV: ReadonlyArray<{
  href: string;
  label: string;
  icon: NavIconKey;
}> = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/targets', label: 'Targets', icon: 'targets' },
  { href: '/browse', label: 'Browse', icon: 'browse' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
];

export const ADMIN_NAV = [] as const;

export const SUPER_ADMIN_NAV: ReadonlyArray<{
  href: string;
  label: string;
  icon: NavIconKey;
}> = [
  { href: '/admin/users', label: 'Users', icon: 'users' },
  { href: '/admin/live-bots', label: 'Live Bots', icon: 'liveBots' },
  { href: '/admin/settings', label: 'Admin settings', icon: 'adminSettings' },
];

export function isAdminPath(pathname: string) {
  return pathname.startsWith('/admin');
}
