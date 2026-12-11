import type { ComponentType } from 'react';
import {
  CodeIcon,
  Crosshair2Icon,
  DesktopIcon,
  GearIcon,
  HomeIcon,
  MixerHorizontalIcon,
  PersonIcon,
} from '@radix-ui/react-icons';
import type { NavIconKey } from '@/lib/navigation';

const NAV_ICON_MAP: Record<NavIconKey, ComponentType<{ width?: number; height?: number }>> = {
  home: HomeIcon,
  targets: Crosshair2Icon,
  browse: DesktopIcon,
  settings: GearIcon,
  users: PersonIcon,
  liveBots: CodeIcon,
  adminSettings: MixerHorizontalIcon,
};

export function NavItemIcon({ icon, size = 16 }: { icon: NavIconKey; size?: number }) {
  const Icon = NAV_ICON_MAP[icon];
  return <Icon width={size} height={size} />;
}
