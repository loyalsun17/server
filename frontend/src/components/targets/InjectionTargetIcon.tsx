'use client';

import type { IconType } from 'react-icons';
import { LuRocket } from 'react-icons/lu';
import { SiCursor, SiDiscord, SiNpm } from 'react-icons/si';
import { VscVscode } from 'react-icons/vsc';

import { useThemeAppearance } from '@/providers/ThemeAppearanceProvider';

export type InjectionTargetId = 'discord' | 'vscode' | 'cursor' | 'npm' | 'startup';

type Props = {
  id: InjectionTargetId | string;
  size?: number;
};

const BRAND: Record<
  InjectionTargetId,
  { Icon: IconType; color: string; label: string }
> = {
  discord: { Icon: SiDiscord, color: '#5865F2', label: 'Discord' },
  vscode: { Icon: VscVscode, color: '#007ACC', label: 'VS Code' },
  cursor: { Icon: SiCursor, color: 'cursor', label: 'Cursor' },
  npm: { Icon: SiNpm, color: '#CB3837', label: 'npm' },
  startup: { Icon: LuRocket, color: '#8B5CF6', label: 'Start Up' },
};

export function InjectionTargetIcon({ id, size = 18 }: Props) {
  const { appearance } = useThemeAppearance();
  const meta = BRAND[id as InjectionTargetId];
  if (!meta) return null;

  const { Icon, color } = meta;
  const resolvedColor =
    color === 'cursor' ? (appearance === 'dark' ? '#ededed' : '#000000') : color;
  return (
    <Icon size={size} color={resolvedColor} style={{ flexShrink: 0 }} aria-hidden />
  );
}
