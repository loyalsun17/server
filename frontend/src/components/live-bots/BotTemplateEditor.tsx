'use client';

import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Flex, Text } from '@radix-ui/themes';
import { LazyPythonCodeEditor } from '@/components/live-bots/LazyPythonCodeEditor';
import {
  getBotCodeTemplate,
  saveBotCodeTemplate,
} from '@/lib/api/admin/botTemplate';
import { formatPythonCode } from '@/lib/format/formatPythonCode';

const PLACEHOLDER_HELP =
  'Placeholders: {{botName}}, {{botToken}}, {{apiBaseUrl}}, {{filename}} — applied when a new bot token is created.';

export function BotTemplateEditor() {
  const [template, setTemplate] = useState('');
  const [savedTemplate, setSavedTemplate] = useState('');
  const [defaultTemplate, setDefaultTemplate] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await getBotCodeTemplate();
      setTemplate(data.template);
      setSavedTemplate(data.template);
      setDefaultTemplate(data.defaultTemplate);
      setUpdatedAt(data.updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load template');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = template !== savedTemplate;

  async function onSave() {
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const { data } = await saveBotCodeTemplate(template);
      setTemplate(data.template);
      setSavedTemplate(data.template);
      setDefaultTemplate(data.defaultTemplate);
      setUpdatedAt(data.updatedAt);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template');
    } finally {
      setSaving(false);
    }
  }

  function onResetDefault() {
    setTemplate(defaultTemplate);
  }

  function onFormat() {
    setTemplate((current) => formatPythonCode(current));
  }

  return (
    <Flex
      direction="column"
      gap="3"
      height="100%"
      p="4"
      className="site-surface"
      style={{
        minHeight: 0,
      }}
    >
      <Flex justify="between" align="start" gap="3" wrap="wrap">
        <Box>
          <Text as="div" size="3" weight="medium">
            Bot template code
          </Text>
          <Text as="div" size="2" color="gray" mt="1">
            {PLACEHOLDER_HELP}
          </Text>
          {updatedAt && (
            <Text as="div" size="1" color="gray" mt="1">
              Last saved {new Date(updatedAt).toLocaleString()}
            </Text>
          )}
        </Box>
        <Flex gap="2" wrap="wrap">
          <Button
            type="button"
            size="2"
            variant="soft"
            color="gray"
            disabled={loading}
            onClick={onFormat}
          >
            Format code
          </Button>
          <Button
            type="button"
            size="2"
            variant="soft"
            color="gray"
            disabled={loading || !defaultTemplate}
            onClick={onResetDefault}
          >
            Reset to default
          </Button>
          <Button
            type="button"
            size="2"
            disabled={loading || saving || !dirty}
            onClick={onSave}
          >
            {saving ? 'Saving…' : 'Save template'}
          </Button>
        </Flex>
      </Flex>

      {error && (
        <Text size="2" color="red">
          {error}
        </Text>
      )}
      {savedNotice && (
        <Text size="2" color="green">
          Template saved. New bot tokens will use this code.
        </Text>
      )}

      {loading ? (
        <Text size="2" color="gray">
          Loading template…
        </Text>
      ) : (
        <Box flexGrow="1" minWidth="0">
          <LazyPythonCodeEditor
            value={template}
            onChange={setTemplate}
            aria-label="Bot template Python code"
          />
        </Box>
      )}
    </Flex>
  );
}
