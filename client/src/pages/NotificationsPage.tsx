import {Group, Paper, Stack, Text, UnstyledButton} from '@mantine/core';
import {IconBell} from '@tabler/icons-react';
import {useNavigate} from 'react-router';
import {apiPost} from '../api';
import {LoadFailed, Loading} from '../components/ui/LoadState';
import {PageHeader} from '../components/ui/PageHeader';
import {formatDate, formatDateTime} from '../lib/format';
import {useApi} from '../lib/useApi';
import type {Notification, NotificationKind} from '../types';

const TITLE: Record<NotificationKind, string> = {
  new_finding: 'New finding',
  fix_submitted: 'Fix submitted',
  fix_approved: 'Fix approved',
  changes_requested: 'Changes requested',
  reinspection_scheduled: 'Re-inspection scheduled',
  reinspection_passed: 'Re-inspection passed',
  reinspection_failed: 'Re-inspection failed',
  deadline_soon: 'Deadline soon',
};

function title(notification: Notification): string {
  return notification.kind === 'deadline_soon' && notification.deadline
    ? `Due ${formatDate(notification.deadline)}`
    : TITLE[notification.kind];
}

function Row({
  notification,
  onOpen,
}: {
  notification: Notification;
  onOpen: () => void;
}) {
  const unread = !notification.readAt;
  return (
    <UnstyledButton
      onClick={onOpen}
      p="md"
      mih={42}
      w="100%"
      aria-label={`${unread ? 'Unread: ' : ''}${title(notification)}: ${notification.ticketDescription}`}
      style={{borderBottom: '1px solid var(--mantine-color-gray-2)'}}
    >
      <Group wrap="nowrap" align="flex-start" gap="sm">
        <Text
          component="span"
          c={unread ? 'red' : 'transparent'}
          fz="lg"
          lh={1}
          aria-hidden
        >
          ●
        </Text>
        <Stack gap={2} miw={0} style={{flex: 1}}>
          <Group justify="space-between" gap="xs" wrap="wrap">
            <Text fw={unread ? 700 : 500}>{title(notification)}</Text>
            <Text ff="monospace" fz="xs" c="dimmed">
              {formatDateTime(notification.createdAt)}
            </Text>
          </Group>
          <Text fz="sm" lineClamp={2}>
            {notification.ticketDescription}
          </Text>
          <Text fz="xs" c="dimmed">
            {notification.storeName}
          </Text>
        </Stack>
      </Group>
    </UnstyledButton>
  );
}

/**
 * The user's own notifications, newest first (story 27). Opening one marks
 * it read and goes to its ticket (AC 27.4).
 */
export function NotificationsPage() {
  const loaded = useApi<{unread: number; notifications: Notification[]}>(
    '/api/notifications',
  );
  const navigate = useNavigate();

  async function open(notification: Notification) {
    if (!notification.readAt) {
      // Going to the ticket matters more than the read mark, so a failed
      // mark doesn't stop it.
      await apiPost(`/api/notifications/${notification.id}/read`, {}).catch(
        () => undefined,
      );
    }
    navigate(`/tickets/${notification.ticketId}`);
  }

  return (
    <>
      <PageHeader
        eyebrow={
          loaded.status === 'done' ? `${loaded.data.unread} unread` : undefined
        }
        title="Notifications"
      />
      {loaded.status === 'loading' && <Loading />}
      {loaded.status === 'error' && (
        <LoadFailed message={loaded.error.message} />
      )}
      {loaded.status === 'done' &&
        (loaded.data.notifications.length === 0 ? (
          <Paper p="lg">
            <Group justify="center" gap="xs" c="dimmed">
              <IconBell size={18} />
              <Text>No notifications yet</Text>
            </Group>
          </Paper>
        ) : (
          <Paper p={0} style={{overflow: 'hidden'}}>
            {loaded.data.notifications.map((notification) => (
              <Row
                key={notification.id}
                notification={notification}
                onOpen={() => void open(notification)}
              />
            ))}
          </Paper>
        ))}
    </>
  );
}
