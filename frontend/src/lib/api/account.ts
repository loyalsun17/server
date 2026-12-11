import type { ThemeAppearance } from '@/lib/auth/types';
import { apiFetch } from './client';

export type NotificationKinds = {
  new: boolean;
  online: boolean;
  offline: boolean;
};

export type AccountSecurity = {
  twoFactorEnabled: boolean;
  telegramConfigured: boolean;
  telegramTokenSaved: boolean;
  telegramChatId: string | null;
  telegramNotifyUsername: string | null;
  notificationKinds: NotificationKinds;
};

export type TwoFactorSetup = {
  otpauthUrl: string;
  qrDataUrl: string;
  secret: string;
};

export function fetchAccountSecurity() {
  return apiFetch<{ data: AccountSecurity }>('/account/security');
}

export function changeAccountPassword(input: {
  currentPassword: string;
  newPassword: string;
}) {
  return apiFetch<{ data: { ok: true } }>('/account/password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function setupAccountTwoFactor() {
  return apiFetch<{ data: TwoFactorSetup }>('/account/2fa/setup', { method: 'POST' });
}

export function confirmAccountTwoFactor(code: string) {
  return apiFetch<{ data: { ok: true } }>('/account/2fa/confirm', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export function disableAccountTwoFactor(input: { password: string; code: string }) {
  return apiFetch<{ data: { ok: true } }>('/account/2fa/disable', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function saveTelegramSettings(input: {
  botToken?: string;
  chatId: string;
  notifyUsername?: string | null;
}) {
  return apiFetch<{ data: AccountSecurity & { telegramTokenHint?: string } }>(
    '/account/telegram',
    {
      method: 'PUT',
      body: JSON.stringify(input),
    }
  );
}

export function clearTelegramSettings() {
  return apiFetch<{ data: { ok: true } }>('/account/telegram', { method: 'DELETE' });
}

export function saveNotificationPreferences(input: Partial<NotificationKinds>) {
  return apiFetch<{ data: NotificationKinds }>('/account/notifications', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function saveThemeAppearance(appearance: ThemeAppearance) {
  return apiFetch<{ data: { appearance: ThemeAppearance } }>('/account/appearance', {
    method: 'PUT',
    body: JSON.stringify({ appearance }),
  });
}
