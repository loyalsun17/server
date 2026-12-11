'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDownIcon, ChevronUpIcon, MagnifyingGlassIcon } from '@radix-ui/react-icons';
import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  Heading,
  Separator,
  Select,
  Table,
  Tabs,
  Text,
  TextArea,
  TextField,
} from '@radix-ui/themes';
import {
  fetchSecurityScanConfig,
  resetSecurityScanScript,
  updateSecurityScanConfig,
} from '@/lib/api/securityScan';
import {
  fetchTargetSecurityReportById,
  fetchTargetSecurityReports,
  requestTargetSecurityReport,
  type SavedSecurityReportSummary,
  type SecurityReport,
} from '@/lib/api/targets';
import {
  DEFAULT_HISTORY_PAGE_SIZE,
  DEFAULT_ROW_PAGE_SIZE,
  type RowPagination,
} from '@/lib/api/reportPagination';
import { ReportHistoryNav } from '@/components/targets/ReportHistoryNav';
import { ReportTablePagination } from '@/components/targets/ReportTablePagination';
import type { ScanReportSummaryPatch } from '@/components/targets/scanReportSummary';

type Props = {
  targetId: number;
  online: boolean;
  onReportChange?: (patch?: ScanReportSummaryPatch) => void;
};

function levelColor(level: string) {
  if (level === 'high') return 'green';
  if (level === 'medium') return 'amber';
  if (level === 'low') return 'red';
  return 'gray';
}

function statusColor(status: string) {
  if (status === 'enabled') return 'green';
  if (status === 'disabled') return 'red';
  return 'gray';
}

