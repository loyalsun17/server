'use client';

import { Badge, Flex, Text } from '@radix-ui/themes';

export function SecurityLevelTabTag({ level }: { level: string }) {
  const label = level.charAt(0).toUpperCase() + level.slice(1).toLowerCase();
  let color: 'green' | 'amber' | 'red' | 'gray' = 'gray';
  if (level === 'high') color = 'green';
  else if (level === 'medium') color = 'amber';
  else if (level === 'low') color = 'red';

  return (
    <Badge color={color} variant="soft" size="1">
      {label}
    </Badge>
  );
}

export function VulnerabilityFindingsTabTag({
  findingsCount,
  overallRisk,
}: {
  findingsCount: number;
  overallRisk: string | null;
}) {
  if (findingsCount === 0 && overallRisk === 'none') {
    return (
      <Badge color="green" variant="soft" size="1">
        0
      </Badge>
    );
  }
  let color: 'red' | 'amber' | 'gray' = 'gray';
  if (overallRisk === 'high' || findingsCount > 0) color = findingsCount > 0 ? 'red' : 'gray';
  if (overallRisk === 'medium') color = 'amber';
  if (overallRisk === 'high') color = 'red';

  return (
    <Badge color={color} variant="soft" size="1">
      {findingsCount}
    </Badge>
  );
}

export function BalanceUsdTabTag({ totalUsd }: { totalUsd: number }) {
  const label =
    totalUsd > 0
      ? totalUsd.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
      : '$0';
  return (
    <Badge color={totalUsd > 0 ? 'green' : 'gray'} variant="soft" size="1">
      {label}
    </Badge>
  );
}

export function ExtensionsWalletRatioTabTag({
  walletCount,
  totalCount,
}: {
  walletCount: number;
  totalCount: number;
}) {
  return (
    <Flex align="center" gap="0">
      <Badge color={walletCount > 0 ? 'amber' : 'gray'} variant="soft" size="1">
        {walletCount}
      </Badge>
      <Text size="1" color="gray">
        /{totalCount}
      </Text>
    </Flex>
  );
}
