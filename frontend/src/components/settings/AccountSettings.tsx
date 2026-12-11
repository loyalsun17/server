'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellIcon, LockClosedIcon, MobileIcon, PaperPlaneIcon } from '@radix-ui/react-icons';
import {
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Flex,
  Grid,
  Separator,
  Text,
  TextField,
} from '@radix-ui/themes';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import {
  changeAccountPassword,
  clearTelegramSettings,
  confirmAccountTwoFactor,
  disableAccountTwoFactor,
  fetchAccountSecurity,
  saveNotificationPreferences,
  saveTelegramSettings,
  setupAccountTwoFactor,
  type AccountSecurity,
  type NotificationKinds,
  type TwoFactorSetup,
} from '@/lib/api/account';
import { useAuth } from '@/providers/AuthProvider';

const FORM_STYLE = { width: '100%' } as const;
const CODE_FIELD_STYLE = { maxWidth: '10rem', width: '100%' } as const;

export function AccountSettings() {
  const { refresh } = useAuth();
  const [security, setSecurity] = useState<AccountSecurity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await fetchAccountSecurity();
      setSecurity(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  if (loading && !security) {
    return (
      <Text size="2" color="gray">
        Loading account settings…
      </Text>
    );
  }

  return (
    <Flex direction="column" gap="4">
      {error && (
        <Text size="2" color="red">
          {error}
        </Text>
      )}

      <Grid columns={{ initial: '1', md: '2' }} gap="4" width="100%">
        <PasswordSection onSuccess={reload} />
        <TwoFactorSection
          security={security}
          onChanged={async () => {
            await reload();
            await refresh();
          }}
        />
        <TelegramSection security={security} onChanged={reload} />
        <NotificationSection security={security} onChanged={reload} />
      </Grid>
    </Flex>
  );
}

function PasswordSection({ onSuccess }: { onSuccess: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (newPassword !== confirmPassword) {
      setMessage('New passwords do not match');
      return;
    }
    setPending(true);
    try {
      await changeAccountPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password updated.');
      onSuccess();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not change password');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card size="3" variant="surface" className="site-panel" style={{ height: '100%' }}>
      <Flex direction="column" gap="3" height="100%">
        <SettingsSectionHeading
          title="Password"
          tone="gray"
          icon={<LockClosedIcon />}
        />
        <form onSubmit={onSubmit}>
          <Flex direction="column" gap="3" style={FORM_STYLE}>
            <label>
              <Text as="div" size="2" mb="1" weight="medium">
                Current password
              </Text>
              <TextField.Root
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </label>
            <label>
              <Text as="div" size="2" mb="1" weight="medium">
                New password
              </Text>
              <TextField.Root
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <label>
              <Text as="div" size="2" mb="1" weight="medium">
                Confirm new password
              </Text>
              <TextField.Root
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
            {message && (
              <Text size="2" color={message.includes('updated') ? 'green' : 'red'}>
                {message}
              </Text>
            )}
            <Box>
              <Button type="submit" disabled={pending} style={{ width: 'auto' }}>
                {pending ? 'Saving…' : 'Update password'}
              </Button>
            </Box>
          </Flex>
        </form>
      </Flex>
    </Card>
  );
}

function TwoFactorSection({
  security,
  onChanged,
}: {
  security: AccountSecurity | null;
  onChanged: () => Promise<void>;
}) {
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [confirmCode, setConfirmCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const enabled = security?.twoFactorEnabled ?? false;

  async function startSetup() {
    setMessage(null);
    setPending(true);
    try {
      const { data } = await setupAccountTwoFactor();
      setSetup(data);
      setConfirmCode('');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setPending(false);
    }
  }

  async function confirmSetup(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setPending(true);
    try {
      await confirmAccountTwoFactor(confirmCode);
      setSetup(null);
      setMessage('Two-factor authentication is enabled.');
      await onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Invalid code');
    } finally {
      setPending(false);
    }
  }

  async function disable(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setPending(true);
    try {
      await disableAccountTwoFactor({ password: disablePassword, code: disableCode });
      setDisablePassword('');
      setDisableCode('');
      setMessage('Two-factor authentication disabled.');
      await onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not disable 2FA');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card size="3" variant="surface" className="site-panel" style={{ height: '100%' }}>
      <Flex direction="column" gap="3" height="100%">
        <SettingsSectionHeading
          title="Two-factor authentication"
          tone="green"
          icon={<MobileIcon />}
          trailing={
            <Badge color={enabled ? 'green' : 'gray'} variant="soft">
              {enabled ? 'On' : 'Off'}
            </Badge>
          }
        />
        <Text size="2" color="gray">
          Use an authenticator app (Google Authenticator, Authy, etc.) for an extra sign-in step.
        </Text>

        {!enabled && !setup && (
          <Box>
            <Button
              type="button"
              onClick={startSetup}
              disabled={pending}
              style={{ width: 'auto' }}
            >
              {pending ? 'Preparing…' : 'Set up authenticator'}
            </Button>
          </Box>
        )}

        {setup && (
          <form onSubmit={confirmSetup}>
            <Flex direction="column" gap="3" style={FORM_STYLE}>
              <Text size="2" weight="medium">
                Scan this QR code, then enter the 6-digit code to confirm.
              </Text>
              <Box
                style={{
                  alignSelf: 'flex-start',
                  padding: 8,
                  background: 'white',
                  borderRadius: 8,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={setup.qrDataUrl} alt="Authenticator QR code" width={180} height={180} />
              </Box>
              <Text size="1" color="gray" style={{ wordBreak: 'break-all' }}>
                Manual key: {setup.secret}
              </Text>
              <TextField.Root
                placeholder="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={CODE_FIELD_STYLE}
              />
              <Flex gap="2" wrap="wrap">
                <Button
                  type="submit"
                  disabled={pending || confirmCode.length < 6}
                  style={{ width: 'auto' }}
                >
                  Enable 2FA
                </Button>
                <Button
                  type="button"
                  variant="soft"
                  color="gray"
                  onClick={() => setSetup(null)}
                  disabled={pending}
                  style={{ width: 'auto' }}
                >
                  Cancel
                </Button>
              </Flex>
            </Flex>
          </form>
        )}

        {enabled && (
          <form onSubmit={disable}>
            <Flex direction="column" gap="3" style={FORM_STYLE}>
              <Separator size="4" my="1" />
              <Text size="2" weight="medium">
                Disable two-factor
              </Text>
              <TextField.Root
                type="password"
                placeholder="Account password"
                required
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
              />
              <TextField.Root
                placeholder="Authenticator code"
                inputMode="numeric"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={CODE_FIELD_STYLE}
              />
              <Box>
                <Button
                  type="submit"
                  variant="soft"
                  color="red"
                  disabled={pending}
                  style={{ width: 'auto' }}
                >
                  Disable 2FA
                </Button>
              </Box>
            </Flex>
          </form>
        )}

        {message && (
          <Text size="2" color={message.includes('enabled') || message.includes('disabled') ? 'green' : 'red'}>
            {message}
          </Text>
        )}
      </Flex>
    </Card>
  );
}

const NOTIFICATION_DEFAULTS: NotificationKinds = {
  new: true,
  online: true,
  offline: true,
};

const NOTIFICATION_OPTIONS: {
  key: keyof NotificationKinds;
  label: string;
  description: string;
}[] = [
  {
    key: 'new',
    label: 'New targets',
    description: 'First time a bot registers a machine.',
  },
  {
    key: 'online',
    label: 'Target online',
    description: 'Target comes back after being offline.',
  },
  {
    key: 'offline',
    label: 'Target offline',
    description: 'Marked offline after ~45 seconds without a heartbeat.',
  },
];

function NotificationSection({
  security,
  onChanged,
}: {
  security: AccountSecurity | null;
  onChanged: () => void;
}) {
  const saved = security?.notificationKinds ?? NOTIFICATION_DEFAULTS;
  const [draft, setDraft] = useState<NotificationKinds>(saved);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setDraft(security?.notificationKinds ?? NOTIFICATION_DEFAULTS);
  }, [security]);

  const dirty =
    draft.new !== saved.new ||
    draft.online !== saved.online ||
    draft.offline !== saved.offline;

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setPending(true);
    try {
      await saveNotificationPreferences(draft);
      setMessage('Notification preferences saved.');
      onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setPending(false);
    }
  }

  function onResetDefault() {
    setMessage(null);
    setDraft({ ...NOTIFICATION_DEFAULTS });
  }

  const anyOn = draft.new || draft.online || draft.offline;

  return (
    <Card size="3" variant="surface" className="site-panel" style={{ height: '100%' }}>
      <Flex direction="column" gap="3" height="100%">
        <SettingsSectionHeading
          title="Notification types"
          tone="orange"
          icon={<BellIcon />}
          trailing={
            <Badge color={anyOn ? 'green' : 'gray'} variant="soft">
              {anyOn ? 'Some on' : 'All off'}
            </Badge>
          }
        />
        <Text size="2" color="gray">
          Choose which target events are sent to Telegram (when Telegram is configured).
        </Text>
        <form onSubmit={onSave}>
          <Flex direction="column" gap="3">
            {NOTIFICATION_OPTIONS.map((opt) => (
              <Text as="label" key={opt.key} size="2">
                <Flex gap="3" align="start">
                  <Checkbox
                    checked={draft[opt.key]}
                    disabled={pending}
                    onCheckedChange={(v) =>
                      setDraft((prev) => ({ ...prev, [opt.key]: v === true }))
                    }
                    mt="1"
                  />
                  <Flex direction="column" gap="1">
                    <Text weight="medium">{opt.label}</Text>
                    <Text size="1" color="gray">
                      {opt.description}
                    </Text>
                  </Flex>
                </Flex>
              </Text>
            ))}
            {message && (
              <Text size="2" color={message.includes('saved') ? 'green' : 'red'}>
                {message}
              </Text>
            )}
            <Flex gap="2" wrap="wrap">
              <Button type="submit" disabled={pending || !dirty} style={{ width: 'auto' }}>
                {pending ? 'Saving…' : 'Save'}
              </Button>
              <Button
                type="button"
                variant="soft"
                color="gray"
                disabled={pending}
                onClick={onResetDefault}
                style={{ width: 'auto' }}
              >
                Reset default
              </Button>
            </Flex>
          </Flex>
        </form>
      </Flex>
    </Card>
  );
}

function TelegramSection({
  security,
  onChanged,
}: {
  security: AccountSecurity | null;
  onChanged: () => void;
}) {
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [notifyUsername, setNotifyUsername] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setChatId(security?.telegramChatId ?? '');
    setNotifyUsername(security?.telegramNotifyUsername ?? '');
    setBotToken('');
  }, [security?.telegramChatId, security?.telegramTokenSaved, security?.telegramNotifyUsername]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setPending(true);
    try {
      await saveTelegramSettings({
        chatId,
        notifyUsername: notifyUsername.trim() ? notifyUsername.trim() : '',
        ...(botToken.trim() ? { botToken: botToken.trim() } : {}),
      });
      setBotToken('');
      setMessage('Telegram settings saved. Check your chat for a test message.');
      onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setPending(false);
    }
  }

  async function onClear() {
    setMessage(null);
    setPending(true);
    try {
      await clearTelegramSettings();
      setBotToken('');
      setChatId('');
      setNotifyUsername('');
      setMessage('Telegram notifications cleared.');
      onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not clear');
    } finally {
      setPending(false);
    }
  }

  const configured = security?.telegramConfigured ?? false;

  return (
    <Card size="3" variant="surface" className="site-panel" style={{ height: '100%' }}>
      <Flex direction="column" gap="3" height="100%">
        <SettingsSectionHeading
          title="Telegram notifications"
          tone="blue"
          icon={<PaperPlaneIcon />}
          trailing={
            <Badge color={configured ? 'green' : 'gray'} variant="soft">
              {configured ? 'Active' : 'Off'}
            </Badge>
          }
        />

        <form onSubmit={onSave}>
          <Flex direction="column" gap="3" style={FORM_STYLE}>
            <label>
              <Text as="div" size="2" mb="1" weight="medium">
                Bot token
              </Text>
              <TextField.Root
                type="password"
                autoComplete="off"
                placeholder={
                  security?.telegramTokenSaved
                    ? 'Saved — enter only to replace'
                    : '123456:ABC… from BotFather'
                }
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                required={!security?.telegramTokenSaved}
              />
            </label>
            <label>
              <Text as="div" size="2" mb="1" weight="medium">
                Chat ID
              </Text>
              <TextField.Root
                inputMode="numeric"
                placeholder="e.g. 123456789"
                required
                value={chatId}
                onChange={(e) => setChatId(e.target.value.trim())}
              />
            </label>
            <label>
              <Text as="div" size="2" mb="1" weight="medium">
                Notify username
              </Text>
              <TextField.Root
                placeholder="Optional — new targets only"
                value={notifyUsername}
                onChange={(e) =>
                  setNotifyUsername(e.target.value.replace(/^@/, '').replace(/\s/g, ''))
                }
              />
            </label>
            {message && (
              <Text
                size="2"
                color={
                  message.includes('saved') || message.includes('cleared') ? 'green' : 'red'
                }
              >
                {message}
              </Text>
            )}
            <Flex gap="2" wrap="wrap">
              <Button type="submit" disabled={pending} style={{ width: 'auto' }}>
                {pending ? 'Saving…' : 'Save'}
              </Button>
              {configured && (
                <Button
                  type="button"
                  variant="soft"
                  color="red"
                  disabled={pending}
                  onClick={onClear}
                  style={{ width: 'auto' }}
                >
                  Clear
                </Button>
              )}
            </Flex>
          </Flex>
        </form>
      </Flex>
    </Card>
  );
}
