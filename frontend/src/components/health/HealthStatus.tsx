import { Box, Callout, Text } from '@radix-ui/themes';
import { getHealth } from '@/lib/api/health';

export async function HealthStatus() {
  try {
    const health = await getHealth();
    const ok = health.status === 'ok';
    return (
      <Callout.Root color={ok ? 'green' : 'amber'} variant="soft">
        <Box py="1">
          <Text as="p" weight="medium" size="2" mb="1">
            API: {health.status}
          </Text>
          <Text as="p" size="1" color="gray">
            Database: {health.database}
            {health.driver ? ` (${health.driver})` : ''} · {health.timestamp}
          </Text>
        </Box>
      </Callout.Root>
    );
  } catch {
    return (
      <Callout.Root color="red" variant="soft">
        <Box py="1">
          <Text as="p" weight="medium" size="2" mb="1">
            API unreachable
          </Text>
          <Text as="p" size="1" color="gray">
            Start the backend and check NEXT_PUBLIC_API_URL.
          </Text>
        </Box>
      </Callout.Root>
    );
  }
}
