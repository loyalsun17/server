/** ISO 3166-1 alpha-2 → common short label */
export const SHORT_COUNTRY: Record<string, string> = {
  GB: 'UK',
  US: 'US',
  AE: 'UAE',
};

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  'United Kingdom': 'GB',
  'United States': 'US',
  'United Arab Emirates': 'AE',
};

export function shortCountryLabel(countryCode: string) {
  const upper = countryCode.toUpperCase();
  return SHORT_COUNTRY[upper] ?? upper;
}

export function inferCountryCode(
  location: string | null | undefined,
  countryCode: string | null | undefined
) {
  const fromApi = countryCode?.trim();
  if (fromApi) return fromApi.toUpperCase();
  if (!location) return null;
  const last = location.split(',').pop()?.trim();
  if (!last) return null;
  return COUNTRY_NAME_TO_CODE[last] ?? null;
}

export function countryFlagUrl(code: string, size: '16' | '20' = '16') {
  const cc = code.toLowerCase();
  if (size === '20') {
    return {
      src: `https://flagcdn.com/20x15/${cc}.png`,
      srcSet: `https://flagcdn.com/40x30/${cc}.png 2x`,
      width: 20,
      height: 15,
    };
  }
  return {
    src: `https://flagcdn.com/16x12/${cc}.png`,
    srcSet: `https://flagcdn.com/32x24/${cc}.png 2x`,
    width: 16,
    height: 12,
  };
}
