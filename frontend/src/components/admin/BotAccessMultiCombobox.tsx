'use client';

import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Flex,
  Popover,
  ScrollArea,
  Text,
  TextField,
} from '@radix-ui/themes';
import { ChevronDownIcon } from '@radix-ui/react-icons';
import type { BotToken } from '@/lib/api/admin/botTokens';

type Props = {
  bots: BotToken[];
  value: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
  loading?: boolean;
};

function selectionLabel(value: number[], bots: BotToken[]) {
  if (value.length === 0) return 'Select bots…';
  const names = value
    .map((id) => bots.find((b) => b.id === id)?.botName)
    .filter(Boolean) as string[];
  if (names.length <= 2) return names.join(', ');
  return `${names.length} bots selected`;
}

export function BotAccessMultiCombobox({
  bots,
  value,
  onChange,
  disabled,
  loading,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bots;
    return bots.filter((b) => b.botName.toLowerCase().includes(q));
  }, [bots, query]);

  function toggle(id: number, checked: boolean) {
    if (checked) {
      onChange([...new Set([...value, id])].sort((a, b) => a - b));
    } else {
      onChange(value.filter((v) => v !== id));
    }
  }

  const empty = !loading && bots.length === 0;

  return (
    <Box>
      <Text as="div" size="2" mb="1" weight="medium">
        Bot access
      </Text>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger>
          <Button
            type="button"
            variant="surface"
            color="gray"
            disabled={disabled || loading || empty}
            style={{
              width: '100%',
              justifyContent: 'space-between',
              fontWeight: 400,
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {loading ? 'Loading bots…' : empty ? 'No bots available' : selectionLabel(value, bots)}
            </span>
            <ChevronDownIcon />
          </Button>
        </Popover.Trigger>
        <Popover.Content width="360px" align="start">
          <Flex direction="column" gap="2">
            <TextField.Root
              placeholder="Search bots…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              size="2"
            />
            <ScrollArea type="auto" scrollbars="vertical" style={{ maxHeight: 220 }}>
              <Flex direction="column" gap="2" py="1">
                {filtered.length === 0 ? (
                  <Box px="1">
                    <Text size="2" color="gray">
                      No matches.
                    </Text>
                  </Box>
                ) : (
                  filtered.map((bot) => (
                    <Box asChild key={bot.id} px="1">
                    <Text as="label" size="2">
                      <Flex gap="2" align="center">
                        <Checkbox
                          checked={value.includes(bot.id)}
                          onCheckedChange={(checked) =>
                            toggle(bot.id, checked === true)
                          }
                        />
                        <Text size="2">{bot.botName}</Text>
                      </Flex>
                    </Text>
                    </Box>
                  ))
                )}
              </Flex>
            </ScrollArea>
          </Flex>
        </Popover.Content>
      </Popover.Root>
      <Text as="div" size="1" color="gray" mt="1">
        Live bot tokens this admin can use.
      </Text>
    </Box>
  );
}
