'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertDialog,
  Box,
  Button,
  Dialog,
  Flex,
  IconButton,
  Spinner,
  Table,
  Text,
  TextField,
} from '@radix-ui/themes';
import {
  CodeIcon,
  CopyIcon,
  DownloadIcon,
  EyeOpenIcon,
  Pencil1Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageIcon } from '@/components/ui/PageIcon';
import {
  createBotToken,
  deleteBotToken,
  downloadBotTokenCode,
  fetchBotTokenCodeText,
  listBotTokens,
  updateBotToken,
  type BotToken,
} from '@/lib/api/admin/botTokens';
import { downloadBlobFile, downloadTextFile } from '@/lib/download';
import { BotTemplateEditor } from '@/components/live-bots/BotTemplateEditor';
import { LazyPythonCodeEditor } from '@/components/live-bots/LazyPythonCodeEditor';

function botCodeFallbackFilename(botName: string) {
  const slug = botName.replace(/[^a-z0-9]+/gi, '_').toLowerCase().replace(/^_|_$/g, '');
  return `${slug || 'live_bot'}_live_bot.py`;
}

type CodeViewState = {
  botName: string;
  filename: string;
  content: string | null;
  loading: boolean;
};

function TokenCopyRow({
  value,
  copied,
  onCopy,
}: {
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <Box
      style={{
        border: '1px solid var(--gray-a6)',
        borderRadius: 'var(--radius-2)',
        background: 'var(--gray-a2)',
      }}
    >
      <Flex align="center" gap="2" p="2" pl="3">
        <Text
          size="2"
          style={{
            flex: 1,
            fontFamily: 'var(--font-mono)',
            wordBreak: 'break-all',
            lineHeight: 1.4,
          }}
        >
          {value}
        </Text>
        <IconButton
          size="2"
          variant="soft"
          type="button"
          aria-label={copied ? 'Token copied' : 'Copy token'}
          onClick={onCopy}
        >
          <CopyIcon />
        </IconButton>
      </Flex>
    </Box>
  );
}

