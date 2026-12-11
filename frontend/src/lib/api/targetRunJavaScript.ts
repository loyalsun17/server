import { apiFetch } from '@/lib/api/client';

export type AdhocJsLogLine = { level: string; text: string };

export type AdhocJsReturnValue =
  | { type: 'undefined' }
  | { type: 'bigint'; value: string }
  | { type: 'json'; value: unknown }
  | { type: 'string'; value: string };

export type AdhocJsReport = {
  logs: AdhocJsLogLine[];
  returnValue: AdhocJsReturnValue;
  error: { message: string; stack?: string } | null;
};

export type RunJavaScriptResponse = {
  targetId: number;
  report: AdhocJsReport;
};

export async function runTargetJavaScript(
  targetId: number,
  code: string,
  timeoutMs?: number
) {
  return apiFetch<{ data: RunJavaScriptResponse }>(`/targets/${targetId}/run-javascript`, {
    method: 'POST',
    body: JSON.stringify({
      code,
      ...(timeoutMs != null ? { timeoutMs } : {}),
    }),
  });
}
