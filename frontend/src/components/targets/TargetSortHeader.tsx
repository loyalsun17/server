'use client';

import { CaretSortIcon, ChevronDownIcon, ChevronUpIcon } from '@radix-ui/react-icons';
import { Flex, Table, Text } from '@radix-ui/themes';
import type { SortDirection, TargetSortColumn } from '@/lib/targets/targetsListView';

type Props = {
  label: string;
  column: TargetSortColumn;
  activeColumn: TargetSortColumn;
  direction: SortDirection;
  onSort: (column: TargetSortColumn) => void;
  width?: string;
};

export function TargetSortHeader({
  label,
  column,
  activeColumn,
  direction,
  onSort,
  width,
}: Props) {
  const active = activeColumn === column;
  const SortIcon = !active ? CaretSortIcon : direction === 'asc' ? ChevronUpIcon : ChevronDownIcon;

  return (
    <Table.ColumnHeaderCell width={width}>
      <button
        type="button"
        onClick={() => onSort(column)}
        aria-label={`Sort by ${label}${active ? `, ${direction}` : ''}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: 0,
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          color: 'inherit',
          font: 'inherit',
          fontWeight: 'inherit',
        }}
      >
        <Text size="2" weight="medium">
          {label}
        </Text>
        <Flex align="center" as="span" style={{ opacity: active ? 1 : 0.45 }}>
          <SortIcon width={14} height={14} />
        </Flex>
      </button>
    </Table.ColumnHeaderCell>
  );
}
