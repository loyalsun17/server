'use client';

import { useCallback, useEffect, useState } from 'react';
import { TargetBrowseDownloadsPanel } from '@/components/targets/TargetBrowseDownloadsPanel';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  DesktopIcon,
  ExitIcon,
  GearIcon,
} from '@radix-ui/react-icons';
import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  Heading,
  Separator,
  Text,
  TextArea,
  TextField,
} from '@radix-ui/themes';
import {
  disconnectBrowseAgent,
  fetchBrowseDevices,
  startBrowseAgent,
} from '@/lib/api/browse';
import {
  fetchBrowseAgentConfig,
  resetBrowseAgentScript,
  updateBrowseAgentConfig,
} from '@/lib/api/browseAgent';

type Props = {
  targetId: number;
  online: boolean;
};

export function TargetBrowseAgent({ targetId, online }: Props) {
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentMessage, setAgentMessage] = useState<string | null>(null);
  const [browseConnected, setBrowseConnected] = useState(false);

  const [configLoaded, setConfigLoaded] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configMessage, setConfigMessage] = useState<string | null>(null);
  const [scriptDraft, setScriptDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [defaultScriptUrl, setDefaultScriptUrl] = useState('');
  const [scriptExpanded, setScriptExpanded] = useState(false);
  const [scriptSettingsOpen, setScriptSettingsOpen] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const refreshBrowseStatus = useCallback(async () => {
    try {
      const { data } = await fetchBrowseDevices();
      setBrowseConnected(data.some((d) => d.targetId === targetId));
    } catch {
      setBrowseConnected(false);
    }
  }, [targetId]);

  /** One fetch when the tab opens (e.g. after reload while agent still running). */
  useEffect(() => {
    void refreshBrowseStatus();
  }, [refreshBrowseStatus]);

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    try {
      const { data } = await fetchBrowseAgentConfig();
      setScriptDraft(data.script);
      setUrlDraft(data.scriptUrlOverride ?? '');
      setDefaultScriptUrl(data.defaultScriptUrl);
      setConfigError(null);
      setConfigLoaded(true);
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Failed to load browse script');
    } finally {
      setConfigLoading(false);
    }
  }, []);

  const ensureConfigLoaded = useCallback(() => {
    if (configLoaded || configLoading) return;
    void loadConfig();
  }, [configLoaded, configLoading, loadConfig]);

  async function runStartAgent() {
    setAgentBusy(true);
    setAgentError(null);
    setAgentMessage(null);
    try {
      await startBrowseAgent(targetId);
      setAgentMessage('Browse agent started on this target.');
      setBrowseConnected(true);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Could not start browse agent');
    } finally {
      setAgentBusy(false);
    }
  }

  async function runStopAgent() {
    setAgentBusy(true);
    setAgentError(null);
    setAgentMessage(null);
    try {
      await disconnectBrowseAgent(targetId);
      setAgentMessage('Browse agent stopped.');
      setBrowseConnected(false);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Could not stop browse agent');
    } finally {
      setAgentBusy(false);
    }
  }

  async function saveConfig() {
    setSavingConfig(true);
    setConfigMessage(null);
    setConfigError(null);
    try {
      const { data } = await updateBrowseAgentConfig({
        script: scriptDraft,
        scriptUrlOverride: urlDraft.trim() || null,
      });
      setScriptDraft(data.script);
      setUrlDraft(data.scriptUrlOverride ?? '');
      setDefaultScriptUrl(data.defaultScriptUrl);
      setConfigMessage('Browse script settings saved.');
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
      const { data } = await resetBrowseAgentScript();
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
    <Flex direction="column" gap="4">
      <Card size="3" variant="surface" className="site-panel">
        <Flex direction="column" gap="3">
          <Flex direction="column" gap="1">
            <Heading size="4">Browse agent</Heading>
            <Text size="2" color="gray">
              Start the agent here, use <Text weight="medium">Browse</Text> in the sidebar to pick
              files to download. Completed downloads appear in the list below.
            </Text>
          </Flex>

          <Flex align="center" gap="2" wrap="wrap">
            <Text size="2" color="gray">
              Status
            </Text>
            <Badge color={browseConnected ? 'green' : 'gray'} variant="soft">
              {browseConnected ? 'Running' : 'Not running'}
            </Badge>
          </Flex>

          <Flex gap="2" wrap="wrap">
            <Button
              size="2"
              variant="soft"
              disabled={!online || agentBusy || browseConnected}
              onClick={() => void runStartAgent()}
            >
              <DesktopIcon />
              {agentBusy ? 'Starting…' : 'Start browse agent'}
            </Button>
            <Button
              size="2"
              variant="soft"
              color="red"
              disabled={!browseConnected || agentBusy}
              onClick={() => void runStopAgent()}
            >
              <ExitIcon />
              Stop agent
            </Button>
            <Button
              size="2"
              variant="outline"
              color="gray"
              onClick={() => {
                setScriptSettingsOpen((open) => {
                  const next = !open;
                  if (next) ensureConfigLoaded();
                  return next;
                });
              }}
            >
              <GearIcon />
              {scriptSettingsOpen ? 'Hide script settings' : 'Script settings'}
            </Button>
          </Flex>

          {!online && (
            <Text size="2" color="gray">
              Target must be online with <Text weight="medium">bot.js</Text> running.
            </Text>
          )}

          {agentMessage && (
            <Text size="2" color="green">
              {agentMessage}
            </Text>
          )}
          {agentError && (
            <Text size="2" color="red">
              {agentError}
            </Text>
          )}

          {scriptSettingsOpen && (
            <>
              <Separator size="4" />
              {configLoading || !configLoaded ? (
                <Text size="2" color="gray">
                  Loading script settings…
                </Text>
              ) : (
                <Flex direction="column" gap="4">
                  <Flex direction="column" gap="2">
                    <Text as="label" size="2" weight="medium">
                      Download URL
                    </Text>
                    <Text size="1" color="gray">
                      Leave empty to use {defaultScriptUrl} (bot adds token query params).
                    </Text>
                    <TextField.Root
                      size="2"
                      placeholder={defaultScriptUrl}
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                    />
                    <Text size="1" color="gray">
                      Effective URL: {effectiveUrl}
                    </Text>
                  </Flex>

                  <Flex direction="column" gap="2">
                    <Flex align="center" justify="between" gap="2">
                      <Text size="2" weight="medium">
                        Server script (browse.js)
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
                </Flex>
              )}
            </>
          )}
        </Flex>
      </Card>

      <TargetBrowseDownloadsPanel targetId={targetId} />
    </Flex>
  );
}
