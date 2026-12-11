import { getAuthToken } from '@/lib/auth/token';
import { ApiError, apiFetch } from '../client';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000/api';

export type BotToken = {
  id: number;
  botName: string;
  tokenHint: string;
  hasBotCode: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BotTokenCreated = BotToken & {
  token: string;
  botCode: string;
  botCodeFilename: string;
};

export function listBotTokens() {
  return apiFetch<{ data: BotToken[] }>('/admin/bot-tokens');
}

export function createBotToken(botName: string) {
  return apiFetch<{ data: BotTokenCreated }>('/admin/bot-tokens', {
    method: 'POST',
    body: JSON.stringify({ botName }),
  });
}

export function updateBotToken(id: number, botName: string) {
  return apiFetch<{ data: BotToken }>(`/admin/bot-tokens/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ botName }),
  });
}

export function deleteBotToken(id: number) {
  return apiFetch<void>(`/admin/bot-tokens/${id}`, { method: 'DELETE' });
}

function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename="([^"]+)"/i.exec(header);
  return match?.[1] ?? null;
}

export async function downloadBotTokenCode(id: number, fallbackFilename: string) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE}/admin/bot-tokens/${id}/code`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });

  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    const message =
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof (body as { error: unknown }).error === 'string'
        ? (body as { error: string }).error
        : res.statusText;
    throw new ApiError(message, res.status, body);
  }

  const blob = await res.blob();
  const filename =
    filenameFromContentDisposition(res.headers.get('Content-Disposition')) ??
    fallbackFilename;
  return { blob, filename };
}

export async function fetchBotTokenCodeText(id: number, fallbackFilename: string) {
  const { blob, filename } = await downloadBotTokenCode(id, fallbackFilename);
  const text = await blob.text();
  return { text, filename };
}
