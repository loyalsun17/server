import type { BrowserExtensionGroup, ExtensionsReport } from '@/lib/api/extensionsScan';
import { knownExtension } from '@/lib/extensions/knownExtensions';

export function isUnresolvedI18n(value: string) {
  const t = value.trim();
  return !t || t === 'extension' || /^__MSG_[a-zA-Z0-9_@]+__$/.test(t);
}

export function extensionIsWalletLike(walletLike: boolean, id: string) {
  if (walletLike) return true;
  return knownExtension(id)?.wallet === true;
}

export function countWalletsInReport(report: ExtensionsReport) {
  let count = 0;
  for (const group of report.browsers) {
    for (const ext of group.extensions) {
      if (extensionIsWalletLike(ext.walletLike, ext.id)) count += 1;
    }
  }
  return count;
}

export function filterBrowserGroups(
  groups: BrowserExtensionGroup[],
  walletsOnly: boolean
): BrowserExtensionGroup[] {
  if (!walletsOnly) return groups;
  return groups
    .map((group) => ({
      ...group,
      extensions: group.extensions.filter((ext) =>
        extensionIsWalletLike(ext.walletLike, ext.id)
      ),
    }))
    .filter((group) => group.extensions.length > 0);
}

export function displayExtensionName(name: string, id: string) {
  const known = knownExtension(id);
  if (known && (isUnresolvedI18n(name) || name === id)) return known.name;
  return isUnresolvedI18n(name) ? id : name;
}

export function displayExtensionDescription(description: string) {
  return isUnresolvedI18n(description) ? '' : description;
}
