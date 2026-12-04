import {ActionIcon, Indicator} from '@mantine/core';
import {IconBell} from '@tabler/icons-react';
import {useEffect, useState} from 'react';
import {Link, useLocation} from 'react-router';
import {apiGet} from '../api';

/**
 * The bell in the header with the unread count (AC 27.4). It asks again on
 * every page change, so the count drops once a notification is opened.
 */
export function NotificationBell() {
  const {pathname} = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    apiGet<{unread: number}>('/api/notifications/unread-count').then(
      (res) => active && setUnread(res.unread),
      // A failed count just shows no badge.
      () => active && setUnread(0),
    );
    return () => {
      active = false;
    };
  }, [pathname]);

  return (
    <Indicator
      label={unread > 99 ? '99+' : unread}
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
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'
        }
      >
        <IconBell size={22} />
      </ActionIcon>
    </Indicator>
  );
}
