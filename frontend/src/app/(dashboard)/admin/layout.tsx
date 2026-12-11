'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Flex, Spinner, Text } from '@radix-ui/themes';
import { useAuth } from '@/providers/AuthProvider';
import { isAdmin } from '@/lib/auth/types';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    if (!isAdmin(user)) {
      router.replace('/');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <Flex align="center" justify="center" py="9" gap="3">
        <Spinner size="3" />
        <Text color="gray">Loading session…</Text>
      </Flex>
    );
  }

  if (!user || !isAdmin(user)) {
    return null;
  }

  return <Box>{children}</Box>;
}
