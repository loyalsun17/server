'use client';

import { useCallback, useEffect, useState } from 'react';
import { MagnifyingGlassIcon } from '@radix-ui/react-icons';
import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  Heading,
  Select,
  Table,
  Tabs,
  Text,
} from '@radix-ui/themes';
import type { ScanReportSummaryPatch } from '@/components/targets/scanReportSummary';
import { ReportHistoryNav } from '@/components/targets/ReportHistoryNav';
import { ReportTablePagination } from '@/components/targets/ReportTablePagination';
import {
  DEFAULT_HISTORY_PAGE_SIZE,
  DEFAULT_ROW_PAGE_SIZE,
  type RowPagination,
} from '@/lib/api/reportPagination';
import {
  fetchTargetExtensionsReportById,
  fetchTargetExtensionsReports,
  requestTargetExtensionsReport,
  type ExtensionReportRow,
  type SavedExtensionsReportSummary,
} from '@/lib/api/extensionsScan';
import {
  displayExtensionDescription,
  displayExtensionName,
  extensionIsWalletLike,
} from '@/lib/extensions/extensionReportUtils';

type Props = {
  targetId: number;
  online: boolean;
  onReportChange?: (patch?: ScanReportSummaryPatch) => void;
};

function extensionsSummary(
  walletCount: number | null,
  totalCount: number | null
): ScanReportSummaryPatch {
  if (walletCount == null || totalCount == null) {
    return { extensionWalletCount: null, extensionTotalCount: null };
  }
  return { extensionWalletCount: walletCount, extensionTotalCount: totalCount };
}

function ExtensionRow({ row }: { row: ExtensionReportRow }) {
  const desc = displayExtensionDescription(row.description);
  const wallet = extensionIsWalletLike(row.walletLike, row.id);
  const label = displayExtensionName(row.name, row.id);

  return (
    <Table.Row style={wallet ? { background: 'var(--amber-a3)' } : undefined}>
      <Table.Cell>
        <Text size="2" color="gray">
          {row.browser} · {row.profile}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Flex direction="column" gap="1">
          <Text size="2" weight={wallet ? 'bold' : 'regular'}>
            {label}
          </Text>
          {desc ? (
            <Text size="1" color="gray">
              {desc.slice(0, 120)}
              {desc.length > 120 ? '…' : ''}
            </Text>
          ) : null}
        </Flex>
      </Table.Cell>
      <Table.Cell>
        <Text size="2" color="gray">
          {row.version || '—'}
        </Text>
      </Table.Cell>
      <Table.Cell>
        {wallet ? (
          <Badge color="amber" variant="solid" size="1">
            Wallet
          </Badge>
        ) : (
          <Text size="1" color="gray">
            Extension
          </Text>
        )}
      </Table.Cell>
    </Table.Row>
  );
}

