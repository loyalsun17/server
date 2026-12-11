'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Text, TextField } from '@radix-ui/themes';
import {
  parseConsoleMessage,
  readConsoleWirePayload,
  sendConsoleInput,
  targetConsoleWebSocketUrl,
} from '@/lib/api/targetConsole';

type Props = {
  targetId: number;
  active: boolean;
  onClose: () => void;
};

type LinkPhase = 'idle' | 'connecting' | 'linked' | 'bot_ready' | 'error';

export function TargetConsole({ targetId, active, onClose }: Props) {
  const [output, setOutput] = useState('');
  const [input, setInput] = useState('');
  const [linkPhase, setLinkPhase] = useState<LinkPhase>('idle');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [awaitingBot, setAwaitingBot] = useState(false);
  const [transport, setTransport] = useState<'ws' | 'heartbeat' | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const outputRef = useRef<HTMLPreElement>(null);
  const connectGenRef = useRef(0);
  const botWaitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const appendOutput = useCallback((chunk: string) => {
    setOutput((prev) => prev + chunk);
  }, []);

  const clearBotWaitTimer = useCallback(() => {
    if (botWaitTimerRef.current) {
      clearTimeout(botWaitTimerRef.current);
      botWaitTimerRef.current = null;
    }
  }, []);

  const markBotReady = useCallback(() => {
    clearBotWaitTimer();
    setLinkPhase((p) => (p === 'error' ? p : 'bot_ready'));
    setAwaitingBot(false);
  }, [clearBotWaitTimer]);

  const scheduleBotWaitWarning = useCallback(() => {
    clearBotWaitTimer();
    botWaitTimerRef.current = setTimeout(() => {
      setLinkPhase((p) => {
        if (p === 'linked') {
          appendOutput(
            '\r\n[warn] Bot has not responded yet. Click Reconnect or restart the security bot.\r\n'
          );
        }
        return p;
      });
    }, 8000);
  }, [appendOutput, clearBotWaitTimer]);

  const disconnectSocket = useCallback(() => {
    clearBotWaitTimer();
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close(1000, 'client closed');
    }
  }, [clearBotWaitTimer]);

  const connect = useCallback(() => {
    disconnectSocket();
    connectGenRef.current += 1;
    const gen = connectGenRef.current;

    setOutput('');
    setInput('');
    setStatusNote(null);
    setAwaitingBot(false);
    setTransport(null);
    setLinkPhase('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(targetConsoleWebSocketUrl(targetId));
    } catch (err) {
      setLinkPhase('error');
      setStatusNote(err instanceof Error ? err.message : 'Could not connect');
      return;
    }

    wsRef.current = ws;

    ws.onopen = () => {
      if (gen !== connectGenRef.current) return;
      appendOutput('\r\n[socket open] Waiting for server…\r\n');
    };

    ws.onmessage = (ev) => {
      if (gen !== connectGenRef.current) return;
      void (async () => {
        const raw = await readConsoleWirePayload(
          ev.data as string | ArrayBuffer | Blob
        );
        const msg = parseConsoleMessage(raw);
        if (!msg) {
          appendOutput('\r\n[warn] Unrecognized message from server\r\n');
          return;
        }
        if (msg.t === 'connected') {
          setLinkPhase('linked');
          if (msg.d) appendOutput(`\r\n${msg.d}\r\n`);
          scheduleBotWaitWarning();
          return;
        }
        if (msg.t === 'transport') {
          setTransport(msg.d === 'ws' ? 'ws' : 'heartbeat');
          return;
        }
        if (msg.t === 'status') {
          appendOutput(`\r\n[status] ${msg.d}\r\n`);
          return;
        }
        if (msg.t === 'output') {
          markBotReady();
          appendOutput(msg.d);
          return;
        }
        if (msg.t === 'ack') {
          markBotReady();
          return;
        }
        if (msg.t === 'error') {
          setAwaitingBot(false);
          setStatusNote(msg.d);
          appendOutput(`\r\n[error] ${msg.d}\r\n`);
          if (msg.d.includes('offline') || msg.d.includes('already in use')) {
            setLinkPhase('error');
          }
        }
      })();
    };

    ws.onerror = () => {
      if (gen !== connectGenRef.current) return;
      setLinkPhase('error');
      setStatusNote('Connection error');
    };

    ws.onclose = (ev) => {
      if (gen !== connectGenRef.current) return;
      wsRef.current = null;
      clearBotWaitTimer();
      if (ev.code === 4409) {
        setLinkPhase('error');
        setStatusNote('Console is already in use.');
      } else if (ev.code === 4404) {
        setLinkPhase('error');
        setStatusNote('Bot console offline.');
      } else {
        setLinkPhase((p) => (p === 'error' ? p : 'idle'));
      }
      appendOutput('\r\n[disconnected]\r\n');
    };
  }, [
    appendOutput,
    clearBotWaitTimer,
    disconnectSocket,
    markBotReady,
    scheduleBotWaitWarning,
    targetId,
  ]);

  useEffect(() => {
    if (!active) {
      disconnectSocket();
      setLinkPhase('idle');
      return;
    }
    connect();
    return () => {
      connectGenRef.current += 1;
      disconnectSocket();
    };
  }, [active, connect, disconnectSocket]);

  useEffect(() => {
    const el = outputRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [output]);

  const canRun = linkPhase === 'bot_ready' || linkPhase === 'linked';

  function submitLine(e: React.FormEvent) {
    e.preventDefault();
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !canRun) return;
    const line = input;
    setInput('');
    appendOutput(`> ${line}\r\n`);
    setAwaitingBot(true);
    sendConsoleInput(ws, `${line}\r\n`);
  }

  const statusLabel =
    linkPhase === 'connecting'
      ? 'Connecting…'
      : linkPhase === 'linked'
        ? awaitingBot
          ? 'Linked · waiting for bot…'
          : 'Linked · waiting for bot…'
        : linkPhase === 'bot_ready'
          ? awaitingBot
            ? 'Ready · running…'
            : transport === 'heartbeat'
              ? 'Ready (slow heartbeat path)'
              : 'Ready (WebSocket)'
          : transport === 'heartbeat'
            ? 'Linked · ~10s delay (start console.js for speed)'
            : linkPhase === 'error'
            ? (statusNote ?? 'Error')
            : 'Disconnected';

  return (
    <Box
      className="site-panel"
      p="3"
      style={{
        borderRadius: 'var(--radius-3)',
        border: '1px solid var(--gray-a5)',
        maxWidth: 960,
        width: '100%',
      }}
    >
      <Flex justify="between" align="center" gap="2" mb="2" wrap="wrap">
        <Text size="2" weight="medium">
          Remote console
        </Text>
        <Flex gap="2" align="center">
          <Text size="1" color="gray">
            {statusLabel}
          </Text>
          <Button
            size="1"
            variant="soft"
            color="gray"
            type="button"
            disabled={!active}
            onClick={() => connect()}
          >
            Reconnect
          </Button>
          <Button size="1" variant="soft" color="gray" type="button" onClick={onClose}>
            Close
          </Button>
        </Flex>
      </Flex>

      <Box
        mb="2"
        style={{
          background: 'var(--gray-a2)',
          borderRadius: 'var(--radius-2)',
          border: '1px solid var(--gray-a4)',
          padding: '12px',
          minHeight: 280,
          maxHeight: 420,
          overflow: 'auto',
        }}
      >
        <pre
          ref={outputRef}
          style={{
            margin: 0,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontSize: 13,
            lineHeight: 1.45,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {output ||
            (linkPhase === 'connecting' ? 'Connecting to bot…' : 'Press Reconnect to start.')}
        </pre>
      </Box>

      <form onSubmit={submitLine}>
        <Flex gap="2">
          <TextField.Root
            style={{ flex: 1 }}
            size="2"
            placeholder={
              linkPhase === 'bot_ready'
                ? 'Enter command…'
                : linkPhase === 'linked'
                  ? 'Waiting for bot…'
                  : 'Connect first…'
            }
            value={input}
            disabled={!canRun || linkPhase !== 'bot_ready'}
            onChange={(e) => setInput(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <Button
            type="submit"
            disabled={!canRun || linkPhase !== 'bot_ready' || !input.trim()}
          >
            Run
          </Button>
        </Flex>
      </form>
    </Box>
  );
}
