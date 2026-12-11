'use client';

import { ActivityLogIcon } from '@radix-ui/react-icons';
import { Box, Flex, Heading } from '@radix-ui/themes';
import { TargetActivitySidebar } from '@/components/layout/TargetActivitySidebar';
import { PageIcon } from '@/components/ui/PageIcon';
import { RIGHT_SIDEBAR_WIDTH } from '@/components/layout/sidebarSizes';

export function NotificationsSidebar() {
  return (
    <Box
      asChild
      className="site-panel site-app-sidebar"
      display={{ initial: 'none', xl: 'block' }}
      style={{
        width: RIGHT_SIDEBAR_WIDTH,
        flexShrink: 0,
        borderLeft: '1px solid var(--gray-a4)',
      }}
    >
      <aside aria-label="Notifications">
        <Flex direction="column" height="100%" px="5" py="4" gap="4" style={{ minHeight: 0 }}>
          <Flex className="icon-title-row" gap="2">
            <PageIcon tone="blue" size="sm">
              <ActivityLogIcon />
            </PageIcon>
            <Heading size="3">Activity</Heading>
          </Flex>
          <TargetActivitySidebar />
        </Flex>
      </aside>
    </Box>
  );
}
