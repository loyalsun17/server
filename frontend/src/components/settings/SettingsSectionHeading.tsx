import type { ReactNode } from 'react';
import { Flex, Heading } from '@radix-ui/themes';
import { PageIcon } from '@/components/ui/PageIcon';

type Props = {
  title: string;
  icon: ReactNode;
  tone?: 'accent' | 'green' | 'blue' | 'orange' | 'gray' | 'red';
  trailing?: ReactNode;
};

export function SettingsSectionHeading({ title, icon, tone = 'accent', trailing }: Props) {
  return (
    <Flex align="center" justify="between" gap="2" wrap="wrap">
      <Flex className="icon-title-row" gap="2">
        <PageIcon tone={tone} size="sm">
          {icon}
        </PageIcon>
        <Heading size="4">{title}</Heading>
      </Flex>
      {trailing}
    </Flex>
  );
}
