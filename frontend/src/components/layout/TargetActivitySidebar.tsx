'use client';

import { useCallback, useEffect, useState } from 'react';
import { MagnifyingGlassIcon } from '@radix-ui/react-icons';
import {
  Badge,
  Box,
  Flex,
  IconButton,
  Select,
  Text,
  TextField,
} from '@radix-ui/themes';
import { CountryFlag } from '@/components/targets/CountryFlag';
import {
  listTargetActivities,
  type TargetActivity,
  type TargetActivityKind,
} from '@/lib/api/targetActivities';
import { subscribeTargetActivityEvents } from '@/lib/api/targetsStream';
import {
  activityKindLabel,
  activityKindStyles,
  activitySummaryParts,
} from '@/lib/targets/activityDisplay';

const DEFAULT_PAGE_SIZE = 10;

function activityMatchesFilters(
  item: TargetActivity,
  query: string,
  kindFilter: TargetActivityKind | 'all'
) {
  if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [item.botName, item.hostname, item.username, item.location]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ActivityRow({ item }: { item: TargetActivity }) {
  const styles = activityKindStyles(item.kind);
  const parts = activitySummaryParts(item);

  return (
    <Box
      px="2"
      py="2"
      style={{
        borderRadius: 'var(--radius-2)',
        border: `1px solid ${styles.border}`,
        background: styles.background,
      }}
    >
      <Flex align="center" justify="between" gap="2" mb="1">
        <Badge size="1" color={styles.badgeColor} variant={styles.badgeVariant}>
          {activityKindLabel(item.kind)}
        </Badge>
        <Text size="1" color="gray" style={{ whiteSpace: 'nowrap' }}>
          {formatTime(item.occurredAt)}
        </Text>
      </Flex>
      <Flex
        align="center"
        gap="1"
        wrap="wrap"
        style={{ lineHeight: 1.45, wordBreak: 'break-word' }}
      >
        <Text size="1" weight={item.kind === 'new' ? 'bold' : 'regular'}>
          {parts.botName}
        </Text>
        <Text size="1" weight={item.kind === 'new' ? 'bold' : 'regular'} color="gray">
          [{parts.hostname}]
        </Text>
        <Flex align="center" gap="1" as="span">
          {parts.countryCode ? <CountryFlag code={parts.countryCode} /> : null}
          <Text size="1" weight={item.kind === 'new' ? 'bold' : 'regular'}>
            {parts.location}
          </Text>
        </Flex>
        <Text size="1" weight={item.kind === 'new' ? 'bold' : 'regular'}>
          {parts.username}
        </Text>
      </Flex>
    </Box>
  );
}

export function TargetActivitySidebar() {
  const [items, setItems] = useState<TargetActivity[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [kind, setKind] = useState<TargetActivityKind | 'all'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listTargetActivities({
        page,
        pageSize: DEFAULT_PAGE_SIZE,
        q,
        kind,
      });
      setItems(res.data);
      setTotalPages(res.totalPages);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  }, [page, q, kind]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    return subscribeTargetActivityEvents((activity) => {
      setTotal((prev) => {
        const nextTotal = prev + 1;
        setTotalPages(Math.max(1, Math.ceil(nextTotal / DEFAULT_PAGE_SIZE)));
        return nextTotal;
      });
      if (page !== 1) return;
      if (!activityMatchesFilters(activity, q, kind)) return;
      setItems((prev) => {
        if (prev.some((row) => row.id === activity.id)) return prev;
        return [activity, ...prev].slice(0, DEFAULT_PAGE_SIZE);
      });
    });
  }, [page, q, kind]);

  useEffect(() => {
    const id = setTimeout(() => {
      setQ(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  return (
    <Flex direction="column" gap="3" flexGrow="1" minHeight="0">
      <Flex align="center" gap="2" wrap="nowrap">
        <TextField.Root
          size="1"
          placeholder="Search…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          style={{ flex: 1, minWidth: 0 }}
        >
          <TextField.Slot>
            <MagnifyingGlassIcon height="14" width="14" />
          </TextField.Slot>
        </TextField.Root>

        <Select.Root
          size="1"
          value={kind}
          onValueChange={(v) => {
            setKind(v as TargetActivityKind | 'all');
            setPage(1);
          }}
        >
          <Select.Trigger placeholder="Type" style={{ minWidth: '6.5rem', flexShrink: 0 }} />
          <Select.Content>
            <Select.Item value="all">All</Select.Item>
            <Select.Item value="new">New</Select.Item>
            <Select.Item value="online">Online</Select.Item>
            <Select.Item value="offline">Offline</Select.Item>
          </Select.Content>
        </Select.Root>
      </Flex>

      {loading ? (
        <Text size="2" color="gray">
          Loading…
        </Text>
      ) : items.length === 0 ? (
        <Text size="2" color="gray">
          No activity yet.
        </Text>
      ) : (
        <Flex direction="column" gap="2" flexGrow="1" minHeight="0" style={{ overflowY: 'auto' }}>
          {items.map((item) => (
            <ActivityRow key={item.id} item={item} />
          ))}
        </Flex>
      )}

      <Flex align="center" justify="between" gap="2">
        <Text size="1" color="gray">
          {total} total · page {page}/{totalPages}
        </Text>
        <Flex gap="1">
          <IconButton
            size="1"
            variant="soft"
            color="gray"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            ‹
          </IconButton>
          <IconButton
            size="1"
            variant="soft"
            color="gray"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Next page"
          >
            ›
          </IconButton>
        </Flex>
      </Flex>
    </Flex>
  );
}
