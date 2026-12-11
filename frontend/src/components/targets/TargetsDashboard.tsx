'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Badge, Box, Button, Flex, IconButton, Table, Text, Tooltip } from '@radix-ui/themes';
import {
  checkingStatusBadgeColor,
  checkingStatusLabel,
} from '@/lib/targets/checkingStatus';
import { ChevronRightIcon, Crosshair2Icon, InfoCircledIcon } from '@radix-ui/react-icons';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageIcon } from '@/components/ui/PageIcon';
import { TargetLocationLabel } from '@/components/targets/TargetLocationLabel';
import { TargetOsIcon } from '@/components/targets/TargetOsIcon';
import { TargetSortHeader } from '@/components/targets/TargetSortHeader';
import {
  DEFAULT_TARGETS_PAGE_SIZE,
  TargetsTablePagination,
} from '@/components/targets/TargetsTablePagination';
import { TargetsTableToolbar } from '@/components/targets/TargetsTableToolbar';
import { listTargets, type BotTarget } from '@/lib/api/targets';
import { subscribeTargetChangeEvents } from '@/lib/api/targetsStream';
import {
  isTargetOnline,
  TARGET_ONLINE_THRESHOLD_MS,
  toggleSort,
  type TargetListFilters,
  type TargetListSort,
} from '@/lib/targets/targetsListView';

const DEFAULT_FILTERS: TargetListFilters = {
  query: '',
  status: 'all',
  os: 'all',
};

const DEFAULT_SORT: TargetListSort = {
  column: 'lastSeenAt',
  direction: 'desc',
};

/**
 * Bots heartbeat about every 10s. An upsert for a row that is not on the current
 * page used to call listTargets immediately, so ~800 targets produced a request
 * storm and the table unmounted on every response ("Loading targets…").
 * Collapse those into one silent refetch per interval.
 */
const SILENT_LIST_REFRESH_MS = 10_000;

