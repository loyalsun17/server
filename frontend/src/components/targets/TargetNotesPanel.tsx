'use client';

import { useState } from 'react';
import { Card, Flex, Heading, Text, TextArea, Button } from '@radix-ui/themes';
import { updateTargetNotes } from '@/lib/api/targets';

type Props = {
  targetId: number;
  initialNotes?: string | null;
  initialNotesUpdatedAt?: string | null;
};

export function TargetNotesPanel({
  targetId,
  initialNotes = '',
  initialNotesUpdatedAt = null,
}: Props) {
  const [draft, setDraft] = useState(() => initialNotes ?? '');
  const [savedDraft, setSavedDraft] = useState(() => initialNotes ?? '');
  const [notesUpdatedAt, setNotesUpdatedAt] = useState<string | null>(initialNotesUpdatedAt);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const dirty = draft !== savedDraft;

  async function save() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const { data } = await updateTargetNotes(targetId, draft);
      const text = data.notes ?? '';
      setDraft(text);
      setSavedDraft(text);
      setNotesUpdatedAt(data.notesUpdatedAt ?? null);
      setMessage('Notes saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notes');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card size="3" variant="surface" className="site-panel">
      <Flex direction="column" gap="4">
        <Flex direction="column" gap="1">
          <Heading size="4">Notes</Heading>
          <Text size="2" color="gray">
            Private notes for this target. Visible to anyone who can access this target in the
            dashboard.
          </Text>
          {notesUpdatedAt ? (
            <Text size="1" color="gray">
              Last saved {new Date(notesUpdatedAt).toLocaleString()}
            </Text>
          ) : null}
        </Flex>

        <>
            <TextArea
              size="2"
              placeholder="Add investigation notes, credentials context, next steps…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              style={{ minHeight: 280, fontFamily: 'inherit' }}
            />
            <Flex align="center" justify="between" gap="3" wrap="wrap">
              <Text size="1" color="gray">
                {dirty ? 'Unsaved changes' : 'All changes saved'}
              </Text>
              <Flex gap="2">
                <Button
                  size="2"
                  variant="soft"
                  color="gray"
                  disabled={!dirty || saving}
                  onClick={() => setDraft(savedDraft)}
                >
                  Discard
                </Button>
                <Button size="2" variant="soft" disabled={!dirty || saving} onClick={() => void save()}>
                  {saving ? 'Saving…' : 'Save notes'}
                </Button>
              </Flex>
            </Flex>
        </>

        {error ? (
          <Text size="2" color="red">
            {error}
          </Text>
        ) : null}
        {message ? (
          <Text size="2" color="green">
            {message}
          </Text>
        ) : null}
      </Flex>
    </Card>
  );
}
