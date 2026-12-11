'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PersonIcon, PlusIcon } from '@radix-ui/react-icons';
import { Box, Button, Flex, Text } from '@radix-ui/themes';
import { PageIcon } from '@/components/ui/PageIcon';
import { PageHeader } from '@/components/layout/PageHeader';
import { UserFormDialog } from '@/components/admin/UserFormDialog';
import { UserTable } from '@/components/admin/UserTable';
import { listBotTokens, type BotToken } from '@/lib/api/admin/botTokens';
import { listAdminUsers } from '@/lib/api/admin/users';
import type { AuthUser } from '@/lib/auth/types';

type FormState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; user: AuthUser };

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [bots, setBots] = useState<BotToken[]>([]);
  const [botsLoading, setBotsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState>({ open: false });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, botsRes] = await Promise.all([listAdminUsers(), listBotTokens()]);
      setUsers(usersRes.data);
      setBots(botsRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
      setBotsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const botNameById = useMemo(
    () => new Map(bots.map((b) => [b.id, b.botName])),
    [bots]
  );

  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => a.id - b.id),
    [users]
  );

  function openCreate() {
    setForm({ open: true, mode: 'create' });
  }

  function openEdit(user: AuthUser) {
    setForm({ open: true, mode: 'edit', user });
  }

  function closeForm() {
    setForm({ open: false });
  }

  function handleSaved(user: AuthUser, mode: 'create' | 'edit') {
    if (mode === 'create') {
      setUsers((prev) => [...prev, user]);
    } else {
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
    }
  }

  return (
    <Box px="6" py="6">
      <Flex direction="column" gap="5">
        <Flex justify="between" align="start" gap="4" wrap="wrap">
          <PageHeader
            title="Users"
            description="Super admin only. Create, edit, and delete admins and users. Assign live bot access to admins."
            icon={
              <PageIcon tone="blue" size="lg">
                <PersonIcon />
              </PageIcon>
            }
          />
          <Button onClick={openCreate}>
            <PlusIcon />
            Add user
          </Button>
        </Flex>

        {loading && <Text color="gray">Loading…</Text>}
        {error && (
          <Text color="red" size="2">
            {error}
          </Text>
        )}
        {!loading && !error && (
          <UserTable
            users={sortedUsers}
            botNameById={botNameById}
            onChange={setUsers}
            onEdit={openEdit}
          />
        )}
      </Flex>

      <UserFormDialog
        open={form.open}
        mode={form.open ? form.mode : 'create'}
        user={form.open && form.mode === 'edit' ? form.user : null}
        bots={bots}
        botsLoading={botsLoading}
        onClose={closeForm}
        onSaved={handleSaved}
      />
    </Box>
  );
}
