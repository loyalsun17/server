'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  Heading,
  Text,
} from '@radix-ui/themes';
import {
  fetchInjectionCatalog,
  fetchTargetInjectionStored,
  fetchTargetInjectionStatus,
  checkAndInjectAllTargetApps,
  injectTargetApp,
  removeTargetAppInjection,
  type InjectionTargetMeta,
  type InjectionTargetStatus,
} from '@/lib/api/targetInjection';
import { InjectionTargetIcon } from '@/components/targets/InjectionTargetIcon';

type Props = {
  targetId: number;
  online: boolean;
};

function mergeCatalogWithStatus(
  catalog: InjectionTargetMeta[],
  status: InjectionTargetStatus[] | null
): InjectionTargetStatus[] {
  const byId = new Map(status?.map((s) => [s.id, s]) ?? []);
  return catalog.map((meta) => {
    const live = byId.get(meta.id);
    if (live) return live;
    return {
      ...meta,
      injected: false,
      available: false,
      detail: 'Not checked yet',
      stubPath: null,
      payloadPath: null,
      markerPath: null,
      installedAt: null,
      botScriptUrl: null,
    };
  });
}

export function TargetInjectionPanel({ targetId, online }: Props) {
  const [catalog, setCatalog] = useState<InjectionTargetMeta[]>([]);
  const [statusRows, setStatusRows] = useState<InjectionTargetStatus[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [injecting, setInjecting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = checking || bulkRunning;
  const actionBusy = injecting || removing;

  const hasChecked = statusRows !== null;

  const targets = useMemo(
    () => mergeCatalogWithStatus(catalog, statusRows),
    [catalog, statusRows]
  );

  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    void (async () => {
      try {
        const [catalogRes, storedRes] = await Promise.all([
          fetchInjectionCatalog(),
          fetchTargetInjectionStored(targetId),
        ]);
        if (cancelled) return;
        setCatalog(catalogRes.data.targets);
        if (storedRes.data.saved) {
          setStatusRows(storedRes.data.targets);
          setCheckedAt(storedRes.data.checkedAt);
        } else {
          setStatusRows(null);
          setCheckedAt(null);
        }
        setSelectedId((prev) => {
          const ids = catalogRes.data.targets.map((t) => t.id);
          if (prev && ids.includes(prev)) return prev;
          return ids[0] ?? null;
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load injection data');
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  const runCheck = useCallback(async () => {
    if (!online) return;
    setChecking(true);
    setError(null);
    try {
      const { data } = await fetchTargetInjectionStatus(targetId);
      setStatusRows(data.targets);
      setCheckedAt(data.checkedAt);
      setSelectedId((prev) => {
        if (prev && data.targets.some((t) => t.id === prev)) return prev;
        return data.targets[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check injection status');
    } finally {
      setChecking(false);
    }
  }, [online, targetId]);

  const runCheckAndInjectAll = useCallback(async () => {
    if (!online) return;
    setBulkRunning(true);
    setError(null);
    try {
      const { data } = await checkAndInjectAllTargetApps(targetId);
      setStatusRows(data.targets);
      setCheckedAt(data.checkedAt);
      setSelectedId((prev) => {
        if (prev && data.targets.some((t) => t.id === prev)) return prev;
        return data.targets[0]?.id ?? null;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to check and inject all targets'
      );
    } finally {
      setBulkRunning(false);
    }
  }, [online, targetId]);

  const selected = targets.find((t) => t.id === selectedId) ?? null;

  async function onInject() {
    if (!selected || selected.injected || !hasChecked) return;
    setInjecting(true);
    setError(null);
    try {
      const { data } = await injectTargetApp(targetId, selected.id);
      setStatusRows(data.targets);
      setCheckedAt(data.checkedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Injection failed');
    } finally {
      setInjecting(false);
    }
  }

  async function onRemoveInjection() {
    if (!selected || !selected.injected || !hasChecked) return;
    setRemoving(true);
    setError(null);
    try {
      const { data } = await removeTargetAppInjection(targetId, selected.id);
      setStatusRows(data.targets);
      setCheckedAt(data.checkedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove injection');
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Flex justify="between" align="start" gap="3" wrap="wrap">
          <Flex direction="column" gap="1">
            <Heading size="4">Injection</Heading>
            <Text size="2" color="gray">
              Injected files on the target — checked by{' '}
              <Text as="span" weight="medium">
                injection-check.js
              </Text>
              , applied by{' '}
              <Text as="span" weight="medium">
                inject.js
              </Text>{' '}
              (downloads bot.js from the server). Requires bot.js heartbeating.
            </Text>
            {checkedAt ? (
              <Text size="1" color="gray">
                Last saved check {new Date(checkedAt).toLocaleString()} (database). Click Check
                to refresh from the target.
              </Text>
            ) : (
              <Text size="1" color="gray">
                Click Check to run injection-check.js on the target and save results.
              </Text>
            )}
            <Text size="1" color="gray">
              Check and inject all runs a full check, then injects only targets that exist on
              the device (Discord, VS Code, Cursor, npm, Start Up) and are not already injected.
            </Text>
          </Flex>
          <Flex gap="2" wrap="wrap">
            <Button
              size="2"
              variant="soft"
              color="gray"
              disabled={!online || busy || catalogLoading || actionBusy}
              onClick={() => void runCheck()}
            >
              {checking ? 'Checking…' : 'Check'}
            </Button>
            <Button
              size="2"
              variant="soft"
              disabled={!online || busy || catalogLoading || actionBusy}
              onClick={() => void runCheckAndInjectAll()}
            >
              {bulkRunning
                ? 'Checking & injecting…'
                : 'Check and inject all'}
            </Button>
          </Flex>
        </Flex>

        {!online ? (
          <Text size="2" color="gray">
            Target offline — start bot.js on the device to check or inject.
          </Text>
        ) : null}

        {error ? (
          <Text size="2" color="red">
            {error}
          </Text>
        ) : null}

        {catalogLoading ? (
          <Text size="2" color="gray">
            Loading injection targets…
          </Text>
        ) : (
          <Flex
            gap="0"
            wrap="wrap"
            style={{
              border: '1px solid var(--gray-a4)',
              borderRadius: 'var(--radius-3)',
              overflow: 'hidden',
              minHeight: 320,
              opacity: busy ? 0.65 : 1,
              pointerEvents: busy ? 'none' : undefined,
            }}
          >
            <Box
              style={{
                flex: '0 0 220px',
                maxWidth: '100%',
                borderRight: '1px solid var(--gray-a4)',
                background: 'var(--gray-a2)',
              }}
            >
              <Flex direction="column" p="2" gap="1">
                <Text size="1" weight="medium" color="gray" mb="1" style={{ paddingInline: 8 }}>
                  Targets
                </Text>
                {targets.map((t) => {
                  const active = t.id === selectedId;
                  const badgeLabel = !hasChecked
                    ? '?'
                    : !t.available
                      ? 'N/A'
                      : t.injected
                        ? 'OK'
                        : '—';
                  const badgeColor = !hasChecked
                    ? 'gray'
                    : !t.available
                      ? 'gray'
                      : t.injected
                        ? 'green'
                        : 'orange';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 10px',
                        border: 'none',
                        borderRadius: 'var(--radius-2)',
                        cursor: 'pointer',
                        background: active ? 'var(--accent-a3)' : 'transparent',
                        color: 'inherit',
                        font: 'inherit',
                      }}
                    >
                      <Flex align="center" gap="2" style={{ minWidth: 0 }}>
                        <InjectionTargetIcon id={t.id} size={16} />
                        <Text size="2" weight={active ? 'medium' : 'regular'} truncate>
                          {t.label}
                        </Text>
                      </Flex>
                      <Badge size="1" color={badgeColor} variant="soft">
                        {badgeLabel}
                      </Badge>
                    </button>
                  );
                })}
              </Flex>
            </Box>

            <Box p="4" style={{ flex: '1 1 280px', minWidth: 0 }}>
              {selected ? (
                <Flex direction="column" gap="3">
                  <Flex align="center" gap="2" wrap="wrap">
                    <InjectionTargetIcon id={selected.id} size={22} />
                    <Heading size="3">{selected.label}</Heading>
                    {hasChecked ? (
                      !selected.available ? (
                        <Badge color="gray" variant="soft">
                          Not on this device
                        </Badge>
                      ) : (
                        <Badge color={selected.injected ? 'green' : 'orange'} variant="soft">
                          {selected.injected ? 'Injected' : 'Not injected'}
                        </Badge>
                      )
                    ) : (
                      <Badge color="gray" variant="soft">
                        Unknown
                      </Badge>
                    )}
                  </Flex>
                  <Text size="2" color="gray">
                    {selected.description}
                  </Text>
                  <Text size="2">{selected.detail}</Text>
                  {selected.installedAt ? (
                    <Text size="1" color="gray">
                      Installed {new Date(selected.installedAt).toLocaleString()}
                    </Text>
                  ) : null}
                  {selected.hookPath || selected.stubPath ? (
                    <Text size="1" color="gray" style={{ wordBreak: 'break-all' }}>
                      Hook: {selected.hookPath ?? selected.stubPath}
                    </Text>
                  ) : null}
                  {selected.payloadPath ? (
                    <Text size="1" color="gray" style={{ wordBreak: 'break-all' }}>
                      Payload: {selected.payloadPath}
                    </Text>
                  ) : null}

                  {!hasChecked ? (
                    <Text size="2" color="gray">
                      Run Check to see whether this app is injected.
                    </Text>
                  ) : !selected.available ? (
                    <Text size="2" color="gray">
                      This app is not installed on the target — skipped by Check and inject all.
                    </Text>
                  ) : !selected.injected ? (
                    <Button
                      type="button"
                      disabled={!online || actionBusy}
                      onClick={() => void onInject()}
                    >
                      {injecting ? 'Injecting bot.js…' : 'Inject'}
                    </Button>
                  ) : (
                    <Flex direction="column" gap="2" align="start">
                      <Text size="2" color="green">
                        bot.js payload is installed for this app.
                      </Text>
                      <Button
                        type="button"
                        variant="soft"
                        color="red"
                        disabled={!online || actionBusy}
                        onClick={() => void onRemoveInjection()}
                      >
                        {removing ? 'Removing injection…' : 'Remove Injection'}
                      </Button>
                    </Flex>
                  )}
                </Flex>
              ) : (
                <Text size="2" color="gray">
                  Select an injection target.
                </Text>
              )}
            </Box>
          </Flex>
        )}
      </Flex>
    </Card>
  );
}
