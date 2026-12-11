'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ExitIcon, PersonIcon } from '@radix-ui/react-icons';
import { Box, Button, Flex, Separator, Text } from '@radix-ui/themes';
import { RoleBadge } from '@/components/auth/RoleBadge';
import { SidebarLogo } from '@/components/brand/SidebarLogo';
import { NavItemIcon } from '@/components/layout/navIcons';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useAuth } from '@/providers/AuthProvider';
import { isSuperAdmin } from '@/lib/auth/types';
import { LEFT_SIDEBAR_WIDTH } from '@/components/layout/sidebarSizes';
import { MAIN_NAV, SUPER_ADMIN_NAV, type NavIconKey } from '@/lib/navigation';

function NavLink({
  href,
  label,
  icon,
  active,
  nested,
}: {
  href: string;
  label: string;
  icon: NavIconKey;
  active: boolean;
  nested?: boolean;
}) {
  return (
    <Link href={href} style={{ textDecoration: 'none' }}>
      <Box
        px="3"
        py="2"
        ml={nested ? '3' : '0'}
        style={{
          borderRadius: 'var(--radius-2)',
          background: active ? 'var(--accent-a3)' : 'transparent',
          color: active ? 'var(--accent-11)' : 'var(--gray-11)',
          boxShadow: active ? 'inset 0 0 0 1px var(--accent-a5)' : 'none',
        }}
      >
        <Flex className="icon-title-row" gap="2">
          <span className="inline-icon" style={{ width: 15, height: 15, color: 'inherit' }}>
            <NavItemIcon icon={icon} size={15} />
          </span>
          <Text size="2" weight={active ? 'medium' : 'regular'} style={{ lineHeight: '15px' }}>
            {label}
          </Text>
        </Flex>
      </Box>
    </Link>
  );
}

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const showSuperAdmin = Boolean(user && isSuperAdmin(user));

  return (
    <Box
      asChild
      className="site-panel site-app-sidebar"
      style={{
        width: LEFT_SIDEBAR_WIDTH,
        flexShrink: 0,
        borderRight: '1px solid var(--gray-a4)',
      }}
    >
      <aside>
        <Flex direction="column" height="100%" px="3" py="4" gap="4" style={{ minHeight: 0 }}>
          <Box px="1">
            <SidebarLogo />
          </Box>

          <Separator size="4" />

          <Box style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            <Flex direction="column" gap="1" asChild>
              <nav aria-label="Main">
                {MAIN_NAV.map((item) => (
                  <NavLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    icon={item.icon}
                    active={isActive(pathname, item.href)}
                  />
                ))}

                {showSuperAdmin && (
                  <Box mt="2">
                    <Box px="3" mb="1">
                      <Text
                        size="1"
                        weight="medium"
                        color="gray"
                        style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}
                      >
                        Admin control
                      </Text>
                    </Box>
                    <Flex direction="column" gap="1" asChild>
                      <nav aria-label="Admin control">
                        {SUPER_ADMIN_NAV.map((item) => (
                          <NavLink
                            key={item.href}
                            href={item.href}
                            label={item.label}
                            icon={item.icon}
                            active={isActive(pathname, item.href)}
                            nested
                          />
                        ))}
                      </nav>
                    </Flex>
                  </Box>
                )}
              </nav>
            </Flex>
          </Box>

          <Separator size="4" />

          <Flex direction="column" gap="3" px="1">
            <Flex align="center" justify="between" gap="2">
              <Text size="1" color="gray" weight="medium">
                Theme
              </Text>
              <ThemeToggle />
            </Flex>

            {user && (
              <Flex direction="column" gap="2">
                <Flex align="center" justify="start" gap="2" wrap="wrap">
                  <Flex align="center" gap="1" style={{ color: 'var(--gray-11)' }}>
                    <PersonIcon width={14} height={14} />
                    <Text size="2" weight="medium">
                      {user.name}
                    </Text>
                  </Flex>
                  <Box>
                    <RoleBadge role={user.role} />
                  </Box>
                </Flex>
                <Button variant="soft" color="gray" size="2" onClick={logout}>
                  <ExitIcon />
                  Sign out
                </Button>
              </Flex>
            )}
          </Flex>
        </Flex>
      </aside>
    </Box>
  );
}
