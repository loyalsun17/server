import { GearIcon } from '@radix-ui/react-icons';
import { Box } from '@radix-ui/themes';
import { PageHeader } from '@/components/layout/PageHeader';
import { AccountSettings } from '@/components/settings/AccountSettings';
import { PageIcon } from '@/components/ui/PageIcon';

export default function SettingsPage() {
  return (
    <Box px="6" py="6">
      <Box mb="5">
        <PageHeader
          title="Settings"
          description="Password, two-factor auth, Telegram delivery, and which events you get notified about."
          icon={
            <PageIcon tone="gray" size="lg">
              <GearIcon />
            </PageIcon>
          }
        />
      </Box>
      <AccountSettings />
    </Box>
  );
}
