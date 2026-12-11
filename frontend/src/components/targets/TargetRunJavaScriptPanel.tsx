'use client';

import { useState } from 'react';
import { Card, Flex, Heading, Text, TextArea, Button } from '@radix-ui/themes';
import { runTargetJavaScript } from '@/lib/api/targetRunJavaScript';
import { formatRemoteScriptReport } from '@/lib/targets/formatRemoteScriptReport';

type Props = {
  targetId: number;
  online: boolean;
};

const DEFAULT_CODE = `// Runs on the target via bot.js (Node.js)
const os = require('os');
console.log('hostname:', os.hostname());
return { pid: process.pid, cwd: process.cwd() };
`;

export function TargetRunJavaScriptPanel({ targetId, online }: Props) {
  const [code, setCode] = useState(DEFAULT_CODE);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setError(null);
    setOutput(null);
    try {
      const { data } = await runTargetJavaScript(targetId, code);
      setOutput(formatRemoteScriptReport(data.report));
      if (data.report.error?.message) {
        setError(data.report.error.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed');
    } finally {
      setRunning(false);
    }
  }

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Flex direction="column" gap="1">
          <Heading size="4">Run any javascript code</Heading>
          <Text size="2" color="gray">
            Code executes on the target machine in Node.js (same as scan scripts). Requires bot.js
            online. Use <Text as="span" weight="medium">console.log</Text> for output;{' '}
            <Text as="span" weight="medium">return</Text> sets the return value shown below.
          </Text>
        </Flex>

        <TextArea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={14}
          resize="vertical"
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontSize: 13,
          }}
          spellCheck={false}
        />

        <Flex gap="2" align="center" wrap="wrap">
          <Button
            type="button"
            onClick={() => void run()}
            disabled={!online || running || !code.trim()}
          >
            {running ? 'Running on target…' : 'Run on target'}
          </Button>
          {!online ? (
            <Text size="2" color="gray">
              Target offline — bot.js must be heartbeating.
            </Text>
          ) : null}
        </Flex>

        {error ? (
          <Text size="2" color="red">
            {error}
          </Text>
        ) : null}

        {output ? (
          <Flex direction="column" gap="1">
            <Text size="2" weight="medium">
              Result
            </Text>
            <pre
              style={{
                margin: 0,
                padding: 12,
                borderRadius: 'var(--radius-2)',
                border: '1px solid var(--gray-a4)',
                background: 'var(--gray-a2)',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: 13,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: 360,
                overflow: 'auto',
              }}
            >
              {output}
            </pre>
          </Flex>
        ) : null}
      </Flex>
    </Card>
  );
}