export function TargetExtensionsReport({ targetId, online, onReportChange }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportSummary, setReportSummary] = useState<{
    summary: string;
    totalCount: number;
    walletCount: number;
  } | null>(null);
  const [extensionRows, setExtensionRows] = useState<ExtensionReportRow[]>([]);
  const [savedReports, setSavedReports] = useState<SavedExtensionsReportSummary[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(DEFAULT_HISTORY_PAGE_SIZE);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [rowPage, setRowPage] = useState(1);
  const [rowPageSize, setRowPageSize] = useState(DEFAULT_ROW_PAGE_SIZE);
  const [rowPagination, setRowPagination] = useState<RowPagination>({
    page: 1,
    pageSize: DEFAULT_ROW_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [listTab, setListTab] = useState<'all' | 'wallets'>('wallets');
  const [detailLoading, setDetailLoading] = useState(false);

  const loadHistory = useCallback(
    async (page: number, pageSize: number) => {
      const res = await fetchTargetExtensionsReports(targetId, page, pageSize);
      setSavedReports(res.data);
      setHistoryTotal(res.total);
      setHistoryTotalPages(res.totalPages);
      return res.data;
    },
    [targetId]
  );

  const loadReportDetail = useCallback(
    async (reportId: number, rp: number, rps: number, walletsOnly: boolean) => {
      setDetailLoading(true);
      try {
        const { data } = await fetchTargetExtensionsReportById(
          targetId,
          reportId,
          rp,
          rps,
          walletsOnly
        );
        setReportSummary({
          summary: data.report.summary,
          totalCount: data.report.totalCount,
          walletCount: data.report.walletCount,
        });
        setExtensionRows(data.extensionRows);
        setRowPagination(data.rowPagination);
        setSelectedReportId(reportId);
        onReportChange?.(extensionsSummary(data.report.walletCount, data.report.totalCount));
      } catch {
        setReportSummary(null);
        setExtensionRows([]);
      } finally {
        setDetailLoading(false);
      }
    },
    [targetId, onReportChange]
  );

  useEffect(() => {
    void (async () => {
      try {
        const list = await loadHistory(historyPage, historyPageSize);
        if (list.length === 0) {
          setReportSummary(null);
          setSelectedReportId(null);
          onReportChange?.(extensionsSummary(null, null));
          return;
        }
        setSelectedReportId((prev) =>
          prev != null && list.some((r) => r.id === prev) ? prev : list[0].id
        );
      } catch {
        /* optional */
      }
    })();
  }, [historyPage, historyPageSize, loadHistory, onReportChange]);

  useEffect(() => {
    if (selectedReportId == null) return;
    void loadReportDetail(selectedReportId, rowPage, rowPageSize, listTab === 'wallets');
  }, [selectedReportId, rowPage, rowPageSize, listTab, loadReportDetail]);

  async function runScan() {
    setLoading(true);
    setError(null);
    try {
      const { data } = await requestTargetExtensionsReport(targetId);
      setHistoryPage(1);
      setRowPage(1);
      await loadHistory(1, historyPageSize);
      setSelectedReportId(data.savedReportId);
      onReportChange?.(
        extensionsSummary(data.report.walletCount, data.report.totalCount)
      );
      await loadReportDetail(data.savedReportId, 1, rowPageSize, listTab === 'wallets');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extensions scan failed');
    } finally {
      setLoading(false);
    }
  }

  const walletCount = reportSummary?.walletCount ?? 0;
  const totalCount = reportSummary?.totalCount ?? 0;

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Flex direction="column" gap="1">
          <Heading size="4">Browser extensions</Heading>
          <Text size="2" color="gray">
            Scans Chrome, Edge, Brave, and Firefox profiles on the target. Wallet-like extensions
            are highlighted.
          </Text>
        </Flex>

        <Flex align="center" justify="between" gap="3" wrap="wrap">
          <Flex align="center" gap="2" wrap="wrap">
            {reportSummary && (
              <>
                <Badge variant="soft" color="gray">
                  {totalCount} total
                </Badge>
                <Badge variant="soft" color={walletCount > 0 ? 'amber' : 'green'}>
                  {walletCount} wallet{walletCount === 1 ? '' : 's'}
                </Badge>
              </>
            )}
          </Flex>
          <Button
            size="2"
            variant="soft"
            disabled={!online || loading}
            onClick={() => void runScan()}
          >
            <MagnifyingGlassIcon />
            {loading ? 'Scanning…' : 'Scan extensions'}
          </Button>
        </Flex>

        {!online && (
          <Text size="2" color="gray">
            Target must be online with <Text weight="medium">bot.js</Text> running.
          </Text>
        )}

        {error && (
          <Text size="2" color="red">
            {error}
          </Text>
        )}

        {historyTotal > 0 && (
          <Flex direction="column" gap="2">
            <Flex align="center" gap="2" wrap="wrap">
              <Text size="2" color="gray">
                Saved scans
              </Text>
              <ReportHistoryNav
                page={historyPage}
                totalPages={historyTotalPages}
                onPageChange={setHistoryPage}
              />
              <Select.Root
                value={selectedReportId != null ? String(selectedReportId) : undefined}
                onValueChange={(id) => {
                  setRowPage(1);
                  setSelectedReportId(Number(id));
                }}
              >
                <Select.Trigger style={{ minWidth: 260 }} placeholder="Select scan" />
                <Select.Content>
                  {savedReports.map((row) => (
                    <Select.Item key={row.id} value={String(row.id)}>
                      {new Date(row.scannedAt).toLocaleString()} · {row.walletCount} wallet /{' '}
                      {row.totalCount} total
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Flex>
          </Flex>
        )}

        {detailLoading && !reportSummary ? (
          <Text size="2" color="gray">
            Loading report…
          </Text>
        ) : null}

        {reportSummary ? (
          <Flex direction="column" gap="4">
            <Text size="2">{reportSummary.summary}</Text>
            <Tabs.Root
              value={listTab}
              onValueChange={(v) => {
                setListTab(v as 'all' | 'wallets');
                setRowPage(1);
              }}
            >
              <Tabs.List size="2">
                <Tabs.Trigger value="wallets">Wallets only ({walletCount})</Tabs.Trigger>
                <Tabs.Trigger value="all">All extensions ({totalCount})</Tabs.Trigger>
              </Tabs.List>
            </Tabs.Root>
            {rowPagination.total === 0 ? (
              <Text size="2" color="gray">
                {listTab === 'wallets'
                  ? 'No wallet extensions detected in this scan.'
                  : 'No extensions to show.'}
              </Text>
            ) : (
              <>
                <Box
                  style={{
                    border: '1px solid var(--gray-a4)',
                    borderRadius: 'var(--radius-2)',
                    overflow: 'auto',
                    maxHeight: 480,
                  }}
                >
                  <Table.Root variant="surface" size="1">
                    <Table.Header>
                      <Table.Row>
                        <Table.ColumnHeaderCell>Profile</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Name</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Version</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Type</Table.ColumnHeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {extensionRows.map((row, index) => (
                        <ExtensionRow
                          key={`${row.browser}-${row.profile}-${row.id}-${index}`}
                          row={row}
                        />
                      ))}
                    </Table.Body>
                  </Table.Root>
                </Box>
                <ReportTablePagination
                  page={rowPagination.page}
                  totalPages={rowPagination.totalPages}
                  pageSize={rowPagination.pageSize}
                  total={rowPagination.total}
                  onPageChange={setRowPage}
                  onPageSizeChange={(size) => {
                    setRowPageSize(size);
                    setRowPage(1);
                  }}
                />
              </>
            )}
          </Flex>
        ) : !detailLoading ? (
          <Text size="2" color="gray">
            No scan yet. Run a scan to list installed extensions.
          </Text>
        ) : null}
      </Flex>
    </Card>
  );
}
