import type { AdhocJsReport } from '@/lib/api/targetRunJavaScript';

function formatReturnValue(report: AdhocJsReport): string {
  const rv = report.returnValue;
  if (rv.type === 'undefined') return 'undefined';
  if (rv.type === 'bigint') return rv.value;
  if (rv.type === 'string') return rv.value;
  try {
    return JSON.stringify(rv.value, null, 2);
  } catch {
    return String(rv.value);
  }
}

export function formatRemoteScriptReport(report: AdhocJsReport): string {
  const parts: string[] = [];
  if (report.logs?.length) {
    parts.push('--- console ---');
    for (const line of report.logs) {
      parts.push(`[${line.level}] ${line.text}`);
    }
  }
  parts.push('--- module.exports / return ---');
  parts.push(formatReturnValue(report));
  if (report.error) {
    parts.push('--- error ---');
    parts.push(report.error.message);
    if (report.error.stack) parts.push(report.error.stack);
  }
  return parts.join('\n');
}
