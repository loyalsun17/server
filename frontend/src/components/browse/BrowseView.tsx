'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArchiveIcon,
  ChevronRightIcon,
  DesktopIcon,
  DownloadIcon,
  ExitIcon,
  EyeOpenIcon,
  FileIcon,
  ReloadIcon,
} from '@radix-ui/react-icons';
import {
  AlertDialog,
  Box,
  Button,
  Card,
  Dialog,
  Flex,
  Select,
  Table,
  Text,
  Tooltip,
} from '@radix-ui/themes';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageIcon } from '@/components/ui/PageIcon';
import {
  disconnectBrowseAgent,
  fetchBrowseDevices,
  fetchBrowseListing,
  previewBrowseFile,
  queueBrowseDownload,
  type BrowseDevice,
  type BrowseEntry,
  type BrowsePreview,
} from '@/lib/api/browse';
import { normalizeTargetOs } from '@/lib/targets/osType';

type SortKey = 'name' | 'type' | 'size' | 'created' | 'modified';
type SortState = { key: SortKey; direction: 'asc' | 'desc' };

const BROWSE_PANEL_MAX_HEIGHT = 'min(720px, calc(100vh - 14rem))';
const DEFAULT_SORT: SortState = { key: 'type', direction: 'asc' };
const NAME_DISPLAY_MAX = 56;

function shortenEntryName(name: string, maxLen = NAME_DISPLAY_MAX) {
  if (name.length <= maxLen) return name;
  const budget = maxLen - 1;
  const head = Math.ceil(budget * 0.55);
  const tail = budget - head;
  return `${name.slice(0, head)}…${name.slice(-tail)}`;
}

function looksLikeWinPath(pathStr: string) {
  const p = pathStr.trim();
  if (!p) return false;
  if (/^[A-Za-z]:[\\/]?/.test(p)) return true;
  if (p.startsWith('\\\\')) return true;
  // Prefer treating as Windows only when backslashes already dominate (not Unix /home/...).
  return p.includes('\\') && !p.startsWith('/');
}

