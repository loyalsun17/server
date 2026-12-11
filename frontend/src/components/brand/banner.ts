import type { ThemeAppearance } from '@/providers/ThemeAppearanceProvider';

/** Bump NEXT_PUBLIC_BANNER_VERSION in .env.local after replacing PNGs. */
export const BANNER_PATHS: Record<ThemeAppearance, string> = {
  light: '/otter-warriors-banner-light.png',
  dark: '/otter-warriors-banner-dark.png',
};

/** Display size; source PNGs are trimmed to content bounds (transparent background). */
export const BANNER_WIDTH = 230;
export const BANNER_HEIGHT = 71;

export function bannerSrc(appearance: ThemeAppearance = 'light'): string {
  const path = BANNER_PATHS[appearance];
  const version = process.env.NEXT_PUBLIC_BANNER_VERSION;
  if (!version) return path;
  return `${path}?v=${encodeURIComponent(version)}`;
}
