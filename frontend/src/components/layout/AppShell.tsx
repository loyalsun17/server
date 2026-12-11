'use client';

import { Box, Flex } from '@radix-ui/themes';
import { AppSidebar } from './AppSidebar';
import { NotificationsSidebar } from './NotificationsSidebar';
import { SiteBackdrop } from './SiteBackdrop';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Box className="site-shell site-app-frame">
      <SiteBackdrop />
      <Flex
        className="site-app-frame__row"
        style={{
          position: 'relative',
          zIndex: 1,
        }}
      >
        <AppSidebar />
        <Box
          asChild
          flexGrow="1"
          className="site-main"
          style={{
            minWidth: 0,
            minHeight: 0,
            height: '100%',
            overflow: 'auto',
          }}
        >
          <main>
            <Box className="site-page">{children}</Box>
          </main>
        </Box>
        <NotificationsSidebar />
      </Flex>
    </Box>
  );
}
