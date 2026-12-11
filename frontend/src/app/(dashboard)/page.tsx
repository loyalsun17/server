import { ServerStatusDashboard } from '@/components/server/ServerStatusDashboard';
import { SystemMetricsProvider } from '@/providers/SystemMetricsProvider';

export default function Home() {
  return (
    <SystemMetricsProvider>
      <ServerStatusDashboard />
    </SystemMetricsProvider>
  );
}