export function BotTokenManager() {
  const [tokens, setTokens] = useState<BotToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [createdBotCode, setCreatedBotCode] = useState<string | null>(null);
  const [createdBotCodeFilename, setCreatedBotCodeFilename] = useState<string | null>(
    null
  );
  const [createdBotName, setCreatedBotName] = useState('');
  const [tokenCopied, setTokenCopied] = useState(false);
  const [createPending, setCreatePending] = useState(false);
  const [codeDownloadPending, setCodeDownloadPending] = useState<number | null>(null);
  const [codeView, setCodeView] = useState<CodeViewState | null>(null);

  const [editToken, setEditToken] = useState<BotToken | null>(null);
  const [editName, setEditName] = useState('');
  const [editPending, setEditPending] = useState(false);

  const [deleteToken, setDeleteToken] = useState<BotToken | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await listBotTokens();
      setTokens(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bot tokens');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreatePending(true);
    setError(null);
    try {
      const name = createName.trim();
      const { data } = await createBotToken(name);
      setTokens((prev) => [...prev, data]);
      setCreatedToken(data.token);
      setCreatedBotCode(data.botCode);
      setCreatedBotCodeFilename(data.botCodeFilename);
      setCreatedBotName(data.botName);
      setTokenCopied(false);
      setCreateName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create token');
    } finally {
      setCreatePending(false);
    }
  }

  function closeCreateDialog() {
    setCreateOpen(false);
    setCreateName('');
    setCreatedToken(null);
    setCreatedBotCode(null);
    setCreatedBotCodeFilename(null);
    setCreatedBotName('');
    setTokenCopied(false);
  }

  async function copyTokenValue(value: string) {
    await navigator.clipboard.writeText(value);
    setTokenCopied(true);
    window.setTimeout(() => setTokenCopied(false), 2000);
  }

  function downloadCodeFile(filename: string, content: string) {
    downloadTextFile(filename, content, 'text/x-python;charset=utf-8');
  }

  async function onDownloadCode(token: BotToken) {
    setCodeDownloadPending(token.id);
    setError(null);
    try {
      const fallback = botCodeFallbackFilename(token.botName);
      const { blob, filename } = await downloadBotTokenCode(token.id, fallback);
      await downloadBlobFile(filename, blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download bot code');
    } finally {
      setCodeDownloadPending(null);
    }
  }

  function closeCodeView() {
    setCodeView(null);
  }

  async function openCodeViewForToken(token: BotToken) {
    setCodeView({
      botName: token.botName,
      filename: botCodeFallbackFilename(token.botName),
      content: null,
      loading: true,
    });
    setError(null);
    try {
      const { text, filename } = await fetchBotTokenCodeText(
        token.id,
        botCodeFallbackFilename(token.botName)
      );
      setCodeView({
        botName: token.botName,
        filename,
        content: text,
        loading: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bot code');
      setCodeView(null);
    }
  }

  function openCodeViewLocal(botName: string, filename: string, content: string) {
    setCodeView({ botName, filename, content, loading: false });
  }

  async function onEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editToken) return;
    setEditPending(true);
    setError(null);
    try {
      const { data } = await updateBotToken(editToken.id, editName.trim());
      setTokens((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      setEditToken(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update token');
    } finally {
      setEditPending(false);
    }
  }

  async function confirmDelete() {
    if (!deleteToken) return;
    setDeletePending(true);
    setError(null);
    try {
      await deleteBotToken(deleteToken.id);
      setTokens((prev) => prev.filter((t) => t.id !== deleteToken.id));
      setDeleteToken(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete token');
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5">
        <Flex justify="between" align="start" gap="4" wrap="wrap">
          <PageHeader
            title="Live Bots"
            description="Manage API tokens for live bot integrations. Super admin only."
            icon={
              <PageIcon tone="accent" size="lg">
                <CodeIcon />
              </PageIcon>
            }
          />
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon />
            Add bot token
          </Button>
        </Flex>

        {error && (
          <Text size="2" color="red">
            {error}
          </Text>
        )}

        <Flex direction="column" gap="5" width="100%">
          <Box minWidth="0" width="100%">
            <Text as="div" size="2" weight="medium" mb="3">
              Bot tokens
            </Text>
            {loading ? (
              <Text size="2" color="gray">
                Loading…
              </Text>
            ) : tokens.length === 0 ? (
              <Text size="2" color="gray">
                No bot tokens yet. Add one to get started.
              </Text>
            ) : (
              <Table.Root variant="surface">
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeaderCell>Bot name</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Token</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Code</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Updated</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell width="88px" />
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {tokens.map((token) => (
                    <Table.Row key={token.id}>
                      <Table.Cell>
                        <Text weight="medium">{token.botName}</Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Text size="2" color="gray" style={{ fontFamily: 'var(--font-mono)' }}>
                          {token.tokenHint}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        {token.hasBotCode ? (
                          <Flex gap="2" wrap="wrap">
                            <Button
                              size="1"
                              variant="soft"
                              onClick={() => openCodeViewForToken(token)}
                            >
                              <EyeOpenIcon />
                              View
                            </Button>
                            <Button
                              size="1"
                              variant="soft"
                              disabled={codeDownloadPending === token.id}
                              onClick={() => onDownloadCode(token)}
                            >
                              <DownloadIcon />
                              {codeDownloadPending === token.id ? 'Downloading…' : 'Download'}
                            </Button>
                          </Flex>
                        ) : (
                          <Text size="2" color="gray">
                            —
                          </Text>
                        )}
                      </Table.Cell>
                      <Table.Cell>
                        <Text size="2" color="gray">
                          {new Date(token.updatedAt).toLocaleString()}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Flex gap="1">
                          <IconButton
                            size="1"
                            variant="ghost"
                            color="gray"
                            aria-label={`Edit ${token.botName}`}
                            onClick={() => {
                              setEditToken(token);
                              setEditName(token.botName);
                            }}
                          >
                            <Pencil1Icon />
                          </IconButton>
                          <IconButton
                            size="1"
                            variant="ghost"
                            color="red"
                            aria-label={`Delete ${token.botName}`}
                            onClick={() => setDeleteToken(token)}
                          >
                            <TrashIcon />
                          </IconButton>
                        </Flex>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            )}
          </Box>

          <Flex justify="end" width="100%">
            <Box minWidth="0" width="100%">
              <BotTemplateEditor />
            </Box>
          </Flex>
        </Flex>
      </Flex>

      <Dialog.Root open={createOpen} onOpenChange={(open) => !open && closeCreateDialog()}>
        <Dialog.Content maxWidth="440px">
          <Dialog.Title>Add bot token</Dialog.Title>
          <Dialog.Description size="2" mb="4">
            {createdToken
              ? 'Copy this token now. It will not be shown again.'
              : 'Create a new API token for a live bot.'}
          </Dialog.Description>

          {createdToken ? (
            <Flex direction="column" gap="3">
              <Box>
                <Text as="div" size="2" mb="1" weight="medium">
                  API token
                </Text>
                <TokenCopyRow
                  value={createdToken}
                  copied={tokenCopied}
                  onCopy={() => copyTokenValue(createdToken)}
                />
                {tokenCopied && (
                  <Text size="1" color="green" mt="1">
                    Token copied to clipboard
                  </Text>
                )}
              </Box>
              <Flex gap="2" wrap="wrap" justify="end">
                {createdBotCode && createdBotCodeFilename && (
                  <>
                    <Button
                      variant="soft"
                      type="button"
                      onClick={() =>
                        openCodeViewLocal(
                          createdBotName,
                          createdBotCodeFilename,
                          createdBotCode
                        )
                      }
                    >
                      <EyeOpenIcon />
                      View code
                    </Button>
                    <Button
                      variant="soft"
                      type="button"
                      onClick={() =>
                        downloadCodeFile(createdBotCodeFilename, createdBotCode)
                      }
                    >
                      <DownloadIcon />
                      Download code
                    </Button>
                  </>
                )}
                <Button type="button" onClick={closeCreateDialog}>
                  Done
                </Button>
              </Flex>
            </Flex>
          ) : (
            <form onSubmit={onCreate}>
              <Flex direction="column" gap="3">
                <label>
                  <Text as="div" size="2" mb="1" weight="medium">
                    Bot name
                  </Text>
                  <TextField.Root
                    required
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="Production scraper"
                  />
                </label>
                <Flex gap="2" justify="end" mt="2">
                  <Dialog.Close>
                    <Button type="button" variant="soft" color="gray">
                      Cancel
                    </Button>
                  </Dialog.Close>
                  <Button type="submit" disabled={createPending}>
                    {createPending ? 'Creating…' : 'Create'}
                  </Button>
                </Flex>
              </Flex>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root open={!!editToken} onOpenChange={(open) => !open && setEditToken(null)}>
        <Dialog.Content maxWidth="440px">
          <Dialog.Title>Edit bot token</Dialog.Title>
          <Dialog.Description size="2" mb="4">
            Update the bot name. The API token value cannot be changed.
          </Dialog.Description>
          <form onSubmit={onEdit}>
            <Flex direction="column" gap="3">
              <label>
                <Text as="div" size="2" mb="1" weight="medium">
                  Bot name
                </Text>
                <TextField.Root
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </label>
              <Flex gap="2" justify="end" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={editPending}>
                  {editPending ? 'Saving…' : 'Save'}
                </Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root open={!!codeView} onOpenChange={(open) => !open && closeCodeView()}>
        <Dialog.Content maxWidth="720px" style={{ maxHeight: '85vh' }}>
          <Dialog.Title>Bot code</Dialog.Title>
          <Dialog.Description size="2" mb="3">
            {codeView?.filename
              ? `${codeView.botName} · ${codeView.filename}`
              : 'Starter script for this live bot.'}
          </Dialog.Description>
          {codeView?.loading ? (
            <Flex align="center" justify="center" py="8" gap="2">
              <Spinner size="2" />
              <Text size="2" color="gray">
                Loading code…
              </Text>
            </Flex>
          ) : codeView?.content ? (
            <LazyPythonCodeEditor
              value={codeView.content}
              readOnly
              aria-label="Generated bot code preview"
            />
          ) : null}
          <Flex gap="2" justify="end" mt="4">
            {codeView?.content && codeView.filename && (
              <Button
                variant="soft"
                type="button"
                onClick={() => downloadCodeFile(codeView.filename, codeView.content!)}
              >
                <DownloadIcon />
                Download
              </Button>
            )}
            <Dialog.Close>
              <Button type="button">Close</Button>
            </Dialog.Close>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root open={!!deleteToken} onOpenChange={(open) => !open && setDeleteToken(null)}>
        <AlertDialog.Content maxWidth="440px">
          <AlertDialog.Title>Delete bot token</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Delete token for <strong>{deleteToken?.botName}</strong>? This cannot be undone.
          </AlertDialog.Description>
          <Flex gap="2" justify="end" mt="4">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" disabled={deletePending} onClick={confirmDelete}>
                {deletePending ? 'Deleting…' : 'Delete'}
              </Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </Box>
  );
}
