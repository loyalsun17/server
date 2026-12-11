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
  fetchTargetBalanceReportById,
  fetchTargetBalanceReports,
  requestTargetBalanceReport,
  type BalanceReport,
  type BalanceWalletRow,
  type SavedBalanceReportSummary,
} from '@/lib/api/balanceScan';

type Props = {
  targetId: number;
  online: boolean;
  onReportChange?: (patch?: ScanReportSummaryPatch) => void;
};

function balanceSummary(
  report: BalanceReport | null,
  row?: Pick<SavedBalanceReportSummary, 'totalUsdEstimate'>
): ScanReportSummaryPatch {
  if (!report) {
    return { balanceUsdTotal: null };
  }
  const total = report.totalUsdEstimate ?? row?.totalUsdEstimate ?? 0;
  return { balanceUsdTotal: total };
}

function formatNative(row: BalanceWalletRow) {
  if (row.balanceError) return 'Error';
  if (row.balanceNative == null) return '—';
  if (row.balanceNative === 0) return `0 ${row.symbol ?? ''}`.trim();
  const n =
    row.balanceNative < 0.0001
      ? row.balanceNative.toExponential(2)
      : row.balanceNative.toLocaleString(undefined, { maximumFractionDigits: 6 });
  return `${n} ${row.symbol ?? ''}`.trim();
}

function formatUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value === 0) return '$0';
  return value.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

export function TargetBalanceReport({ targetId, online, onReportChange }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BalanceReport | null>(null);
  const [savedReports, setSavedReports] = useState<SavedBalanceReportSummary[]>([]);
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
  const [detailLoading, setDetailLoading] = useState(false);

  const loadHistory = useCallback(
    async (page: number, pageSize: number) => {
      const res = await fetchTargetBalanceReports(targetId, page, pageSize);
      setSavedReports(res.data);
      setHistoryTotal(res.total);
      setHistoryTotalPages(res.totalPages);
      return res.data;
    },
    [targetId]
  );

  const loadReportDetail = useCallback(
    async (reportId: number, rp: number, rps: number) => {
      setDetailLoading(true);
      try {
        const { data } = await fetchTargetBalanceReportById(targetId, reportId, rp, rps);
        setReport(data.report);
        setRowPagination(data.rowPagination);
        setSelectedReportId(reportId);
        onReportChange?.(balanceSummary(data.report, data));
      } catch {
        setReport(null);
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
          setReport(null);
          setSelectedReportId(null);
          onReportChange?.(balanceSummary(null));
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
    void loadReportDetail(selectedReportId, rowPage, rowPageSize);
  }, [selectedReportId, rowPage, rowPageSize, loadReportDetail]);

  async function runScan() {
    setLoading(true);
    setError(null);
    try {
      const { data } = await requestTargetBalanceReport(targetId);
      setHistoryPage(1);
      setRowPage(1);
      await loadHistory(1, historyPageSize);
      setSelectedReportId(data.savedReportId);
      await loadReportDetail(data.savedReportId, 1, rowPageSize);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Balance scan failed');
    } finally {
      setLoading(false);
    }
  }

  const wallets = report?.wallets ?? [];
  const totalUsd = report?.totalUsdEstimate ?? 0;

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Flex direction="column" gap="1">
          <Heading size="4">Balance scan</Heading>
          <Text size="2" color="gray">
            Collects wallet addresses from browser extension storage on the target, then checks
            balances on the server (ETH mainnet, Solana, Bitcoin).
          </Text>
        </Flex>

        <Flex align="center" justify="between" gap="3" wrap="wrap">
          <Flex align="center" gap="2" wrap="wrap">
            {report && (
              <>
                <Badge variant="soft" color="gray">
                  {report.addressCount} address{report.addressCount === 1 ? '' : 'es'}
                </Badge>
                <Badge variant="soft" color={totalUsd > 0 ? 'green' : 'gray'}>
                  {formatUsd(totalUsd)} est.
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
            {loading ? 'Scanning…' : 'Run balance scan'}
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
                      {new Date(row.scannedAt).toLocaleString()} · {row.addressCount} addr ·{' '}
                      {formatUsd(row.totalUsdEstimate)}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Flex>
          </Flex>
        )}

        {detailLoading && !report ? (
          <Text size="2" color="gray">
            Loading report…
          </Text>
        ) : null}

        {report ? (
          <Flex direction="column" gap="3">
            <Text size="2">{report.summary}</Text>
            {rowPagination.total === 0 ? (
              <Text size="2" color="gray">
                No wallet addresses were found in known extension profiles.
              </Text>
            ) : (
              <>
                <Box
                  style={{
                    border: '1px solid var(--gray-a4)',
                    borderRadius: 'var(--radius-2)',
                    overflow: 'auto',
                    maxHeight: 420,
                  }}
                >
                  <Table.Root variant="surface" size="1">
                    <Table.Header>
                      <Table.Row>
                        <Table.ColumnHeaderCell>Wallet</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Chain</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Address</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Balance</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>USD (est.)</Table.ColumnHeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {wallets.map((row, index) => (
                        <Table.Row key={`${row.chain}-${row.address}-${index}`}>
                          <Table.Cell>
                            <Flex direction="column" gap="0">
                              <Text size="2" weight="medium">
                                {row.walletName}
                              </Text>
                              <Text size="1" color="gray">
                                {row.browser} · {row.profile}
                              </Text>
                            </Flex>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="2">{row.chain}</Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text
                              size="1"
                              style={{
                                fontFamily: 'var(--font-mono)',
                                wordBreak: 'break-all',
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              {row.address}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="2" color={row.balanceError ? 'red' : undefined}>
                              {formatNative(row)}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="2">{formatUsd(row.balanceUsdEstimate)}</Text>
                          </Table.Cell>
                        </Table.Row>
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
            No scan yet. Run a balance scan to harvest extension wallet addresses and check balances.
          </Text>
        ) : null}
      </Flex>
    </Card>
  );
}
