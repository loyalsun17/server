import { Badge } from '@radix-ui/themes';
import { formatRoleLabel } from '@/lib/auth/roleDisplay';
import type { UserRole } from '@/lib/auth/types';

const roleBadgeProps: Record<
  UserRole,
  { color: 'iris' | 'blue' | 'gray'; variant: 'soft' | 'outline' }
> = {
  super_admin: { color: 'iris', variant: 'outline' },
  admin: { color: 'blue', variant: 'soft' },
  user: { color: 'gray', variant: 'soft' },
};

export function RoleBadge({ role }: { role: UserRole }) {
  const { color, variant } = roleBadgeProps[role];
  const isSuperAdmin = role === 'super_admin';

  return (
    <Badge
      color={color}
      variant={variant}
      radius="full"
      size="1"
      style={
        isSuperAdmin
          ? {
              letterSpacing: '0.02em',
              fontWeight: 500,
            }
          : undefined
      }
    >
      {formatRoleLabel(role)}
    </Badge>
  );
}
