'use client';

import { useState } from 'react';
import {
  AlertDialog,
  Button,
  Flex,
  IconButton,
  Table,
  Text,
} from '@radix-ui/themes';
import { Pencil1Icon, TrashIcon } from '@radix-ui/react-icons';
import { RoleBadge } from '@/components/auth/RoleBadge';
import { deleteAdminUser } from '@/lib/api/admin/users';
import type { AuthUser } from '@/lib/auth/types';
import { useAuth } from '@/providers/AuthProvider';

type Props = {
  users: AuthUser[];
  botNameById: Map<number, string>;
  onChange: (users: AuthUser[]) => void;
  onEdit: (user: AuthUser) => void;
};

export function UserTable({ users, botNameById, onChange, onEdit }: Props) {
  const { user: sessionUser } = useAuth();
  const [deleteUser, setDeleteUser] = useState<AuthUser | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!deleteUser) return;
    setDeletePending(true);
    setError(null);
    try {
      await deleteAdminUser(deleteUser.id);
      onChange(users.filter((u) => u.id !== deleteUser.id));
      setDeleteUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setDeletePending(false);
    }
  }

  function botAccessLabel(user: AuthUser) {
    if (user.role === 'super_admin') return 'All bots';
    const ids = user.botTokenIds ?? [];
    if (ids.length === 0) return 'None';
    return ids.map((id) => botNameById.get(id) ?? `#${id}`).join(', ');
  }

  if (users.length === 0) {
    return (
      <Text color="gray" size="2">
        No users yet. Add one to get started.
      </Text>
    );
  }

  return (
    <>
      {error && (
        <Text color="red" size="2" mb="2">
          {error}
        </Text>
      )}
      <Table.Root variant="surface">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell>Name</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Email</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Role</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Bot access</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Created</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell width="88px" />
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {users.map((user) => {
            const canModify = user.role !== 'super_admin';
            return (
              <Table.Row key={user.id}>
                <Table.Cell>
                  <Text weight="medium">{user.name}</Text>
                </Table.Cell>
                <Table.Cell>{user.email}</Table.Cell>
                <Table.Cell>
                  <RoleBadge role={user.role} />
                </Table.Cell>
                <Table.Cell>
                  <Text size="2" color="gray">
                    {botAccessLabel(user)}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Text size="2" color="gray">
                    {new Date(user.createdAt).toLocaleString()}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  {canModify ? (
                    <Flex gap="1">
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="gray"
                        aria-label={`Edit ${user.name}`}
                        onClick={() => onEdit(user)}
                      >
                        <Pencil1Icon />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="red"
                        aria-label={`Delete ${user.name}`}
                        disabled={sessionUser?.id === user.id}
                        onClick={() => setDeleteUser(user)}
                      >
                        <TrashIcon />
                      </IconButton>
                    </Flex>
                  ) : (
                    <Text size="1" color="gray">
                      —
                    </Text>
                  )}
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table.Root>

      <AlertDialog.Root open={!!deleteUser} onOpenChange={(open) => !open && setDeleteUser(null)}>
        <AlertDialog.Content maxWidth="440px">
          <AlertDialog.Title>Delete user</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Delete <strong>{deleteUser?.name}</strong>? This cannot be undone.
          </AlertDialog.Description>
          <Flex gap="2" justify="end" mt="4">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" disabled={deletePending} onClick={confirmDelete}>
                {deletePending ? 'Deleting…' : 'Delete'}
              </Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </>
  );
}
