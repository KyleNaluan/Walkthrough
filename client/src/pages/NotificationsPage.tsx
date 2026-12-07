import {useNavigate} from 'react-router';
import {apiPost} from '../api';
import {Empty} from '../components/ui/Empty';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {RowButton, RowList} from '../components/ui/RowList';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {formatDate, formatDateTime} from '../lib/format';
import {useApi} from '../lib/useApi';
import type {Notification, NotificationKind} from '../types';
import classes from './NotificationsPage.module.css';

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

/**
 * One notification. An unread one has a navy edge and a bold title, and
 * says so to screen readers.
 */
function NotificationRow({
  notification,
  onOpen,
}: {
  notification: Notification;
  onOpen: () => void;
}) {
  const unread = !notification.readAt;
  return (
    <RowButton
      onClick={onOpen}
      edge={unread ? 'unread' : undefined}
      label={`${unread ? 'Unread: ' : ''}${title(notification)}: ${notification.ticketDescription}`}
    >
      <span className={classes.row} data-unread={unread || undefined}>
        <span className={classes.title}>{title(notification)}</span>
        <span className={classes.time}>
          {formatDateTime(notification.createdAt)}
        </span>
        <span className={classes.description}>
          {notification.ticketDescription}
        </span>
        <span className={classes.store}>{notification.storeName}</span>
      </span>
    </RowButton>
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
      <PageTitle
        title="Notifications"
        sub={
          loaded.status === 'done' ? `${loaded.data.unread} unread` : undefined
        }
      />
      {loaded.status === 'loading' && (
        <Panel>
          <SkeletonRows rows={4} />
        </Panel>
      )}
      {loaded.status === 'error' && (
        <Notice tone="bad" title="The notifications could not be loaded">
          {loaded.error.message}
        </Notice>
      )}
      {loaded.status === 'done' &&
        (loaded.data.notifications.length === 0 ? (
          <Empty title="No notifications yet" />
        ) : (
          <Panel>
            <RowList label="Notifications">
              {loaded.data.notifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onOpen={() => void open(notification)}
                />
              ))}
            </RowList>
          </Panel>
        ))}
    </>
  );
}
