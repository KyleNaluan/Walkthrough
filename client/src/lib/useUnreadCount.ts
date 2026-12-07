import {useEffect, useState} from 'react';
import {useLocation} from 'react-router';
import {apiGet} from '../api';

/**
 * How many notifications are unread (AC 27.4). It asks again on every page
 * change, so the count drops once a notification is opened. A failed
 * request counts as none.
 */
export function useUnreadCount(): number {
  const {pathname} = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    apiGet<{unread: number}>('/api/notifications/unread-count').then(
      (res) => active && setUnread(res.unread),
      () => active && setUnread(0),
    );
    return () => {
      active = false;
    };
  }, [pathname]);

  return unread;
}

/** The name the notifications link is read out by, with the count. */
export function notificationsLabel(unread: number): string {
  return unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';
}

/** The count as a badge shows it. */
export function unreadBadge(unread: number): string {
  return unread > 99 ? '99+' : String(unread);
}
