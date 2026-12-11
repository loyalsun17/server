'use client';

import { useCallback, useEffect, useState } from 'react';
import { DownloadIcon, ReloadIcon } from '@radix-ui/react-icons';
import { Badge, Button, Card, Flex, Heading, Table, Text, Tooltip } from '@radix-ui/themes';
import {
  downloadSavedBrowseFile,
  fetchBrowseDownloads,
  type BrowseDownload,
} from '@/lib/api/browse';
import { formatBytes } from '@/lib/format/bytes';
import { shortenMiddle } from '@/lib/format/shortenMiddle';

const FILE_NAME_MAX = 44;
const REMOTE_PATH_MAX = 56;

function TruncatedCell({
  text,
  maxLen,
  weight,
  color,
}: {
  text: string;
  maxLen: number;
  weight?: 'medium' | 'regular';
  color?: 'gray';
}) {
  const display = shortenMiddle(text, maxLen);
  const label = text.trim() || '—';

  return (
    <Tooltip
      content={
        <Text
          size="1"
          style={{
            display: 'block',
            maxWidth: 'min(520px, 90vw)',
            wordBreak: 'break-all',
            whiteSpace: 'pre-wrap',
            lineHeight: 1.45,
          }}
        >
          {label}
        </Text>
      }
    >
      <span
        tabIndex={0}
        style={{ display: 'block', minWidth: 0, maxWidth: '100%', cursor: 'default' }}
        aria-label={label}
      >
        <Text
          size="2"
          weight={weight}
          color={color}
          style={{
            display: 'block',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {display}
        </Text>
      </span>
    </Tooltip>
  );
}

type Props = {
  targetId: number;
};

function statusColor(status: string): 'gray' | 'blue' | 'green' | 'red' {
  if (status === 'completed') return 'green';
  if (status === 'failed') return 'red';
  if (status === 'downloading' || status === 'queued') return 'blue';
  return 'gray';
}

function formatProgress(row: BrowseDownload) {
  if (row.sizeBytes != null && row.sizeBytes > 0) {
    return `${Math.min(100, Math.round((row.bytesReceived / row.sizeBytes) * 100))}%`;
  }
  return formatBytes(row.bytesReceived);
}

export function TargetBrowseDownloadsPanel({ targetId }: Props) {
  const [downloads, setDownloads] = useState<BrowseDownload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await fetchBrowseDownloads();
      setDownloads(data.filter((d) => d.targetId === targetId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load downloads');
    } finally {
      setLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveFile(row: BrowseDownload) {
    setSaveError(null);
    try {
      await downloadSavedBrowseFile(row.id, row.fileName);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    }
  }

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="3">
        <Flex align="center" justify="between" gap="2" wrap="wrap">
          <Flex direction="column" gap="1">
            <Heading size="4">Downloaded files</Heading>
            <Text size="2" color="gray">
              Files saved on the server from this target (via the Browse page). Use Refresh to update
              in-progress downloads; save completed items to your computer.
            </Text>
          </Flex>
          <Button size="2" variant="soft" color="gray" onClick={() => void load()} disabled={loading}>
            <ReloadIcon />
            Refresh
          </Button>
        </Flex>

        {error && (
          <Text size="2" color="red">
            {error}
          </Text>
        )}
        {saveError && (
          <Text size="2" color="red">
            {saveError}
          </Text>
        )}

        {loading && downloads.length === 0 ? (
          <Text size="2" color="gray">
            Loading…
          </Text>
        ) : downloads.length === 0 ? (
          <Text size="2" color="gray">
            No downloads for this target yet.
          </Text>
        ) : (
          <Table.Root variant="surface" size="2">
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>File</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Remote path</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Size</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Started</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell />
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {downloads.map((row) => (
                <Table.Row key={row.id}>
                  <Table.Cell style={{ maxWidth: 220 }}>
                    <TruncatedCell text={row.fileName} maxLen={FILE_NAME_MAX} weight="medium" />
                  </Table.Cell>
                  <Table.Cell style={{ maxWidth: 280 }}>
                    <TruncatedCell
                      text={row.sourcePath}
                      maxLen={REMOTE_PATH_MAX}
                      color="gray"
                    />
                  </Table.Cell>
                  <Table.Cell>
                    <Flex direction="column" gap="1">
                      <Badge size="1" color={statusColor(row.status)} variant="soft">
                        {row.status}
                      </Badge>
                      {(row.status === 'downloading' || row.status === 'queued') && (
                        <Text size="1" color="gray">
                          {formatProgress(row)}
                        </Text>
                      )}
                      {row.status === 'failed' && row.errorMessage && (
                        <Text size="1" color="red">
                          {row.errorMessage}
                        </Text>
                      )}
                    </Flex>
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="2" color="gray">
                      {formatBytes(
                        row.sizeBytes ??
                          (row.status === 'completed' ? row.bytesReceived : 0)
                      )}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="2" color="gray">
                      {new Date(row.createdAt).toLocaleString()}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    {row.status === 'completed' ? (
                      <Button size="1" variant="soft" onClick={() => void saveFile(row)}>
                        <DownloadIcon />
                        Save to PC
                      </Button>
                    ) : null}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        )}
      </Flex>
    </Card>
  );
}
