'use client';

import { useCallback, useEffect, useState } from 'react';
import { MixerHorizontalIcon } from '@radix-ui/react-icons';
import {
  Box,
  Button,
  Card,
  Flex,
  Heading,
  Switch,
  Text,
} from '@radix-ui/themes';
import { PageIcon } from '@/components/ui/PageIcon';
import { PageHeader } from '@/components/layout/PageHeader';
import { InjectionTargetIcon } from '@/components/targets/InjectionTargetIcon';
import {
  getAdminSettings,
  saveAdminSettings,
  type AdminSystemSettings,
} from '@/lib/api/admin/settings';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSystemSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [apps, setApps] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await getAdminSettings();
      setSettings(data);
      setEnabled(data.autoInjectionEnabled);
      setApps(new Set(data.autoInjectionApps));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleApp(appId: string, checked: boolean) {
    setApps((prev) => {
      const next = new Set(prev);
      if (checked) next.add(appId);
      else next.delete(appId);
      return next;
    });
  }

  async function onSave() {
    setSaving(true);
    setError(null);
    try {
      const { data } = await saveAdminSettings({
        autoInjectionEnabled: enabled,
        autoInjectionApps: [...apps],
      });
      setSettings(data);
      setEnabled(data.autoInjectionEnabled);
      setApps(new Set(data.autoInjectionApps));
      setSavedAt(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  const targets = settings?.injectionTargets ?? [];

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5">
        <PageHeader
          title="Admin settings"
          description="Super admin controls for server-wide automation."
          icon={
            <PageIcon tone="blue" size="lg">
              <MixerHorizontalIcon />
            </PageIcon>
          }
        />

        {error ? (
          <Text size="2" color="red" as="p">
            {error}
          </Text>
        ) : null}

        {loading ? (
          <Text size="2" color="gray">
            Loading settings…
          </Text>
        ) : (
          <Card size="3" variant="surface" className="site-panel" style={{ maxWidth: 560 }}>
            <Flex direction="column" gap="4">
            <Flex direction="column" gap="1">
              <Heading size="4">Auto injection</Heading>
              <Text size="2" color="gray">
                When a target comes online (bot.js heartbeat after being offline), run injection
                check and inject only the selected apps that are installed and not already injected.
              </Text>
            </Flex>

            <Flex align="center" justify="between" gap="3">
              <Text size="2" weight="medium">
                Enable auto injection
              </Text>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
            </Flex>

            <Flex direction="column" gap="2">
              <Text size="2" weight="medium">
                Apps to auto inject
              </Text>
              {targets.map((t) => {
                const checked = apps.has(t.id);
                return (
                  <label
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-2)',
                      border: '1px solid var(--gray-a4)',
                      cursor: enabled ? 'pointer' : 'not-allowed',
                      opacity: enabled ? 1 : 0.55,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!enabled}
                      onChange={(e) => toggleApp(t.id, e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <Flex direction="column" gap="1" style={{ minWidth: 0 }}>
                      <Flex align="center" gap="2">
                        <InjectionTargetIcon id={t.id} size={16} />
                        <Text size="2" weight="medium">
                          {t.label}
                        </Text>
                      </Flex>
                      <Text size="1" color="gray">
                        {t.description}
                      </Text>
                    </Flex>
                  </label>
                );
              })}
            </Flex>

            <Flex align="center" gap="3" wrap="wrap">
              <Button onClick={() => void onSave()} disabled={saving || (enabled && apps.size === 0)}>
                {saving ? 'Saving…' : 'Save settings'}
              </Button>
              {settings?.updatedAt ? (
                <Text size="1" color="gray">
                  Last saved {new Date(settings.updatedAt).toLocaleString()}
                  {savedAt ? ' (just updated)' : ''}
                </Text>
              ) : null}
            </Flex>

            {enabled && apps.size === 0 ? (
              <Text size="1" color="orange">
                Select at least one app before saving with auto injection enabled.
              </Text>
            ) : null}
            </Flex>
          </Card>
        )}
      </Flex>
    </Box>
  );
}
