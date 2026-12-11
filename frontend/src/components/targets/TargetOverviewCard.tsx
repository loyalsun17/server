'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertDialog,
  Badge,
  Button,
  Card,
  DataList,
  Flex,
  Heading,
  Select,
  Separator,
  Text,
  TextField,
} from '@radix-ui/themes';
import { TargetLocationLabel } from '@/components/targets/TargetLocationLabel';
import {
  deleteTarget,
  updateTargetCheckingStatus,
  updateTargetKey,
  type BotTarget,
} from '@/lib/api/targets';
import {
  CHECKING_STATUS_OPTIONS,
  normalizeCheckingStatus,
  type TargetCheckingStatus,
} from '@/lib/targets/checkingStatus';

type Props = {
  target: BotTarget;
  online: boolean;
  onTargetUpdated?: (target: BotTarget) => void;
  onDeleted?: () => void;
};

export function TargetOverviewCard({ target, online, onTargetUpdated, onDeleted }: Props) {
  const [checkingStatus, setCheckingStatus] = useState<TargetCheckingStatus>(
    normalizeCheckingStatus(target.checkingStatus)
  );
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [targetKeyDraft, setTargetKeyDraft] = useState(target.targetKey);
  const [targetKeySaving, setTargetKeySaving] = useState(false);
  const [targetKeyError, setTargetKeyError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setCheckingStatus(normalizeCheckingStatus(target.checkingStatus));
  }, [target.checkingStatus, target.id]);

  useEffect(() => {
    setTargetKeyDraft(target.targetKey);
    setTargetKeyError(null);
  }, [target.targetKey, target.id]);

  const targetKeyDirty = targetKeyDraft.trim() !== target.targetKey;

  const saveCheckingStatus = useCallback(
    async (value: TargetCheckingStatus) => {
      setCheckingStatus(value);
      setStatusSaving(true);
      setStatusError(null);
      try {
        const { data } = await updateTargetCheckingStatus(target.id, value);
        onTargetUpdated?.(data);
      } catch (err) {
        setCheckingStatus(normalizeCheckingStatus(target.checkingStatus));
        setStatusError(err instanceof Error ? err.message : 'Could not save status');
      } finally {
        setStatusSaving(false);
      }
    },
    [target.id, target.checkingStatus, onTargetUpdated]
  );

  const saveTargetKey = useCallback(async () => {
    const next = targetKeyDraft.trim();
    if (!next || next === target.targetKey) return;
    setTargetKeySaving(true);
    setTargetKeyError(null);
    try {
      const { data } = await updateTargetKey(target.id, next);
      setTargetKeyDraft(data.targetKey);
      onTargetUpdated?.(data);
    } catch (err) {
      setTargetKeyError(err instanceof Error ? err.message : 'Could not save target key');
    } finally {
      setTargetKeySaving(false);
    }
  }, [target.id, target.targetKey, targetKeyDraft, onTargetUpdated]);

  const confirmDelete = useCallback(async () => {
    setDeletePending(true);
    setDeleteError(null);
    try {
      await deleteTarget(target.id);
      setDeleteOpen(false);
      onDeleted?.();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete target');
    } finally {
      setDeletePending(false);
    }
  }, [target.id, onDeleted]);

  const deleteLabel =
    target.hostname ?? target.displayName ?? target.targetKey ?? `Target #${target.id}`;

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Heading size="4">Device details</Heading>
        <Text size="2" color="gray">
          Identity, connection, and checking workflow for this target.
        </Text>

        <Separator size="4" />

        <DataList.Root size="2">
          <DataList.Item align="center">
            <DataList.Label>Target key</DataList.Label>
            <DataList.Value>
              <Flex direction="column" gap="2" style={{ maxWidth: 420, width: '100%' }}>
                <Flex gap="2" wrap="wrap" align="end">
                  <TextField.Root
                    size="2"
                    value={targetKeyDraft}
                    disabled={targetKeySaving}
                    onChange={(e) => setTargetKeyDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && targetKeyDirty) void saveTargetKey();
                    }}
                    style={{ flex: '1 1 200px', fontFamily: 'var(--font-mono)' }}
                  />
                  <Button
                    size="2"
                    disabled={!targetKeyDirty || targetKeySaving || !targetKeyDraft.trim()}
                    onClick={() => void saveTargetKey()}
                  >
                    Save
                  </Button>
                </Flex>
                <Text size="1" color="gray">
                  Must match the bot heartbeat target key (e.g. hostname#username) so scans and
                  commands route to this device.
                </Text>
                {targetKeySaving && (
                  <Text size="1" color="gray">
                    Saving…
                  </Text>
                )}
                {targetKeyError && (
                  <Text size="1" color="red">
                    {targetKeyError}
                  </Text>
                )}
              </Flex>
            </DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Connection</DataList.Label>
            <DataList.Value>
              <Badge color={online ? 'green' : 'gray'} variant="soft">
                {online ? 'Online' : 'Offline'}
              </Badge>
            </DataList.Value>
          </DataList.Item>
          <DataList.Item align="center">
            <DataList.Label>Checking status</DataList.Label>
            <DataList.Value>
              <Flex direction="column" gap="1" style={{ maxWidth: 280 }}>
                <Select.Root
                  size="2"
                  value={checkingStatus}
                  disabled={statusSaving}
                  onValueChange={(v) => void saveCheckingStatus(v as TargetCheckingStatus)}
                >
                  <Select.Trigger placeholder="Select status" />
                  <Select.Content>
                    {CHECKING_STATUS_OPTIONS.map((opt) => (
                      <Select.Item key={opt.value} value={opt.value}>
                        {opt.label}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
                {statusSaving && (
                  <Text size="1" color="gray">
                    Saving…
                  </Text>
                )}
                {statusError && (
                  <Text size="1" color="red">
                    {statusError}
                  </Text>
                )}
                {!statusSaving && !statusError && target.checkingStatusUpdatedAt && (
                  <Text size="1" color="gray">
                    Last updated {new Date(target.checkingStatusUpdatedAt).toLocaleString()}
                  </Text>
                )}
              </Flex>
            </DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Hostname</DataList.Label>
            <DataList.Value>{target.hostname ?? '—'}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Username</DataList.Label>
            <DataList.Value>{target.username ?? '—'}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>IP address</DataList.Label>
            <DataList.Value>{target.ipAddress ?? '—'}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Location</DataList.Label>
            <DataList.Value>
              <TargetLocationLabel
                location={target.location}
                countryCode={target.countryCode}
                ipAddress={target.ipAddress}
              />
            </DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Bot</DataList.Label>
            <DataList.Value>{target.botName}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>OS</DataList.Label>
            <DataList.Value>{target.osType ?? '—'}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Display name</DataList.Label>
            <DataList.Value>{target.displayName ?? '—'}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>Last heartbeat</DataList.Label>
            <DataList.Value>{new Date(target.lastSeenAt).toLocaleString()}</DataList.Value>
          </DataList.Item>
          <DataList.Item>
            <DataList.Label>First seen</DataList.Label>
            <DataList.Value>{new Date(target.createdAt).toLocaleString()}</DataList.Value>
          </DataList.Item>
        </DataList.Root>

        <Separator size="4" />

        <Flex direction="column" gap="2" align="start">
          <Heading size="3">Danger zone</Heading>
          <Text size="2" color="gray">
            Remove this target from the dashboard. Related scan reports and activity are deleted.
            The bot can register again on the next heartbeat.
          </Text>
          <Button color="red" variant="soft" onClick={() => setDeleteOpen(true)}>
            Delete target
          </Button>
          {deleteError && !deleteOpen && (
            <Text size="1" color="red">
              {deleteError}
            </Text>
          )}
        </Flex>
      </Flex>

      <AlertDialog.Root
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setDeleteError(null);
        }}
      >
        <AlertDialog.Content maxWidth="440px">
          <AlertDialog.Title>Delete target?</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Delete <strong>{deleteLabel}</strong>? This cannot be undone.
          </AlertDialog.Description>
          {deleteError && (
            <Text size="2" color="red" mt="2">
              {deleteError}
            </Text>
          )}
          <Flex gap="2" justify="end" mt="4">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray" disabled={deletePending}>
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" disabled={deletePending} onClick={() => void confirmDelete()}>
                {deletePending ? 'Deleting…' : 'Delete'}
              </Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </Card>
  );
}
