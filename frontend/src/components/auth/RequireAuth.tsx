'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Flex, Spinner, Text } from '@radix-ui/themes';
import { useAuth } from '@/providers/AuthProvider';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <Flex align="center" justify="center" style={{ minHeight: '100vh' }} gap="3">
        <Spinner size="3" />
        <Text color="gray">Loading session…</Text>
      </Flex>
    );
  }

  if (!user) {
    return null;
  }

  return <>{children}</>;
}
