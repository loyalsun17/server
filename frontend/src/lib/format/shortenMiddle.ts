/** Middle ellipsis when `text` exceeds `maxLen` (keeps start + end). */
export function shortenMiddle(text: string, maxLen: number): string {
  if (maxLen < 4 || text.length <= maxLen) return text;
  const budget = maxLen - 1;
  const head = Math.ceil(budget * 0.55);
  const tail = budget - head;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}
