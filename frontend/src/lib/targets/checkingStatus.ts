export const CHECKING_STATUS_VALUES = [
  'not_set',
  'pending',
  'in_progress',
  'review',
  'completed',
  'on_hold',
  'blocked',
] as const;

export type TargetCheckingStatus = (typeof CHECKING_STATUS_VALUES)[number];

export const CHECKING_STATUS_OPTIONS: {
  value: TargetCheckingStatus;
  label: string;
}[] = [
  { value: 'not_set', label: 'Not set' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'review', label: 'Under review' },
  { value: 'completed', label: 'Completed' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'blocked', label: 'Blocked' },
];

export function normalizeCheckingStatus(value: string | null | undefined): TargetCheckingStatus {
  if (value && CHECKING_STATUS_VALUES.includes(value as TargetCheckingStatus)) {
    return value as TargetCheckingStatus;
  }
  return 'not_set';
}

export function checkingStatusLabel(value: string | null | undefined): string {
  const key = normalizeCheckingStatus(value);
  return CHECKING_STATUS_OPTIONS.find((o) => o.value === key)?.label ?? 'Not set';
}

export function checkingStatusBadgeColor(
  value: string | null | undefined
): 'gray' | 'blue' | 'amber' | 'green' | 'orange' | 'red' {
  switch (normalizeCheckingStatus(value)) {
    case 'pending':
      return 'blue';
    case 'in_progress':
      return 'amber';
    case 'review':
      return 'orange';
    case 'completed':
      return 'green';
    case 'on_hold':
      return 'gray';
    case 'blocked':
      return 'red';
    default:
      return 'gray';
  }
}
