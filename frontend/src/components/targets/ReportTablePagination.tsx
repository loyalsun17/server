'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { Flex, IconButton, Select, Text } from '@radix-ui/themes';
import { ROW_PAGE_SIZE_OPTIONS } from '@/lib/api/reportPagination';

type Props = {
  page: number;
  totalPages: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  label?: string;
};

export function ReportTablePagination({
  page,
  totalPages,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  label = 'Rows',
}: Props) {
  if (total === 0) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <Flex align="center" justify="between" gap="3" wrap="wrap">
      <Text size="2" color="gray">
        Showing {start}–{end} of {total}
      </Text>

      <Flex align="center" gap="3">
        <Flex align="center" gap="2">
          <Text size="2" color="gray">
            {label}
          </Text>
          <Select.Root value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <Select.Trigger style={{ minWidth: 72 }} />
            <Select.Content>
              {ROW_PAGE_SIZE_OPTIONS.map((n) => (
                <Select.Item key={n} value={String(n)}>
                  {n}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        </Flex>

        <Flex align="center" gap="1">
          <IconButton
            size="2"
            variant="soft"
            color="gray"
            type="button"
            disabled={page <= 1}
            aria-label="Previous page"
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeftIcon />
          </IconButton>
          <Text size="2" style={{ minWidth: '4.5rem', textAlign: 'center' }}>
            {page} / {totalPages}
          </Text>
          <IconButton
            size="2"
            variant="soft"
            color="gray"
            type="button"
            disabled={page >= totalPages}
            aria-label="Next page"
            onClick={() => onPageChange(page + 1)}
          >
            <ChevronRightIcon />
          </IconButton>
        </Flex>
      </Flex>
    </Flex>
  );
}
