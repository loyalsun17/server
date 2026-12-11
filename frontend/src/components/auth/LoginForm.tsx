'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Card, Flex, Heading, Text, TextField } from '@radix-ui/themes';
import { useAuth } from '@/providers/AuthProvider';
import { LoginLogo } from '@/components/brand/LoginLogo';

export function LoginForm() {
  const { login, completeTwoFactorLogin } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorToken, setTwoFactorToken] = useState<string | null>(null);
  const [twoFactorUser, setTwoFactorUser] = useState<{ email: string; name: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmitPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await login(email, password);
      if (result.requiresTwoFactor) {
        setTwoFactorToken(result.twoFactorToken);
        setTwoFactorUser({ email: result.user.email, name: result.user.name });
        setPassword('');
        return;
      }
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setPending(false);
    }
  }

  async function onSubmitTwoFactor(e: React.FormEvent) {
    e.preventDefault();
    if (!twoFactorToken) return;
    setError(null);
    setPending(true);
    try {
      await completeTwoFactorLogin(twoFactorToken, totpCode);
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setPending(false);
    }
  }

  function backToPassword() {
    setTwoFactorToken(null);
    setTwoFactorUser(null);
    setTotpCode('');
    setError(null);
  }

  return (
    <Card
      size="4"
      variant="surface"
      className="site-panel"
      style={{
        width: '100%',
        boxShadow: 'var(--shadow-4)',
        border: '1px solid var(--gray-a5)',
      }}
    >
      <Flex direction="column" gap="4">
        <LoginLogo />

        {twoFactorToken ? (
          <form onSubmit={onSubmitTwoFactor}>
            <Flex direction="column" gap="3">
              <Heading size="4">Two-factor authentication</Heading>
              <Text size="2" color="gray">
                Enter the code from your authenticator app
                {twoFactorUser ? ` for ${twoFactorUser.email}` : ''}.
              </Text>
              <TextField.Root
                placeholder="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              {error && (
                <Text color="red" size="2" role="alert">
                  {error}
                </Text>
              )}
              <Button type="submit" disabled={pending || totpCode.length < 6} style={{ width: '100%' }}>
                {pending ? 'Verifying…' : 'Verify and sign in'}
              </Button>
              <Button type="button" variant="soft" color="gray" onClick={backToPassword}>
                Back
              </Button>
            </Flex>
          </form>
        ) : (
          <form onSubmit={onSubmitPassword}>
            <Flex direction="column" gap="3">
              <label>
                <Text as="div" size="2" mb="1" weight="medium">
                  Email
                </Text>
                <TextField.Root
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>

              <label>
                <Text as="div" size="2" mb="1" weight="medium">
                  Password
                </Text>
                <TextField.Root
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </label>

              {error && (
                <Text color="red" size="2" role="alert">
                  {error}
                </Text>
              )}

              <Button type="submit" disabled={pending} style={{ width: '100%' }}>
                {pending ? 'Signing in…' : 'Sign in'}
              </Button>
            </Flex>
          </form>
        )}
      </Flex>
    </Card>
  );
}
