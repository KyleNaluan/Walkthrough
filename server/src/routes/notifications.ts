import {Router, type Request} from 'express';
import {z} from 'zod';
import * as notifications from '../db/notifications.js';
import {HttpError} from '../lib/errors.js';
import {idParam, parseParams, today} from '../lib/validate.js';
import {requireUser} from '../middleware/auth.js';

/**
 * In-app notifications (story 27). The database adds them when findings,
 * fixes, reviews and re-inspection results are saved (009); these routes
 * only read a user's own and mark them read.
 */
export const notificationsRouter = Router();

/**
 * An owner's deadline-soon notifications are added when they look (AC 27.3),
 * so no scheduler is needed.
 */
async function addDeadlineWarnings(req: Request): Promise<void> {
  if (req.user!.role === 'store_owner') {
    await notifications.notifyDeadlinesSoon(req.user!.id, today());
  }
}

notificationsRouter.get('/notifications', requireUser, async (req, res) => {
  await addDeadlineWarnings(req);
  const [list, unread] = await Promise.all([
    notifications.listNotifications(req.user!.id),
    notifications.countUnread(req.user!.id),
  ]);
  res.json({unread, notifications: list});
});

/** The count beside Notifications in the navigation (AC 27.4). */
notificationsRouter.get(
  '/notifications/unread-count',
  requireUser,
  async (req, res) => {
    await addDeadlineWarnings(req);
    res.json({unread: await notifications.countUnread(req.user!.id)});
  },
);

const notificationParams = z.object({notificationId: idParam});

/** Opening a notification marks it read (AC 27.4); only the user's own. */
notificationsRouter.post(
  '/notifications/:notificationId/read',
  requireUser,
  async (req, res) => {
    const {notificationId} = parseParams(notificationParams, req);
    const found = await notifications.markRead(req.user!.id, notificationId);
    if (!found) throw new HttpError(404, 'Notification not found'); // AC 27.5
    res.status(204).end();
  },
);
