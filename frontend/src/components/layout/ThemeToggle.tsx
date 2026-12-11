'use client';

import { IconButton, Tooltip } from '@radix-ui/themes';
import { MoonIcon, SunIcon } from '@radix-ui/react-icons';
import { useThemeAppearance } from '@/providers/ThemeAppearanceProvider';

export function ThemeToggle() {
  const { appearance, toggleAppearance } = useThemeAppearance();
  const isDark = appearance === 'dark';

  return (
    <Tooltip content={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
      <IconButton
        type="button"
        size="2"
        variant="soft"
        color="gray"
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        onClick={toggleAppearance}
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
      </IconButton>
    </Tooltip>
  );
}
