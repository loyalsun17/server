'use client';

import {
  ActivityLogIcon,
  ArchiveIcon,
  CheckCircledIcon,
  CounterClockwiseClockIcon,
  CrossCircledIcon,
  DesktopIcon,
  HomeIcon,
  Share1Icon,
  StackIcon,
} from '@radix-ui/react-icons';
import { Box, Flex, Grid, Text } from '@radix-ui/themes';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageIcon } from '@/components/ui/PageIcon';
import { useSystemMetrics } from '@/providers/SystemMetricsProvider';
import { formatBytes, formatBytesPerSec, formatUptime } from '@/lib/format/bytes';
import {
  DualMetricWidget,
  SingleMetricWidget,
  StoragePieWidget,
  WidgetShell,
} from './MetricWidget';

export function ServerStatusDashboard() {
  const { metrics, error, updatedAt, cpuHistory, ramHistory, networkHistory } =
    useSystemMetrics();

  const dbOk = metrics?.database.status === 'connected';

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5">
        <PageHeader
          title="Home"
          description="Live server status from this machine (backend host), updated every few seconds."
          icon={
            <PageIcon tone="accent" size="lg">
              <HomeIcon />
            </PageIcon>
          }
        />

        <Flex align="center" gap="3" wrap="wrap">
          {metrics && (
            <Flex align="center" gap="1">
              {dbOk ? (
                <CheckCircledIcon color="var(--green-11)" width={16} height={16} />
              ) : (
                <CrossCircledIcon color="var(--red-11)" width={16} height={16} />
              )}
              <Text size="2" weight="medium" color={dbOk ? 'green' : 'red'}>
                Database {dbOk ? 'connected' : 'disconnected'}
              </Text>
            </Flex>
          )}
          {metrics && (
            <>
              <Flex align="center" gap="1">
                <DesktopIcon width={14} height={14} color="var(--gray-11)" />
                <Text size="2" color="gray">
                  {metrics.host} · {metrics.platform}
                </Text>
              </Flex>
              <Flex align="center" gap="1">
                <CounterClockwiseClockIcon width={14} height={14} color="var(--gray-11)" />
                <Text size="2" color="gray">
                  Uptime {formatUptime(metrics.uptimeSec)}
                </Text>
              </Flex>
            </>
          )}
          {updatedAt && (
            <Text size="1" color="gray">
              Updated {updatedAt.toLocaleTimeString()}
            </Text>
          )}
          {error && (
            <Text size="2" color="red">
              {error}
            </Text>
          )}
        </Flex>

        {metrics && (
          <Grid columns={{ initial: '1', md: '2', xl: '2' }} gap="4">
            <SingleMetricWidget
              title="CPU"
              titleIcon={
                <PageIcon tone="accent" size="sm">
                  <ActivityLogIcon />
                </PageIcon>
              }
              value={`${metrics.cpu.usagePercent}%`}
              detail={`${metrics.cpu.cores} cores`}
              data={cpuHistory}
              color="var(--accent-9)"
            />
            <SingleMetricWidget
              title="RAM"
              titleIcon={
                <PageIcon tone="blue" size="sm">
                  <StackIcon />
                </PageIcon>
              }
              value={`${metrics.memory.usagePercent}%`}
              detail={`${formatBytes(metrics.memory.usedBytes)} / ${formatBytes(metrics.memory.totalBytes)}`}
              data={ramHistory}
              color="var(--accent-11)"
            />
            {metrics.storage ? (
              <StoragePieWidget
                title="Storage"
                titleIcon={
                  <PageIcon tone="orange" size="sm">
                    <ArchiveIcon />
                  </PageIcon>
                }
                value={`${metrics.storage.usagePercent}%`}
                detail={`${metrics.storage.mount} · ${formatBytes(metrics.storage.usedBytes)} / ${formatBytes(metrics.storage.totalBytes)}`}
                usedBytes={metrics.storage.usedBytes}
                freeBytes={metrics.storage.totalBytes - metrics.storage.usedBytes}
                formatBytes={formatBytes}
              />
            ) : (
              <WidgetShell
                title="Storage"
                value="—"
                detail="No disk data"
                titleIcon={
                  <PageIcon tone="gray" size="sm">
                    <ArchiveIcon />
                  </PageIcon>
                }
              >
                <Text size="2" color="gray">
                  Storage metrics unavailable.
                </Text>
              </WidgetShell>
            )}
            <DualMetricWidget
              title="Network in / out"
              titleIcon={
                <PageIcon tone="green" size="sm">
                  <Share1Icon />
                </PageIcon>
              }
              value={`↓ ${formatBytesPerSec(metrics.network.rxBytesPerSec)} · ↑ ${formatBytesPerSec(metrics.network.txBytesPerSec)}`}
              detail={
                metrics.network.iface
                  ? `Interface ${metrics.network.iface}`
                  : 'No active interface'
              }
              data={networkHistory.length > 0 ? networkHistory : [{ time: '—', in: 0, out: 0 }]}
              formatValue={(n) => formatBytesPerSec(n)}
            />
          </Grid>
        )}

        {!metrics && !error && (
          <Text size="2" color="gray">
            Loading metrics…
          </Text>
        )}
      </Flex>
    </Box>
  );
}
