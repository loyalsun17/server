'use client';

import { countryFlagUrl } from '@/lib/targets/countryDisplay';

export function CountryFlag({ code, size = '16' }: { code: string; size?: '16' | '20' }) {
  const { src, srcSet, width, height } = countryFlagUrl(code, size);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- CDN flag; emoji unreliable on Windows
    <img
      src={src}
      srcSet={srcSet}
      width={width}
      height={height}
      alt=""
      loading="lazy"
      decoding="async"
      style={{ display: 'block', borderRadius: 2, flexShrink: 0 }}
    />
  );
}
