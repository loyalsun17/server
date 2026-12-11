'use client';

import dynamic from 'next/dynamic';
import { Box, Text } from '@radix-ui/themes';
import { PYTHON_CODE_EDITOR_HEIGHT } from '@/components/live-bots/pythonCodeEditorConfig';

const PythonCodeEditor = dynamic(
  () =>
    import('@/components/live-bots/PythonCodeEditor').then((m) => m.PythonCodeEditor),
  {
    ssr: false,
    loading: () => (
      <Box
        p="4"
        style={{
          height: PYTHON_CODE_EDITOR_HEIGHT,
          border: '1px solid var(--gray-a5)',
          borderRadius: 'var(--radius-2)',
          background: 'var(--gray-a2)',
        }}
      >
        <Text size="2" color="gray">
          Loading editor…
        </Text>
      </Box>
    ),
  }
);

export { PythonCodeEditor as LazyPythonCodeEditor };
