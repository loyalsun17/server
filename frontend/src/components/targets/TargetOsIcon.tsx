'use client';

import { faApple, faLinux, faWindows } from '@fortawesome/free-brands-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { DesktopIcon } from '@radix-ui/react-icons';
import { Tooltip } from '@radix-ui/themes';

import { normalizeTargetOs, type TargetOsKind } from '@/lib/targets/osType';
import { useThemeAppearance } from '@/providers/ThemeAppearanceProvider';

export type { TargetOsKind };
export { normalizeTargetOs };

const labels: Record<TargetOsKind, string> = {
  windows: 'Windows',
  linux: 'Linux',
  mac: 'macOS',
  other: 'Unknown OS',
};

/** Offline / muted (list when target not connected) */
const OFFLINE_COLOR = 'var(--gray-8)';

/** Match adjacent UI text (table size-2 ≈ 14px cap, page title row ≈ 18px cap) */
const SIZE_PX = {
  list: 12,
  header: 16,
} as const;

export type TargetOsIconSize = keyof typeof SIZE_PX;

/** Brand-forward icon colors when online (or on detail header) */
function onlineBrandColor(kind: TargetOsKind, theme: 'light' | 'dark'): string {
  switch (kind) {
    case 'windows':
      return '#0078D4';
    case 'linux':
      return '#E95420';
    case 'mac':
      return theme === 'dark' ? '#F5F5F7' : '#1D1D1F';
    default:
      return 'var(--gray-11)';
  }
}

function Glyph({ kind, px }: { kind: TargetOsKind; px: number }) {
  const iconStyle = { fontSize: px, width: px, height: px, display: 'block' as const };
  switch (kind) {
    case 'windows':
      return <FontAwesomeIcon icon={faWindows} style={iconStyle} />;
    case 'mac':
      return <FontAwesomeIcon icon={faApple} style={iconStyle} />;
    case 'linux':
      return <FontAwesomeIcon icon={faLinux} style={iconStyle} />;
    default:
      return <DesktopIcon width={px} height={px} color="currentColor" />;
  }
}

type Props = {
  osType: string | null | undefined;
  online?: boolean;
  /** Targets list: brand color when online, gray when offline. */
  showPresence?: boolean;
  size?: TargetOsIconSize;
};

export function TargetOsIcon({
  osType,
  online,
  showPresence = false,
  size = 'list',
}: Props) {
  const { appearance } = useThemeAppearance();
  const kind = normalizeTargetOs(osType);
  const px = SIZE_PX[size];

  const presenceKnown = showPresence && online !== undefined;
  const fg =
    presenceKnown && !online
      ? OFFLINE_COLOR
      : onlineBrandColor(kind, appearance);

  const presenceLabel = presenceKnown ? (online ? 'Online' : 'Offline') : null;
  const tooltip = presenceLabel ? `${labels[kind]} · ${presenceLabel}` : labels[kind];

  return (
    <Tooltip content={tooltip}>
      <span
        className="inline-icon target-os-icon"
        style={{
          width: px,
          height: px,
          color: fg,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 0,
          flexShrink: 0,
        }}
        aria-label={tooltip}
      >
        <Glyph kind={kind} px={px} />
      </span>
    </Tooltip>
  );
}
