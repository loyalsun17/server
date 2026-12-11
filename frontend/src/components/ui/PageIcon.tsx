import type { ReactNode } from 'react';

type Tone = 'accent' | 'green' | 'blue' | 'orange' | 'gray' | 'red';

const toneColor: Record<Tone, string> = {
  accent: 'var(--accent-11)',
  green: 'var(--green-11)',
  blue: 'var(--blue-11)',
  orange: 'var(--orange-11)',
  gray: 'var(--gray-11)',
  red: 'var(--red-11)',
};

/** Pixel size matched to adjacent Radix text scale */
const SIZE_PX = {
  sm: 16,
  md: 20,
  lg: 24,
} as const;

type Props = {
  children: ReactNode;
  tone?: Tone;
  size?: keyof typeof SIZE_PX;
};

export function PageIcon({ children, tone = 'accent', size = 'md' }: Props) {
  const px = SIZE_PX[size];

  return (
    <span
      className="inline-icon"
      style={{
        color: toneColor[tone],
        width: px,
        height: px,
      }}
      aria-hidden
    >
      {children}
    </span>
  );
}