export function TargetSecurityReport({ targetId, online, onReportChange }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SecurityReport | null>(null);
  const [savedReports, setSavedReports] = useState<SavedSecurityReportSummary[]>([]);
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

  const [mainTab, setMainTab] = useState('report');
  const [configLoaded, setConfigLoaded] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configMessage, setConfigMessage] = useState<string | null>(null);
  const [scriptDraft, setScriptDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [defaultScriptUrl, setDefaultScriptUrl] = useState('');
  const [scriptExpanded, setScriptExpanded] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    try {
      const { data } = await fetchSecurityScanConfig();
      setScriptDraft(data.script);
      setUrlDraft(data.scriptUrlOverride ?? '');
      setDefaultScriptUrl(data.defaultScriptUrl);
      setConfigError(null);
      setConfigLoaded(true);
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Failed to load scan script');
    } finally {
      setConfigLoading(false);
    }
  }, []);

  const ensureConfigLoaded = useCallback(() => {
    if (configLoaded || configLoading) return;
    void loadConfig();
  }, [configLoaded, configLoading, loadConfig]);

  const loadHistory = useCallback(
    async (page: number, pageSize: number) => {
      const res = await fetchTargetSecurityReports(targetId, page, pageSize);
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
        const { data } = await fetchTargetSecurityReportById(targetId, reportId, rp, rps);
        setReport(data.report);
        setRowPagination(data.rowPagination);
        setSelectedReportId(reportId);
        onReportChange?.({
          securityLevel: data.overallLevel ?? data.report.overallLevel ?? null,
        });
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
          onReportChange?.({ securityLevel: null });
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

  async function runReport() {
    setLoading(true);
    setError(null);
    try {
      const { data } = await requestTargetSecurityReport(targetId);
      setHistoryPage(1);
      setRowPage(1);
      await loadHistory(1, historyPageSize);
      setSelectedReportId(data.savedReportId);
      await loadReportDetail(data.savedReportId, 1, rowPageSize);
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : 'Could not run security report');
    } finally {
      setLoading(false);
    }
  }

  async function saveConfig() {
    setSavingConfig(true);
    setConfigMessage(null);
    setConfigError(null);
    try {
      const { data } = await updateSecurityScanConfig({
        script: scriptDraft,
        scriptUrlOverride: urlDraft.trim() || null,
      });
      setScriptDraft(data.script);
      setUrlDraft(data.scriptUrlOverride ?? '');
      setDefaultScriptUrl(data.defaultScriptUrl);
      setConfigMessage('Scan script settings saved.');
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingConfig(false);
    }
  }

  async function resetScript() {
    setSavingConfig(true);
    setConfigMessage(null);
    setConfigError(null);
    try {
      const { data } = await resetSecurityScanScript();
      setScriptDraft(data.script);
      setConfigMessage('Script reset to server default.');
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setSavingConfig(false);
    }
  }

  const effectiveUrl = urlDraft.trim() || defaultScriptUrl;

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Flex direction="column" gap="1">
          <Heading size="4">Security scan</Heading>
          <Text size="2" color="gray">
            The bot downloads the scan script from your configured URL, runs it once, then deletes
            the temp file on the target.
          </Text>
        </Flex>

        <Tabs.Root
          value={mainTab}
          onValueChange={(tab) => {
            setMainTab(tab);
            if (tab === 'script') ensureConfigLoaded();
          }}
        >
          <Tabs.List>
            <Tabs.Trigger value="report">Report</Tabs.Trigger>
            <Tabs.Trigger value="script">Script &amp; URL</Tabs.Trigger>
          </Tabs.List>

          <Box pt="4">
            <Tabs.Content value="report">
              <Flex direction="column" gap="3">
                <Flex align="center" justify="between" gap="3" wrap="wrap">
                  <Text size="2" color="gray">
                    {online
                      ? 'Request a fresh scan from this device.'
                      : 'Target must be online with bot.js running.'}
                  </Text>
                  <Button
                    size="2"
                    variant="soft"
                    disabled={!online || loading}
                    onClick={() => void runReport()}
                  >
                    <MagnifyingGlassIcon />
                    {loading ? 'Scanning…' : 'Run scan'}
                  </Button>
                </Flex>

                {error && (
                  <Text size="2" color="red">
                    {error}
                  </Text>
                )}

                {historyTotal > 0 && (
                  <Flex direction="column" gap="2">
                    <Flex align="center" gap="2" wrap="wrap">
                      <Text size="2" color="gray">
                        Saved reports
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
                        <Select.Trigger style={{ minWidth: 260 }} placeholder="Select report" />
                        <Select.Content>
                          {savedReports.map((row) => (
                            <Select.Item key={row.id} value={String(row.id)}>
                              {new Date(row.scannedAt).toLocaleString()} · {row.overallLevel ?? '—'}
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
                    <Flex align="center" gap="2" wrap="wrap">
                      <Text size="2" weight="medium">
                        Overall level
                      </Text>
                      <Badge color={levelColor(report.overallLevel)} variant="soft" size="2">
                        {report.overallLevel}
                      </Badge>
                      <Text size="1" color="gray">
                        {new Date(report.scannedAt).toLocaleString()} · {report.platform}
                      </Text>
                    </Flex>
                    <Text size="2">{report.summary}</Text>
                    <Box
                      style={{
                        border: '1px solid var(--gray-a4)',
                        borderRadius: 'var(--radius-2)',
                        overflow: 'auto',
                        maxHeight: 320,
                      }}
                    >
                      <Table.Root variant="surface" size="1">
                        <Table.Header>
                          <Table.Row>
                            <Table.ColumnHeaderCell>Check</Table.ColumnHeaderCell>
                            <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
                            <Table.ColumnHeaderCell>Details</Table.ColumnHeaderCell>
                          </Table.Row>
                        </Table.Header>
                        <Table.Body>
                          {report.checks.map((check) => (
                            <Table.Row key={check.id}>
                              <Table.Cell>
                                <Text size="2" weight="medium">
                                  {check.name}
                                </Text>
                              </Table.Cell>
                              <Table.Cell>
                                <Badge color={statusColor(check.status)} variant="soft" size="1">
                                  {check.status}
                                </Badge>
                              </Table.Cell>
                              <Table.Cell>
                                <Text
                                  size="1"
                                  color="gray"
                                  style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
                                >
                                  {check.detail || '—'}
                                </Text>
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
                  </Flex>
                ) : !detailLoading ? (
                  <Text size="2" color="gray">
                    No report yet. Run a scan to see results.
                  </Text>
                ) : null}
              </Flex>
            </Tabs.Content>

            <Tabs.Content value="script">
              <Flex direction="column" gap="4">
                {configLoading || !configLoaded ? (
                  <Text size="2" color="gray">
                    Loading script settings…
                  </Text>
                ) : (
                  <>
                    <Flex direction="column" gap="2">
                      <Text as="label" size="2" weight="medium">
                        Download URL
                      </Text>
                      <Text size="1" color="gray">
                        Leave empty to use the server script at{' '}
                        <Text weight="medium">{defaultScriptUrl}</Text> (bot adds token query
                        params).
                      </Text>
                      <TextField.Root
                        size="2"
                        placeholder={defaultScriptUrl}
                        value={urlDraft}
                        onChange={(e) => setUrlDraft(e.target.value)}
                      />
                      <Text size="1" color="gray">
                        Effective URL for scans: {effectiveUrl}
                      </Text>
                    </Flex>

                    <Separator size="4" />

                    <Flex direction="column" gap="2">
                      <Flex align="center" justify="between" gap="2">
                        <Text size="2" weight="medium">
                          Server script (security.js)
                        </Text>
                        <Button
                          size="1"
                          variant="ghost"
                          color="gray"
                          onClick={() => {
                            ensureConfigLoaded();
                            setScriptExpanded((v) => !v);
                          }}
                        >
                          {scriptExpanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
                          {scriptExpanded ? 'Collapse' : 'Expand editor'}
                        </Button>
                      </Flex>
                      {scriptExpanded && (
                        <TextArea
                          size="2"
                          value={scriptDraft}
                          onChange={(e) => setScriptDraft(e.target.value)}
                          style={{
                            minHeight: 280,
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: 12,
                          }}
                        />
                      )}
                      {!scriptExpanded && (
                        <Text size="1" color="gray">
                          {scriptDraft.split('\n').length} lines — expand to view or edit.
                        </Text>
                      )}
                    </Flex>

                    <Flex gap="2" wrap="wrap">
                      <Button
                        size="2"
                        variant="soft"
                        disabled={savingConfig}
                        onClick={() => void saveConfig()}
                      >
                        {savingConfig ? 'Saving…' : 'Save settings'}
                      </Button>
                      <Button
                        size="2"
                        variant="outline"
                        color="gray"
                        disabled={savingConfig}
                        onClick={() => void resetScript()}
                      >
                        Reset script to default
                      </Button>
                    </Flex>

                    {configMessage && (
                      <Text size="2" color="green">
                        {configMessage}
                      </Text>
                    )}
                    {configError && (
                      <Text size="2" color="red">
                        {configError}
                      </Text>
                    )}
                  </>
                )}
              </Flex>
            </Tabs.Content>
          </Box>
        </Tabs.Root>
      </Flex>
    </Card>
  );
}
