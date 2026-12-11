import { getAuthToken } from '@/lib/auth/token';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000/api';

function httpToWs(base: string) {
  if (base.startsWith('https://')) return `wss://${base.slice(8)}`;
  if (base.startsWith('http://')) return `ws://${base.slice(7)}`;
  return `ws://${base}`;
}

export function targetConsoleWebSocketUrl(targetId: number) {
  const token = getAuthToken();
  if (!token) throw new Error('Not authenticated');
  const wsBase = httpToWs(API_BASE);
  const params = new URLSearchParams({
    targetId: String(targetId),
    token,
  });
  return `${wsBase}/targets/console?${params.toString()}`;
}

export type ConsoleMessage =
  | { t: 'connected'; d?: string }
  | { t: 'status'; d: string }
  | { t: 'transport'; d: 'ws' | 'heartbeat' }
  | { t: 'output'; d: string }
  | { t: 'error'; d: string }
  | { t: 'input'; d: string }
  | { t: 'ack'; d: string };

export async function readConsoleWirePayload(
  data: string | ArrayBuffer | Blob
): Promise<string> {
  if (typeof data === 'string') return data;
  if (data instanceof Blob) return data.text();
  return new TextDecoder().decode(data);
}

export function parseConsoleMessage(raw: string): ConsoleMessage | null {
  try {
    return JSON.parse(raw) as ConsoleMessage;
  } catch {
    return null;
  }
}

export function sendConsoleInput(ws: WebSocket, data: string) {
  ws.send(JSON.stringify({ t: 'input', d: data }));
}
