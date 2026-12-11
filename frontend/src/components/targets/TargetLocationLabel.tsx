'use client';

import { Flex, Text, Tooltip } from '@radix-ui/themes';
import { CountryFlag } from '@/components/targets/CountryFlag';
import { inferCountryCode, shortCountryLabel } from '@/lib/targets/countryDisplay';

type Props = {
  location: string | null;
  countryCode?: string | null;
  ipAddress?: string | null;
};

export function TargetLocationLabel({ location, countryCode, ipAddress }: Props) {
  if (!location) {
    if (ipAddress) {
      return (
        <Text size="2" color="gray">
          Resolving…
        </Text>
      );
    }
    return (
      <Text size="2" color="gray">
        —
      </Text>
    );
  }

  if (location === 'Private network' || location === 'Unknown') {
    return (
      <Text size="2" color="gray">
        {location}
      </Text>
    );
  }

  const code = inferCountryCode(location, countryCode);
  const label = code ? shortCountryLabel(code) : location.split(',').pop()?.trim() ?? location;

  const row = (
    <Flex align="center" gap="1" as="span" display="inline-flex">
      {code ? <CountryFlag code={code} /> : null}
      <Text size="2" as="span">
        {label}
      </Text>
    </Flex>
  );

  if (location.includes(',')) {
    return (
      <Tooltip content={location}>
        <span style={{ display: 'inline-flex', cursor: 'default' }}>{row}</span>
      </Tooltip>
    );
  }

  return row;
}