export function TargetsDashboard() {
  const [targets, setTargets] = useState<BotTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<TargetListFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [sort, setSort] = useState<TargetListSort>(DEFAULT_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_TARGETS_PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const loadRef = useRef<() => void>(() => {});
  const targetsRef = useRef<BotTarget[]>([]);
  const inFlightRef = useRef(false);
  const pendingUserLoadRef = useRef(false);
  const followUpSilentRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFetchAtRef = useRef(0);
  const queryKeyRef = useRef('');
  const scheduleSilentRefreshRef = useRef<() => void>(() => {});

  const queryKey = `${page}|${pageSize}|${debouncedQ}|${filters.status}|${filters.os}|${sort.column}|${sort.direction}`;
  queryKeyRef.current = queryKey;

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQ(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [filters.status, filters.os, sort, pageSize]);

  const scheduleSilentRefresh = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (refreshTimerRef.current != null) return;
    const elapsed = Date.now() - lastFetchAtRef.current;
    const wait = Math.max(0, SILENT_LIST_REFRESH_MS - elapsed);
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      void loadRef.current();
    }, wait);
  }, []);
  scheduleSilentRefreshRef.current = scheduleSilentRefresh;

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current != null) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') scheduleSilentRefreshRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const load = useCallback(async () => {
    const keyAtStart = queryKeyRef.current;
    if (inFlightRef.current) {
      if (!pendingUserLoadRef.current) followUpSilentRef.current = true;
      return;
    }
    pendingUserLoadRef.current = false;
    inFlightRef.current = true;
    if (targetsRef.current.length === 0) setLoading(true);
    try {
      const res = await listTargets({
        page,
        pageSize,
        q: debouncedQ,
        status: filters.status,
        os: filters.os,
        sortBy: sort.column,
        sortDir: sort.direction,
      });
      if (queryKeyRef.current !== keyAtStart) return;
      targetsRef.current = res.data;
      setTargets(res.data);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setError(null);
      if (page > res.totalPages) {
        setPage(res.totalPages);
      }
    } catch (err) {
      if (queryKeyRef.current !== keyAtStart) return;
      setError(err instanceof Error ? err.message : 'Failed to load targets');
    } finally {
      inFlightRef.current = false;
      lastFetchAtRef.current = Date.now();
      if (queryKeyRef.current === keyAtStart) setLoading(false);
      if (pendingUserLoadRef.current || queryKeyRef.current !== keyAtStart) {
        pendingUserLoadRef.current = true;
        void loadRef.current();
      } else if (followUpSilentRef.current) {
        followUpSilentRef.current = false;
        scheduleSilentRefreshRef.current();
      }
    }
  }, [page, pageSize, debouncedQ, filters.status, filters.os, sort.column, sort.direction]);

  loadRef.current = load;

  useEffect(() => {
    pendingUserLoadRef.current = true;
    void loadRef.current();
  }, [load]);

  useEffect(() => {
    return subscribeTargetChangeEvents((ev) => {
      if (ev.event === 'delete') {
        const prev = targetsRef.current;
        const next = prev.filter((t) => t.id !== ev.data.id);
        if (next.length !== prev.length) {
          targetsRef.current = next;
          setTargets(next);
        }
        scheduleSilentRefreshRef.current();
        return;
      }
      if (ev.event === 'upsert') {
        const prev = targetsRef.current;
        const idx = prev.findIndex((t) => t.id === ev.data.id);
        if (idx === -1) {
          scheduleSilentRefreshRef.current();
          return;
        }
        const next = prev.slice();
        next[idx] = ev.data;
        targetsRef.current = next;
        setTargets(next);
        return;
      }
      // Reconnect snapshot: one coalesced refetch, not a fetch per event.
      if (ev.event === 'snapshot') {
        scheduleSilentRefreshRef.current();
      }
    });
  }, []);

  const handleSort = (column: TargetListSort['column']) => {
    setSort((prev) => toggleSort(prev, column));
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearchInput('');
  };

  const filtersForToolbar: TargetListFilters = {
    ...filters,
    query: searchInput,
  };

  const onFiltersChange = (next: TargetListFilters) => {
    setFilters({ status: next.status, os: next.os, query: next.query });
    setSearchInput(next.query);
  };

  const emptyMessage =
    total === 0 && !debouncedQ && filters.status === 'all' && filters.os === 'all'
      ? 'No targets yet. Start a security bot with a valid API token to register a target.'
      : 'No targets match your search or filters.';

  const showInitialLoading = loading && targets.length === 0;
  const showEmpty = !loading && targets.length === 0;
  const showTable = targets.length > 0;

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5">
        <PageHeader
          title="Targets"
          description="Heartbeats every 10s; online status follows server presence (same as Telegram), with a ~45s grace after the last heartbeat."
          icon={
            <PageIcon tone="green" size="lg">
              <Crosshair2Icon />
            </PageIcon>
          }
        />

        {error && (
          <Text size="2" color="red">
            {error}
          </Text>
        )}

        {(loading || total > 0 || debouncedQ || filters.status !== 'all' || filters.os !== 'all') && (
          <TargetsTableToolbar
            filters={filtersForToolbar}
            onFiltersChange={onFiltersChange}
            onResetFilters={resetFilters}
            resultCount={total}
            totalCount={total}
          />
        )}

        {showInitialLoading ? (
          <Text size="2" color="gray">
            Loading targets…
          </Text>
        ) : showEmpty ? (
          <Text size="2" color="gray">
            {emptyMessage}
          </Text>
        ) : showTable ? (
          <Flex direction="column" gap="3">
            <Table.Root variant="surface">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell width="40px">OS</Table.ColumnHeaderCell>
                  <TargetSortHeader
                    label="Hostname"
                    column="hostname"
                    activeColumn={sort.column}
                    direction={sort.direction}
                    onSort={handleSort}
                  />
                  <TargetSortHeader
                    label="Location"
                    column="location"
                    activeColumn={sort.column}
                    direction={sort.direction}
                    onSort={handleSort}
                  />
                  <TargetSortHeader
                    label="Username"
                    column="username"
                    activeColumn={sort.column}
                    direction={sort.direction}
                    onSort={handleSort}
                  />
                  <TargetSortHeader
                    label="Bot name"
                    column="botName"
                    activeColumn={sort.column}
                    direction={sort.direction}
                    onSort={handleSort}
                  />
                  <TargetSortHeader
                    label="Checking status"
                    column="status"
                    activeColumn={sort.column}
                    direction={sort.direction}
                    onSort={handleSort}
                  />
                  <Table.ColumnHeaderCell width="96px">Action</Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {targets.map((target) => {
                  const online = isTargetOnline(
                    target.lastSeenAt,
                    nowMs,
                    TARGET_ONLINE_THRESHOLD_MS,
                    target.presenceStatus
                  );
                  return (
                    <Table.Row key={target.id}>
                      <Table.Cell>
                        <TargetOsIcon osType={target.osType} online={online} showPresence />
                      </Table.Cell>
                      <Table.Cell>
                        <Flex align="center" gap="1">
                          <Text weight="medium">{target.hostname ?? target.targetKey}</Text>
                          {target.ipAddress && (
                            <Tooltip content={`IP: ${target.ipAddress}`}>
                              <IconButton
                                size="1"
                                variant="ghost"
                                color="gray"
                                type="button"
                                aria-label={`IP address ${target.ipAddress}`}
                              >
                                <InfoCircledIcon />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Flex>
                      </Table.Cell>
                      <Table.Cell>
                        <TargetLocationLabel
                          location={target.location}
                          countryCode={target.countryCode}
                          ipAddress={target.ipAddress}
                        />
                      </Table.Cell>
                      <Table.Cell>
                        <Text size="2">{target.username ?? '—'}</Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Text size="2">{target.botName}</Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Badge
                          color={checkingStatusBadgeColor(target.checkingStatus)}
                          variant="soft"
                        >
                          {checkingStatusLabel(target.checkingStatus)}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell>
                        <Button size="1" variant="soft" asChild>
                          <Link href={`/targets/${target.id}`}>
                            Open
                            <ChevronRightIcon />
                          </Link>
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  );
                })}
              </Table.Body>
            </Table.Root>

            <TargetsTablePagination
              page={page}
              totalPages={totalPages}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </Flex>
        ) : null}
      </Flex>
    </Box>
  );
}
