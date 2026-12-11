import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { TargetsProvider } from '@/providers/TargetsProvider';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <TargetsProvider>
        <AppShell>{children}</AppShell>
      </TargetsProvider>
    </RequireAuth>
  );
}
