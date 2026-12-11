'use client';

import { MagnifyingGlassIcon, MixerHorizontalIcon } from '@radix-ui/react-icons';
import {
  Badge,
  Button,
  Flex,
  Popover,
  Select,
  Text,
  TextField,
} from '@radix-ui/themes';
import type {
  TargetListFilters,
  TargetOsFilter,
  TargetStatusFilter,
} from '@/lib/targets/targetsListView';
import { countActiveFilters } from '@/lib/targets/targetsListView';

type Props = {
  filters: TargetListFilters;
  onFiltersChange: (next: TargetListFilters) => void;
  onResetFilters: () => void;
  resultCount: number;
  totalCount: number;
};

export function TargetsTableToolbar({
  filters,
  onFiltersChange,
  onResetFilters,
  resultCount,
  totalCount,
}: Props) {
  const activeFilterCount = countActiveFilters(filters);

  return (
    <Flex gap="3" wrap="wrap" align="center" justify="between">
      <Flex gap="2" align="center" flexGrow="1" style={{ minWidth: 220, maxWidth: 420 }}>
        <TextField.Root
          size="2"
          placeholder="Search hostname, user, bot, location…"
          value={filters.query}
          onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
          style={{ flex: 1 }}
        >
          <TextField.Slot>
            <MagnifyingGlassIcon height="16" width="16" />
          </TextField.Slot>
        </TextField.Root>

        <Popover.Root>
          <Popover.Trigger>
            <Button variant="soft" color="gray" type="button">
              <MixerHorizontalIcon />
              Filter
              {activeFilterCount > 0 && (
                <Badge size="1" variant="solid" color="blue" radius="full" style={{ marginLeft: 4 }}>
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
          </Popover.Trigger>
          <Popover.Content width="280px" align="start">
            <Flex direction="column" gap="4">
              <Flex direction="column" gap="2">
                <Text size="1" weight="medium" color="gray">
                  Connection
                </Text>
                <Select.Root
                  value={filters.status}
                  onValueChange={(v) =>
                    onFiltersChange({ ...filters, status: v as TargetStatusFilter })
                  }
                >
                  <Select.Trigger />
                  <Select.Content>
                    <Select.Item value="all">All connections</Select.Item>
                    <Select.Item value="online">Online only</Select.Item>
                    <Select.Item value="offline">Offline only</Select.Item>
                  </Select.Content>
                </Select.Root>
              </Flex>

              <Flex direction="column" gap="2">
                <Text size="1" weight="medium" color="gray">
                  Operating system
                </Text>
                <Select.Root
                  value={filters.os}
                  onValueChange={(v) =>
                    onFiltersChange({ ...filters, os: v as TargetOsFilter })
                  }
                >
                  <Select.Trigger />
                  <Select.Content>
                    <Select.Item value="all">All OS</Select.Item>
                    <Select.Item value="windows">Windows</Select.Item>
                    <Select.Item value="linux">Linux</Select.Item>
                    <Select.Item value="mac">macOS</Select.Item>
                    <Select.Item value="other">Other / unknown</Select.Item>
                  </Select.Content>
                </Select.Root>
              </Flex>

              <Button
                variant="soft"
                color="gray"
                type="button"
                disabled={activeFilterCount === 0 && !filters.query}
                onClick={onResetFilters}
              >
                Reset filters
              </Button>
            </Flex>
          </Popover.Content>
        </Popover.Root>
      </Flex>

      <Text size="2" color="gray">
        {resultCount === totalCount
          ? `${totalCount} target${totalCount === 1 ? '' : 's'}`
          : `${resultCount} of ${totalCount} targets`}
      </Text>
    </Flex>
  );
}
