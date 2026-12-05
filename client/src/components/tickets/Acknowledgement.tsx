import {Badge, Button, Group, Paper, Text} from '@mantine/core';
import {IconAlertCircle, IconEye, IconEyeOff} from '@tabler/icons-react';
import {useState} from 'react';
import {ApiError, apiPost} from '../../api';
import {isClosed} from '../../lib/closed';
import {formatDate} from '../../lib/format';
import type {TicketDetail} from '../../types';

/**
 * Whether the owner has seen the finding, next to the status (AC 26.4).
 * Inspectors see both states; owners see it once they have acknowledged.
 */
export function AcknowledgementBadge({
  ticket,
  forInspector,
}: {
  ticket: TicketDetail;
  forInspector: boolean;
}) {
  if (ticket.acknowledgement) {
    return (
      <Badge color="teal" variant="outline" leftSection={<IconEye size={12} />}>
        Acknowledged
      </Badge>
    );
  }
  if (!forInspector || isClosed(ticket.status)) return null;
  return (
    <Badge
      color="gray"
      variant="outline"
      leftSection={<IconEyeOff size={12} />}
    >
      Not acknowledged yet
    </Badge>
  );
}

/**
 * The owner's "I've seen this" for a finding at their store (story 26). It
 * shows only until they acknowledge; the server refuses a second one with
 * "Already acknowledged" (AC 26.2).
 */
export function AcknowledgeFinding({
  ticket,
  onChange,
}: {
  ticket: TicketDetail;
  onChange: (ticket: TicketDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ticket.acknowledgement || isClosed(ticket.status)) return null;

  async function acknowledge() {
    setBusy(true);
    setError(null);
    try {
      onChange(
        await apiPost<TicketDetail>(
          `/api/tickets/${ticket.id}/acknowledge`,
          {},
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  // A Paper, not an Alert: this is a prompt, and Alert would announce
  // itself as an error to screen readers (role="alert").
  return (
    <Paper withBorder p="md" mb="md" radius="md">
      <Group gap="xs" mb={4}>
        <IconEye size={18} />
        <Text fw={600}>Have you seen this finding?</Text>
      </Group>
      <Text fz="sm" mb="sm">
        Let the inspector know you have seen it. The deadline is{' '}
        {formatDate(ticket.deadline)}.
      </Text>
      <Button onClick={() => void acknowledge()} loading={busy}>
        Acknowledge finding
      </Button>
      {error && (
        <Group gap={6} mt="sm" c="red" role="alert">
          <IconAlertCircle size={16} />
          <Text fz="sm">{error}</Text>
        </Group>
      )}
    </Paper>
  );
}