function normalizeWinDrive(pathStr: string) {
  const raw = pathStr.trim();
  if (!raw) return raw;
  // Never rewrite Unix absolute paths — converting / → \ broke Linux browse
  // (e.g. /home/sstar + Documents → \home\sstar/Documents → ENOENT).
  if (!looksLikeWinPath(raw)) return raw;

  let p = raw.replace(/\//g, '\\');
  p = p.replace(/^([A-Za-z])::\\?/i, (_, letter: string) => `${letter}:\\`);
  const m = /^([A-Za-z]:)\\*$/.exec(p);
  if (m) return `${m[1]}\\`;
  return p;
}

function winDriveRootFromPart(head: string) {
  if (/^[A-Za-z]:$/i.test(head)) return `${head}\\`;
  if (/^[A-Za-z]$/i.test(head)) return `${head}:\\`;
  return head;
}

function isAbsoluteWinPath(segment: string) {
  return /^[A-Za-z]:[\\/]/.test(segment) || segment.startsWith('\\\\');
}

function pathJoin(base: string, name: string) {
  const segment = name.trim();
  if (!segment) return base;
  if (!base) return normalizeWinDrive(segment);

  if (isAbsoluteWinPath(segment) || (segment.startsWith('/') && !looksLikeWinPath(base))) {
    return segment.startsWith('/') ? segment : normalizeWinDrive(segment);
  }

  const useWin = looksLikeWinPath(base) || looksLikeWinPath(segment);
  const sep = useWin ? '\\' : '/';
  const clean = segment.replace(/^[\\/]+/, '');
  const root = useWin ? normalizeWinDrive(base) : base;
  if (root.endsWith(sep)) return `${root}${clean}`;
  return `${root}${sep}${clean}`;
}

function isDriveRootPath(p: string) {
  return /^[A-Za-z]:\\?$/.test(p.replace(/\//g, '\\'));
}

function parentPath(current: string) {
  if (!current) return '';
  if (isDriveRootPath(current)) return '';

  const sep = current.includes('\\') ? '\\' : '/';
  const normalized = current.endsWith(sep) && current.length > 1 ? current.slice(0, -1) : current;
  const parts = normalized.split(sep).filter(Boolean);

  if (parts.length <= 1) {
    if (normalized.includes(':')) return '';
    return sep === '/' ? '/' : '';
  }

  parts.pop();
  if (normalized.includes(':')) {
    if (parts.length === 1) return winDriveRootFromPart(parts[0]);
    return parts.join(sep);
  }
  return sep + parts.join(sep);
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function formatBytes(n: number | string | null | undefined) {
  if (n == null || n === '') return '—';
  const num = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(num)) return '—';
  if (num === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = num;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 10 || i === 0 ? v.toFixed(i === 0 ? 0 : 1) : v.toFixed(2)} ${units[i]}`;
}

function entryFullPath(
  basePath: string,
  driveRoot: boolean,
  entry: BrowseEntry
): string {
  if (driveRoot || /^[A-Za-z]:\\?$/.test(entry.name)) {
    return normalizeWinDrive(entry.name);
  }
  return pathJoin(basePath, entry.name);
}

type PreviewKind = 'image' | 'text' | 'pdf' | 'binary';

function base64ToBytes(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 256)).trimStart();
  if (head.startsWith('<svg') || head.includes('<svg')) return 'image/svg+xml';
  return null;
}

function isMostlyText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  let ok = 0;
  for (const b of bytes) {
    if (b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126) || b >= 128) ok += 1;
  }
  return ok / bytes.length >= 0.85;
}

function isPdfBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';
}

function textLikeExtension(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return [
    'txt',
    'md',
    'json',
    'xml',
    'html',
    'htm',
    'css',
    'js',
    'ts',
    'tsx',
    'jsx',
    'log',
    'csv',
    'yaml',
    'yml',
    'ini',
    'env',
    'sh',
    'bat',
    'cmd',
    'ps1',
    'py',
    'rb',
    'go',
    'rs',
    'java',
    'c',
    'cpp',
    'h',
    'sql',
    'toml',
    'properties',
  ].includes(ext);
}

function resolvePreviewKind(fileName: string, dataBase64: string): PreviewKind {
  const bytes = base64ToBytes(dataBase64);
  if (detectImageMime(bytes)) return 'image';
  if (isPdfBytes(bytes) || fileName.toLowerCase().endsWith('.pdf')) return 'pdf';
  if (textLikeExtension(fileName) || isMostlyText(bytes)) return 'text';
  return 'binary';
}

function decodePreviewText(dataBase64: string) {
  return new TextDecoder('utf-8', { fatal: false }).decode(base64ToBytes(dataBase64));
}

function formatHexPreview(dataBase64: string, maxBytes = 4096) {
  const bytes = base64ToBytes(dataBase64).slice(0, maxBytes);
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const slice = bytes.slice(i, i + 16);
    const hex = [...slice].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = [...slice]
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${i.toString(16).padStart(8, '0')}  ${hex.padEnd(16 * 3 - 1, ' ')}  ${ascii}`);
  }
  return lines.join('\n');
}

function base64ToBlob(dataBase64: string, mime: string) {
  const bytes = base64ToBytes(dataBase64);
  return new Blob([bytes as BlobPart], { type: mime });
}

function SortHeader({
  label,
  column,
  sort,
  onSort,
}: {
  label: string;
  column: SortKey;
  sort: SortState;
  onSort: (col: SortKey) => void;
}) {
  const active = sort.key === column;
  return (
    <Table.ColumnHeaderCell>
      <Button
        variant="ghost"
        color="gray"
        size="1"
        type="button"
        onClick={() => onSort(column)}
        style={{ fontWeight: active ? 600 : 400 }}
      >
        {label}
        {active ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : ''}
      </Button>
    </Table.ColumnHeaderCell>
  );
}

type BrowseViewProps = {
  initialTargetId?: number;
};

export function BrowseView({ initialTargetId }: BrowseViewProps) {
  const [devices, setDevices] = useState<BrowseDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<BrowseEntry[]>([]);
  const [listingPath, setListingPath] = useState('');
  const [driveRoot, setDriveRoot] = useState(false);
  const [listingLoading, setListingLoading] = useState(false);
  const [listingError, setListingError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedFile, setSelectedFile] = useState<BrowseEntry | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<BrowsePreview | null>(null);
  const [previewFileName, setPreviewFileName] = useState('');
  const [queueMessage, setQueueMessage] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnectBusy, setDisconnectBusy] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const loadDevices = useCallback(async () => {
    try {
      const { data } = await fetchBrowseDevices();
      const list = data.filter((d) => d.targetId != null);
      setDevices(list);
      setDevicesError(null);
      setSelectedId((prev) => {
        if (prev != null && list.some((d) => d.targetId === prev)) return prev;
        if (
          initialTargetId != null &&
          list.some((d) => d.targetId === initialTargetId)
        ) {
          return initialTargetId;
        }
        return null;
      });
    } catch (err) {
      setDevicesError(err instanceof Error ? err.message : 'Failed to load devices');
    } finally {
      setDevicesLoading(false);
    }
  }, [initialTargetId]);

  useEffect(() => {
    if (initialTargetId == null) return;
    setSelectedId((prev) => prev ?? initialTargetId);
  }, [initialTargetId]);

  const loadListing = useCallback(async (targetId: number, path: string) => {
    setListingLoading(true);
    setListingError(null);
    try {
      const { data } = await fetchBrowseListing(targetId, path);
      setEntries(data.entries);
      setListingPath(data.path);
      setCurrentPath(data.path);
      setDriveRoot(Boolean(data.driveRoot));
    } catch (err) {
      setEntries([]);
      setListingError(err instanceof Error ? err.message : 'Failed to load folder');
    } finally {
      setListingLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  useEffect(() => {
    if (selectedId == null) return;
    void loadListing(selectedId, currentPath);
  }, [selectedId, currentPath, loadListing]);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.targetId === selectedId) ?? null,
    [devices, selectedId]
  );

  const sortedEntries = useMemo(() => {
    const list = [...entries];
    const mult = sort.direction === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sort.key === 'name') {
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      } else if (sort.key === 'type') {
        const at = a.dir ? 0 : 1;
        const bt = b.dir ? 0 : 1;
        cmp = at - bt;
      } else if (sort.key === 'size') {
        const av = a.dir ? -1 : (a.size ?? 0);
        const bv = b.dir ? -1 : (b.size ?? 0);
        cmp = av - bv;
      } else if (sort.key === 'created') {
        const av = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bv = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        cmp = av - bv;
      } else {
        const av = a.modifiedAt ? new Date(a.modifiedAt).getTime() : 0;
        const bv = b.modifiedAt ? new Date(b.modifiedAt).getTime() : 0;
        cmp = av - bv;
      }
      if (cmp === 0 && sort.key !== 'name') {
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      }
      return mult * cmp;
    });
    return list;
  }, [entries, sort]);

  function selectDevice(targetId: number) {
    setSelectedId(targetId);
    setCurrentPath('');
    setEntries([]);
    setListingPath('');
    setDriveRoot(false);
    setListingError(null);
    setSort(DEFAULT_SORT);
    setSelectedFile(null);
    setQueueMessage(null);
  }

  const selectedFilePath = useMemo(() => {
    if (!selectedFile || selectedId == null) return '';
    return entryFullPath(listingPath || currentPath, driveRoot, selectedFile);
  }, [selectedFile, selectedId, listingPath, currentPath, driveRoot]);

  async function runPreviewFor(entry: BrowseEntry) {
    if (selectedId == null || entry.dir) return;
    const filePath = entryFullPath(listingPath || currentPath, driveRoot, entry);
    if (!filePath) return;
    setSelectedFile(entry);
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);
    setPreviewFileName(entry.name);
    try {
      const { data } = await previewBrowseFile(selectedId, filePath);
      setPreviewData(data);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewLoading(false);
    }
  }

  function runPreview() {
    if (selectedFile && !selectedFile.dir) void runPreviewFor(selectedFile);
  }

  async function runQueueDownload() {
    if (selectedId == null || !selectedFile || !selectedFilePath) return;
    if (driveRoot && selectedFile.dir) {
      setQueueMessage('Select a folder inside a drive, not the drive root itself.');
      return;
    }
    setActionBusy(true);
    setQueueMessage(null);
    try {
      await queueBrowseDownload(
        selectedId,
        selectedFilePath,
        selectedFile.dir ? undefined : selectedFile.size ?? undefined,
        Boolean(selectedFile.dir)
      );
      setQueueMessage(
        selectedFile.dir
          ? `Queued folder “${selectedFile.name}” as ZIP. See the target’s File browse tab when the download completes.`
          : `Queued “${selectedFile.name}”. See the target’s File browse tab when the download completes.`
      );
    } catch (err) {
      setQueueMessage(err instanceof Error ? err.message : 'Could not queue download');
    } finally {
      setActionBusy(false);
    }
  }

  async function refreshBrowse() {
    setRefreshing(true);
    try {
      await loadDevices();
      if (selectedId != null) {
        await loadListing(selectedId, listingPath || currentPath);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function confirmDisconnectBrowse() {
    if (selectedId == null) return;
    setDisconnectBusy(true);
    setDisconnectError(null);
    try {
      await disconnectBrowseAgent(selectedId);
      setDisconnectOpen(false);
      setSelectedId(null);
      setCurrentPath('');
      setEntries([]);
      setListingPath('');
      setDriveRoot(false);
      setSelectedFile(null);
      setListingError(null);
      await loadDevices();
    } catch (err) {
      setDisconnectError(err instanceof Error ? err.message : 'Disconnect failed');
    } finally {
      setDisconnectBusy(false);
    }
  }

  function enterDirectory(entry: BrowseEntry) {
    if (!entry.dir) return;
    setSelectedFile(null);
    setQueueMessage(null);
    if (driveRoot || /^[A-Za-z]:\\?$/.test(entry.name)) {
      setCurrentPath(normalizeWinDrive(entry.name));
      return;
    }
    const base = listingPath || currentPath;
    setCurrentPath(pathJoin(base, entry.name));
  }

  function openEntry(entry: BrowseEntry, opts?: { preview?: boolean }) {
    if (selectedId == null) return;
    if (!entry.dir) {
      setSelectedFile(entry);
      if (opts?.preview) void runPreviewFor(entry);
      return;
    }
    // Drive letters still navigate on single click; other folders are selectable for download.
    if (driveRoot || /^[A-Za-z]:\\?$/.test(entry.name)) {
      enterDirectory(entry);
      return;
    }
    setSelectedFile(entry);
    setQueueMessage(null);
  }

  function goUp() {
    setCurrentPath(normalizeWinDrive(parentPath(listingPath || currentPath)));
  }

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  }

  const pathLabel = driveRoot
    ? 'This PC'
    : listingPath ||
      (normalizeTargetOs(selectedDevice?.osType) === 'windows' ? 'This PC' : '(home)');

  const canGoUp = !driveRoot && Boolean(listingPath);
  const browseDisabled = selectedId == null;
  const fileSelected = Boolean(selectedFile && !selectedFile.dir);
  const folderSelected = Boolean(selectedFile?.dir && !driveRoot);
  const canQueueDownload = Boolean(selectedFile && selectedFilePath && (!selectedFile.dir || folderSelected));

  const previewKind = useMemo(() => {
    if (!previewData?.data || !previewFileName) return 'binary' as PreviewKind;
    return resolvePreviewKind(previewFileName, previewData.data);
  }, [previewData, previewFileName]);

  const previewImageUrl = useMemo(() => {
    if (!previewData?.data || previewKind !== 'image') return null;
    const mime = detectImageMime(base64ToBytes(previewData.data)) ?? 'application/octet-stream';
    return `data:${mime};base64,${previewData.data}`;
  }, [previewData, previewKind]);

  const previewPdfUrl = useMemo(() => {
    if (!previewData?.data || previewKind !== 'pdf') return null;
    return URL.createObjectURL(base64ToBlob(previewData.data, 'application/pdf'));
  }, [previewData, previewKind]);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    };
  }, [previewPdfUrl]);

  const browsePanel = (
    <>
      {devicesError && (
        <Text size="2" color="red">
          {devicesError}
        </Text>
      )}

      <Card
        size="2"
        variant="surface"
        className="site-panel"
        style={{ width: '100%', maxWidth: 1200 }}
      >
        <Flex direction="column" gap="3" style={{ maxHeight: BROWSE_PANEL_MAX_HEIGHT }}>
          <Flex align="center" justify="between" gap="3" wrap="wrap">
            <Flex align="center" gap="2" wrap="wrap" style={{ flex: 1, minWidth: 220 }}>
              <Text size="2" weight="medium" style={{ flexShrink: 0 }}>
                Device
              </Text>
              <Select.Root
                value={selectedId != null ? String(selectedId) : undefined}
                onValueChange={(v) => selectDevice(Number(v))}
                disabled={devicesLoading || devices.length === 0}
              >
                <Select.Trigger
                  placeholder={
                    devicesLoading
                      ? 'Loading devices…'
                      : devices.length === 0
                        ? 'No agents — start from target detail'
                        : 'Select device'
                  }
                  style={{ minWidth: 220, maxWidth: 360 }}
                />
                <Select.Content>
                  {devices.map((device) => (
                    <Select.Item key={device.targetId!} value={String(device.targetId)}>
                      {device.hostname ?? device.displayName}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Flex>
            <Flex gap="2" wrap="wrap" justify="end">
                <Button
                  size="2"
                  variant="soft"
                  color="blue"
                  onClick={() => void runPreview()}
                  disabled={browseDisabled || !fileSelected || actionBusy}
                >
                  <EyeOpenIcon />
                  View file
                </Button>
                <Button
                  size="2"
                  variant="soft"
                  color="green"
                  onClick={() => void runQueueDownload()}
                  disabled={browseDisabled || !canQueueDownload || actionBusy}
                >
                  <DownloadIcon />
                  {folderSelected ? 'Queue folder' : 'Queue download'}
                </Button>
                <Button
                  size="2"
                  variant="soft"
                  color="red"
                  onClick={() => {
                    setDisconnectError(null);
                    setDisconnectOpen(true);
                  }}
                  disabled={browseDisabled || disconnectBusy}
                >
                  <ExitIcon />
                  Disconnect
                </Button>
                <Button
                  size="2"
                  variant="soft"
                  color="gray"
                  onClick={() => void refreshBrowse()}
                  disabled={refreshing || devicesLoading}
                >
                  <ReloadIcon />
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </Button>
                <Button
                  size="2"
                  variant="soft"
                  color="gray"
                  onClick={goUp}
                  disabled={browseDisabled || !canGoUp}
                >
                  Up
                </Button>
              </Flex>
            </Flex>

            <Flex direction="column" gap="1">
              <Text size="1" color="gray" style={{ wordBreak: 'break-all' }}>
                {browseDisabled ? 'Choose a device to browse files.' : pathLabel}
              </Text>
              {selectedFile && (
                <Text size="1" color="gray">
                  {selectedFile.dir
                    ? `Selected folder: ${selectedFile.name} (queued as ZIP — double-click to open)`
                    : `Selected file: ${selectedFile.name} (${formatBytes(selectedFile.size)})`}
                </Text>
              )}
              {queueMessage && (
                <Text size="1" color={queueMessage.startsWith('Queued') ? 'green' : 'red'}>
                  {queueMessage}
                </Text>
              )}
            </Flex>

            <Box
              style={{
                flex: 1,
                minHeight: 200,
                maxHeight: BROWSE_PANEL_MAX_HEIGHT,
                overflow: 'auto',
                border: '1px solid var(--gray-a4)',
                borderRadius: 'var(--radius-2)',
              }}
            >
              {browseDisabled ? (
                <Flex align="center" justify="center" py="8">
                  <Text size="2" color="gray">
                    {devices.length === 0 && !devicesLoading
                      ? 'Open a target and start the browse agent there.'
                      : 'Select a device from the list.'}
                  </Text>
                </Flex>
              ) : listingLoading ? (
                <Flex align="center" justify="center" py="8">
                  <Text size="2" color="gray">
                    Loading folder…
                  </Text>
                </Flex>
              ) : listingError ? (
                <Flex align="center" justify="center" py="8">
                  <Text size="2" color="red">
                    {listingError}
                  </Text>
                </Flex>
              ) : entries.length === 0 ? (
                <Flex align="center" justify="center" py="8">
                  <Text size="2" color="gray">
                    Empty folder.
                  </Text>
                </Flex>
              ) : (
                <Table.Root variant="surface">
                  <Table.Header>
                    <Table.Row>
                      <SortHeader label="Name" column="name" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Type" column="type" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Size" column="size" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Created" column="created" sort={sort} onSort={toggleSort} />
                      <SortHeader
                        label="Modified"
                        column="modified"
                        sort={sort}
                        onSort={toggleSort}
                      />
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {sortedEntries.map((entry) => {
                      const isSelected = selectedFile?.name === entry.name;
                      return (
                      <Table.Row
                        key={entry.name}
                        style={{
                          cursor: 'pointer',
                          background: isSelected ? 'var(--accent-a3)' : undefined,
                        }}
                        onClick={() => openEntry(entry)}
                        onDoubleClick={() => {
                          if (entry.dir) enterDirectory(entry);
                          else openEntry(entry, { preview: true });
                        }}
                      >
                        <Table.Cell>
                          <Flex align="center" gap="2">
                            {entry.dir ? (
                              <ArchiveIcon color="var(--amber-11)" />
                            ) : (
                              <FileIcon color="var(--gray-11)" />
                            )}
                            <Tooltip content={entry.name}>
                              <Text
                                size="2"
                                style={{
                                  maxWidth: 360,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {shortenEntryName(entry.name)}
                              </Text>
                            </Tooltip>
                            {entry.dir && (
                              <ChevronRightIcon
                                color="var(--gray-9)"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  enterDirectory(entry);
                                }}
                              />
                            )}
                          </Flex>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="2" color="gray">
                            {entry.dir ? 'Folder' : 'File'}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="2" color="gray">
                            {entry.dir ? '—' : formatBytes(entry.size)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="2" color="gray">
                            {formatDate(entry.createdAt)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="2" color="gray">
                            {formatDate(entry.modifiedAt)}
                          </Text>
                        </Table.Cell>
                      </Table.Row>
                    );
                    })}
                  </Table.Body>
                </Table.Root>
              )}
            </Box>
          </Flex>
        </Card>
    </>
  );

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5">
        <PageHeader
          title="Browse"
          description="Browse files on targets where the browse agent was started from the target detail page."
          icon={
            <PageIcon tone="blue" size="lg">
              <DesktopIcon />
            </PageIcon>
          }
        />

        {browsePanel}
      </Flex>

      <AlertDialog.Root open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <AlertDialog.Content maxWidth="440px">
          <AlertDialog.Title>Disconnect browse agent?</AlertDialog.Title>
          <AlertDialog.Description size="2">
            This stops{' '}
            <Text weight="medium" as="span">
              {selectedDevice?.hostname ?? selectedDevice?.displayName ?? 'this device'}
            </Text>
            ’s browse agent on the target. Start it again from the target detail page to browse
            files.
          </AlertDialog.Description>
          {disconnectError && (
            <Text size="2" color="red" mt="2">
              {disconnectError}
            </Text>
          )}
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray" disabled={disconnectBusy}>
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button
                color="red"
                disabled={disconnectBusy}
                onClick={(e) => {
                  e.preventDefault();
                  void confirmDisconnectBrowse();
                }}
              >
                {disconnectBusy ? 'Disconnecting…' : 'Disconnect'}
              </Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>

      <Dialog.Root open={previewOpen} onOpenChange={setPreviewOpen}>
        <Dialog.Content maxWidth="720px" style={{ maxHeight: '85vh', overflow: 'auto' }}>
          <Dialog.Title>File contents</Dialog.Title>
          <Dialog.Description size="2" mb="3">
            {previewFileName}
            {previewData
              ? ` · ${formatBytes(previewData.size)}${previewData.truncated ? ' (truncated)' : ''}`
              : ''}
          </Dialog.Description>
          {previewLoading ? (
            <Text size="2" color="gray">
              Loading preview…
            </Text>
          ) : previewError ? (
            <Text size="2" color="red">
              {previewError}
            </Text>
          ) : previewData && previewKind === 'image' && previewImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewImageUrl}
              alt={previewFileName}
              style={{ maxWidth: '100%', maxHeight: '60vh', objectFit: 'contain' }}
            />
          ) : previewData && previewKind === 'pdf' && previewPdfUrl ? (
            <iframe
              title={previewFileName}
              src={previewPdfUrl}
              style={{
                width: '100%',
                height: 'min(60vh, 520px)',
                border: '1px solid var(--gray-a4)',
                borderRadius: 'var(--radius-2)',
              }}
            />
          ) : previewData && previewKind === 'text' ? (
            <Box
              asChild
              style={{
                maxHeight: '60vh',
                overflow: 'auto',
                border: '1px solid var(--gray-a4)',
                borderRadius: 'var(--radius-2)',
                padding: 'var(--space-3)',
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: 12,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              <pre>{decodePreviewText(previewData.data)}</pre>
            </Box>
          ) : previewData ? (
            <Flex direction="column" gap="2">
              <Text size="2" color="gray">
                Binary file (hex view of loaded portion
                {previewData.truncated ? ', truncated' : ''}). Queue download for the full file.
              </Text>
              <Box
                asChild
                style={{
                  maxHeight: '60vh',
                  overflow: 'auto',
                  border: '1px solid var(--gray-a4)',
                  borderRadius: 'var(--radius-2)',
                  padding: 'var(--space-3)',
                  fontFamily: 'var(--font-mono, monospace)',
                  fontSize: 11,
                  whiteSpace: 'pre',
                }}
              >
                <pre>{formatHexPreview(previewData.data)}</pre>
              </Box>
            </Flex>
          ) : null}
          <Flex justify="end" mt="4">
            <Dialog.Close>
              <Button variant="soft" color="gray">
                Close
              </Button>
            </Dialog.Close>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>
    </Box>
  );
}
