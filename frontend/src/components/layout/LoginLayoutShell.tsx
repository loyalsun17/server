'use client';

import { Box, Flex } from '@radix-ui/themes';
import { SiteBackdrop } from '@/components/layout/SiteBackdrop';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export function LoginLayoutShell({ children }: { children: React.ReactNode }) {
  return (
    <Flex
      direction="column"
      align="center"
      justify="center"
      px="4"
      py="8"
      className="site-shell"
      style={{ minHeight: '100vh' }}
    >
      <SiteBackdrop />
      <Box style={{ position: 'absolute', top: '1rem', right: '1rem', zIndex: 2 }}>
        <ThemeToggle />
      </Box>
      <Box style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 420 }}>{children}</Box>
    </Flex>
  );
}
