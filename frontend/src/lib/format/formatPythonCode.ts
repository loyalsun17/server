/**
 * Light Python cleanup for the bot template editor (browser-safe).
 * Trims lines, normalizes newlines, and collapses excessive blank lines.
 */
export function formatPythonCode(source: string): string {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').map((line) => line.trimEnd());

  const out: string[] = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      blankRun += 1;
      if (blankRun <= 2) out.push('');
      continue;
    }
    blankRun = 0;
    out.push(line.replace(/\t/g, '    '));
  }

  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }

  return `${out.join('\n')}\n`;
}
