import {useEffect, useState} from 'react';
import {useLocation} from 'react-router';
import {apiGet} from '../api';

/** How often the unread count is asked for again. */
export const UNREAD_REFRESH_MS = 30_000;

/**
 * How many notifications are unread (AC 27.4). It asks again on every page
 * change, so the count drops once a notification is opened. So a window left
 * open shows new ones, it also asks when the window regains focus and every
 * UNREAD_REFRESH_MS. A failed request counts as none.
 */
export function useUnreadCount(): number {
  const {pathname} = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      apiGet<{unread: number}>('/api/notifications/unread-count').then(
        (res) => active && setUnread(res.unread),
        () => active && setUnread(0),
      );
    };

    refresh();
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, UNREAD_REFRESH_MS);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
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
