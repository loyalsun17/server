'use client';

import Image from 'next/image';
import { BANNER_HEIGHT, BANNER_WIDTH, bannerSrc } from './banner';
import { useThemeAppearance } from '@/providers/ThemeAppearanceProvider';

type Props = {
  className?: string;
  priority?: boolean;
};

export function BrandBanner({ className, priority }: Props) {
  const { appearance } = useThemeAppearance();

  return (
    <Image
      src={bannerSrc(appearance)}
      alt="Otter Warriors"
      width={BANNER_WIDTH}
      height={BANNER_HEIGHT}
      unoptimized
      className={className}
      priority={priority}
    />
  );
}
