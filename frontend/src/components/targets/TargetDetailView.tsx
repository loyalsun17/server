'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeftIcon, Link2Icon } from '@radix-ui/react-icons';
import { Badge, Box, Button, Flex, Tabs, Text } from '@radix-ui/themes';
import { PageHeader } from '@/components/layout/PageHeader';
import { TargetConsole } from '@/components/targets/TargetConsole';
import { TargetOverviewCard } from '@/components/targets/TargetOverviewCard';
import { TargetBrowseAgent } from '@/components/targets/TargetBrowseAgent';
import { TargetNotesPanel } from '@/components/targets/TargetNotesPanel';
import { TargetRunJavaScriptPanel } from '@/components/targets/TargetRunJavaScriptPanel';
import { TargetInjectionPanel } from '@/components/targets/TargetInjectionPanel';
import { TargetScansPanel } from '@/components/targets/TargetScansPanel';
import { TargetOsIcon } from '@/components/targets/TargetOsIcon';
import { getTarget, type BotTarget } from '@/lib/api/targets';
import { subscribeTargetChangeEvents } from '@/lib/api/targetsStream';
import { isTargetOnline, TARGET_ONLINE_THRESHOLD_MS } from '@/lib/targets/targetPresence';

type Props = {
  targetId: number;
};

export function TargetDetailView({ targetId }: Props) {
  const router = useRouter();
  const [target, setTarget] = useState<BotTarget | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleSession, setConsoleSession] = useState(0);
  const [detailTab, setDetailTab] = useState('overview');

  const load = useCallback(async () => {
    try {
      const { data } = await getTarget(targetId);
      setTarget(data);
      setError(null);
    } catch (err) {
      setTarget(null);
      setError(err instanceof Error ? err.message : 'Failed to load target');
    } finally {
      setLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Soft refresh so presence stays correct even if SSE upserts lag.
  useEffect(() => {
    const id = setInterval(() => {
      void load();
    }, 15_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    return subscribeTargetChangeEvents((ev) => {
      if (ev.event === 'delete' && ev.data.id === targetId) {
        router.push('/targets');
        return;
      }
      if (ev.event === 'upsert' && ev.data.id === targetId) {
        setTarget(ev.data);
      }
    });
  }, [targetId, router]);

  const title =
    target?.hostname ?? target?.displayName ?? target?.targetKey ?? `Target #${targetId}`;

  const online = target
    ? isTargetOnline(
        target.lastSeenAt,
        nowMs,
        TARGET_ONLINE_THRESHOLD_MS,
        target.presenceStatus
      )
    : false;

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5" style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
        <Button variant="soft" color="gray" size="2" style={{ alignSelf: 'flex-start' }} asChild>
          <Link href="/targets">
            <ArrowLeftIcon />
            Back to targets
          </Link>
        </Button>

        {loading ? (
          <Text size="2" color="gray">
            Loading target…
          </Text>
        ) : error ? (
          <Flex direction="column" gap="3">
            <Text size="2" color="red">
              {error}
            </Text>
            <Button variant="soft" asChild>
              <Link href="/targets">Back to targets</Link>
            </Button>
          </Flex>
        ) : target ? (
          <>
            <Flex
              align="start"
              justify="between"
              gap="4"
              wrap="wrap"
              p="4"
              style={{
                border: '1px solid var(--gray-a4)',
                borderRadius: 'var(--radius-3)',
                background: 'var(--color-panel-solid)',
              }}
            >
              <PageHeader
                titleSize="6"
                title={title}
                description={[
                  target.targetKey !== title ? target.targetKey : null,
                  target.ipAddress ? `IP ${target.ipAddress}` : null,
                  `Bot “${target.botName}”`,
                  `Last seen ${new Date(target.lastSeenAt).toLocaleString()}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                icon={<TargetOsIcon osType={target.osType} size="header" />}
              />
              <Flex align="center" gap="2" wrap="wrap">
                <Badge color={online ? 'green' : 'gray'} variant="soft" size="2">
                  {online ? 'Online' : 'Offline'}
                </Badge>
                <Button
                  size="2"
                  variant={consoleOpen ? 'solid' : 'soft'}
                  disabled={!online}
                  onClick={() => {
                    setConsoleOpen((open) => {
                      if (!open) setConsoleSession((n) => n + 1);
                      return !open;
                    });
                  }}
                >
                  <Link2Icon />
                  {consoleOpen ? 'Console open' : 'Connect console'}
                </Button>
              </Flex>
            </Flex>

            {consoleOpen ? (
              <TargetConsole
                key={`console-${target.id}-${consoleSession}`}
                targetId={target.id}
                active={consoleOpen && online}
                onClose={() => setConsoleOpen(false)}
              />
            ) : null}

            <Tabs.Root value={detailTab} onValueChange={setDetailTab}>
              <Tabs.List size="2" wrap="wrap">
                <Tabs.Trigger value="overview">Overview</Tabs.Trigger>
                <Tabs.Trigger value="scans">Scans</Tabs.Trigger>
                <Tabs.Trigger value="browse">File browse</Tabs.Trigger>
                <Tabs.Trigger value="notes">Notes</Tabs.Trigger>
                <Tabs.Trigger value="run-js">Run any javascript code</Tabs.Trigger>
                <Tabs.Trigger value="injection">Injection</Tabs.Trigger>
              </Tabs.List>

              <Box pt="4">
                <Tabs.Content value="overview">
                  {detailTab === 'overview' ? (
                    <TargetOverviewCard
                      target={target}
                      online={online}
                      onTargetUpdated={setTarget}
                      onDeleted={() => router.push('/targets')}
                    />
                  ) : null}
                </Tabs.Content>

                <Tabs.Content value="scans">
                  {detailTab === 'scans' ? (
                    <TargetScansPanel targetId={target.id} online={online} />
                  ) : null}
                </Tabs.Content>

                <Tabs.Content value="browse">
                  {detailTab === 'browse' ? (
                    <TargetBrowseAgent targetId={target.id} online={online} />
                  ) : null}
                </Tabs.Content>

                <Tabs.Content value="notes">
                  {detailTab === 'notes' ? (
                    <TargetNotesPanel
                      targetId={target.id}
                      initialNotes={target.notes}
                      initialNotesUpdatedAt={target.notesUpdatedAt}
                    />
                  ) : null}
                </Tabs.Content>

                <Tabs.Content value="run-js">
                  {detailTab === 'run-js' ? (
                    <TargetRunJavaScriptPanel targetId={target.id} online={online} />
                  ) : null}
                </Tabs.Content>

                <Tabs.Content value="injection">
                  {detailTab === 'injection' ? (
                    <TargetInjectionPanel targetId={target.id} online={online} />
                  ) : null}
                </Tabs.Content>
              </Box>
            </Tabs.Root>
          </>
        ) : null}
      </Flex>
    </Box>
  );
}
