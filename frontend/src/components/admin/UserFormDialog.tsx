'use client';

import { useEffect, useState } from 'react';
import { Button, Dialog, Flex, Select, Text, TextField } from '@radix-ui/themes';
import { BotAccessMultiCombobox } from '@/components/admin/BotAccessMultiCombobox';
import { createAdminUser, updateAdminUser } from '@/lib/api/admin/users';
import type { BotToken } from '@/lib/api/admin/botTokens';
import type { AuthUser, UserRole } from '@/lib/auth/types';

type Props = {
  open: boolean;
  mode: 'create' | 'edit';
  user: AuthUser | null;
  bots: BotToken[];
  botsLoading?: boolean;
  onClose: () => void;
  onSaved: (user: AuthUser, mode: 'create' | 'edit') => void;
};

const defaultCreateState = {
  email: '',
  name: '',
  password: '',
  role: 'admin' as UserRole,
  botTokenIds: [] as number[],
};

export function UserFormDialog({
  open,
  mode,
  user,
  bots,
  botsLoading,
  onClose,
  onSaved,
}: Props) {
  const [email, setEmail] = useState(defaultCreateState.email);
  const [name, setName] = useState(defaultCreateState.name);
  const [password, setPassword] = useState(defaultCreateState.password);
  const [role, setRole] = useState<UserRole>(defaultCreateState.role);
  const [botTokenIds, setBotTokenIds] = useState<number[]>(defaultCreateState.botTokenIds);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isEdit = mode === 'edit';
  const editable = !isEdit || (user !== null && user.role !== 'super_admin');

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (isEdit && user) {
      setEmail(user.email);
      setName(user.name);
      setPassword('');
      setRole(user.role === 'super_admin' ? 'user' : user.role);
      setBotTokenIds(user.botTokenIds ?? []);
    } else if (!isEdit) {
      setEmail(defaultCreateState.email);
      setName(defaultCreateState.name);
      setPassword(defaultCreateState.password);
      setRole(defaultCreateState.role);
      setBotTokenIds(defaultCreateState.botTokenIds);
    }
  }, [open, isEdit, user]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isEdit && (!user || user.role === 'super_admin')) return;

    setError(null);
    setPending(true);
    try {
      if (isEdit && user) {
        const { data } = await updateAdminUser(user.id, {
          email,
          name,
          role,
          ...(password ? { password } : {}),
          botTokenIds,
        });
        onSaved(data, 'edit');
      } else {
        const { data } = await createAdminUser({
          email,
          name,
          password,
          role,
          botTokenIds,
        });
        onSaved(data, 'create');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save user');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Content maxWidth="480px">
        <Dialog.Title>{isEdit ? 'Edit user' : 'Create user'}</Dialog.Title>
        <Dialog.Description size="2" mb="4">
          {isEdit
            ? 'Update account details and bot access.'
            : 'Add an account and assign which bots they can see.'}
        </Dialog.Description>

        {isEdit && user?.role === 'super_admin' ? (
          <Text size="2" color="gray">
            Super admin accounts cannot be edited here.
          </Text>
        ) : (
          <form onSubmit={onSubmit}>
            <Flex direction="column" gap="3">
              <Field label="Email">
                <TextField.Root
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@example.com"
                />
              </Field>
              <Field label="Name">
                <TextField.Root
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                />
              </Field>
              <Field label={isEdit ? 'New password' : 'Password'}>
                <TextField.Root
                  type="password"
                  required={!isEdit}
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEdit ? 'Leave blank to keep current' : 'Min. 8 characters'}
                />
              </Field>
              <Field label="Role">
                <Select.Root
                  value={role}
                  onValueChange={(v) => setRole(v as UserRole)}
                >
                  <Select.Trigger />
                  <Select.Content>
                    <Select.Item value="admin">Admin</Select.Item>
                    <Select.Item value="user">User</Select.Item>
                  </Select.Content>
                </Select.Root>
              </Field>

              <BotAccessMultiCombobox
                bots={bots}
                value={botTokenIds}
                onChange={setBotTokenIds}
                disabled={pending || !editable}
                loading={botsLoading}
              />

              {error && (
                <Text color="red" size="2" role="alert">
                  {error}
                </Text>
              )}

              <Flex gap="2" justify="end" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={pending || !editable}>
                  {pending ? 'Saving…' : isEdit ? 'Save' : 'Create'}
                </Button>
              </Flex>
            </Flex>
          </form>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label>
      <Text as="div" size="2" mb="1" weight="medium">
        {label}
      </Text>
      {children}
    </label>
  );
}
