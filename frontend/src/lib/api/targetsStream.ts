import { getAuthToken } from '@/lib/auth/token';
import type { TargetActivity } from '@/lib/api/targetActivities';
import type { BotTarget } from '@/lib/api/targets';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000/api';

export type TargetsStreamEvent =
  | { event: 'snapshot'; data: BotTarget[] }
  | { event: 'upsert'; data: BotTarget }
  | { event: 'delete'; data: { id: number } }
  | { event: 'activity'; data: TargetActivity };

const activityListeners = new Set<(activity: TargetActivity) => void>();
const targetChangeListeners = new Set<(ev: TargetsStreamEvent) => void>();

export function subscribeTargetActivityEvents(listener: (activity: TargetActivity) => void) {
  activityListeners.add(listener);
  return () => {
    activityListeners.delete(listener);
  };
}

export function subscribeTargetChangeEvents(listener: (ev: TargetsStreamEvent) => void) {
  targetChangeListeners.add(listener);
  return () => {
    targetChangeListeners.delete(listener);
  };
}

function emitActivityListeners(activity: TargetActivity) {
  for (const listener of activityListeners) listener(activity);
}

function emitTargetChangeListeners(ev: TargetsStreamEvent) {
  for (const listener of targetChangeListeners) listener(ev);
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const id = setTimeout(() => resolve(), ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(id);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

function parseSseChunk(chunk: string): TargetsStreamEvent | null {
  if (chunk.startsWith(':')) return null;
  const lines = chunk.split('\n');
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return null;
  try {
    const data = JSON.parse(dataLines.join('\n')) as unknown;
    if (event === 'snapshot' && Array.isArray(data)) {
      const parsed = { event: 'snapshot' as const, data: data as BotTarget[] };
      emitTargetChangeListeners(parsed);
      return parsed;
    }
    if (event === 'upsert' && data && typeof data === 'object') {
      const parsed = { event: 'upsert' as const, data: data as BotTarget };
      emitTargetChangeListeners(parsed);
      return parsed;
    }
    if (event === 'delete' && data && typeof data === 'object' && 'id' in data) {
      const parsed = {
        event: 'delete' as const,
        data: { id: Number((data as { id: unknown }).id) },
      };
      if (Number.isFinite(parsed.data.id)) {
        emitTargetChangeListeners(parsed);
        return parsed;
      }
    }
    if (event === 'activity' && data && typeof data === 'object') {
      const activity = data as TargetActivity;
      emitActivityListeners(activity);
      return { event: 'activity', data: activity };
    }
  } catch {
    return null;
  }
  return null;
}

async function readTargetsStreamOnce(
  onEvent: (ev: TargetsStreamEvent) => void,
  signal: AbortSignal
) {
  const token = getAuthToken();
  if (!token) throw new Error('Not authenticated');

  const res = await fetch(`${API_BASE}/targets/stream`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
    },
    signal,
    cache: 'no-store',
  });

  if (!res.ok || !res.body) {
    throw new Error(`Stream failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const parsed = parseSseChunk(chunk);
      if (parsed) onEvent(parsed);
      boundary = buffer.indexOf('\n\n');
    }
  }
}

/** SSE connection: initial snapshot + upsert patches (no REST polling). */
export async function connectTargetsStream(
  onEvent: (ev: TargetsStreamEvent) => void,
  signal: AbortSignal
): Promise<void> {
  const backoffMs = [1000, 2000, 5000, 10_000];
  let attempt = 0;

  while (!signal.aborted) {
    try {
      await readTargetsStreamOnce(onEvent, signal);
      attempt = 0;
      // A clean close used to reconnect immediately and hammer /targets/stream.
      if (!signal.aborted) await sleep(backoffMs[0], signal);
    } catch (err) {
      if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      const wait = backoffMs[Math.min(attempt, backoffMs.length - 1)];
      attempt += 1;
      await sleep(wait, signal);
    }
  }
}
