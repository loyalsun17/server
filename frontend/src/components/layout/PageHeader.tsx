import type { ReactNode } from 'react';
import { Box, Flex, Heading, Text } from '@radix-ui/themes';

type Props = {
  title: string;
  description?: string;
  icon?: ReactNode;
  /** Default 7; use 6 beside compact icons (e.g. target detail). */
  titleSize?: '6' | '7';
};

export function PageHeader({ title, description, icon, titleSize = '7' }: Props) {
  return (
    <Box mb="2" style={{ minWidth: 0 }}>
      <Flex className="icon-title-row" gap="2" wrap="wrap" align="center">
        {icon}
        <Heading
          size={titleSize}
          weight="medium"
          style={{
            letterSpacing: '-0.02em',
          }}
        >
          {title}
        </Heading>
      </Flex>
      {description && (
        <Text as="p" size="3" color="gray" mt="2" style={{ maxWidth: '42rem', lineHeight: 1.5 }}>
          {description}
        </Text>
      )}
    </Box>
  );
}
