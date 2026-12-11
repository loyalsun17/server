'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { Flex, IconButton, Text } from '@radix-ui/themes';

type Props = {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
};

/** Prev/next for saved-scan list pages — only when there is more than one history page. */
export function ReportHistoryNav({ page, totalPages, onPageChange }: Props) {
  if (totalPages <= 1) return null;

  return (
    <Flex align="center" gap="1">
      <IconButton
        size="1"
        variant="soft"
        color="gray"
        type="button"
        disabled={page <= 1}
        aria-label="Older saved scans"
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeftIcon />
      </IconButton>
      <Text size="1" color="gray" style={{ minWidth: '2.5rem', textAlign: 'center' }}>
        {page}/{totalPages}
      </Text>
      <IconButton
        size="1"
        variant="soft"
        color="gray"
        type="button"
        disabled={page >= totalPages}
        aria-label="Newer saved scans"
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRightIcon />
      </IconButton>
    </Flex>
  );
}
