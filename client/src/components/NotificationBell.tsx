import {ActionIcon, Indicator} from '@mantine/core';
import {IconBell} from '@tabler/icons-react';
import {Link} from 'react-router';
import {
  notificationsLabel,
  unreadBadge,
  useUnreadCount,
} from '../lib/useUnreadCount';

/** The bell in the phone top bar, with the unread count (AC 27.4). */
export function NotificationBell() {
  const unread = useUnreadCount();
  return (
    <Indicator
      label={unreadBadge(unread)}
      size={18}
      color="red"
      offset={6}
      disabled={unread === 0}
    >
      <ActionIcon
        component={Link}
        to="/notifications"
        variant="subtle"
        color="white"
        size={42}
        aria-label={notificationsLabel(unread)}
      >
        <IconBell size={22} />
      </ActionIcon>
    </Indicator>
  );
}
