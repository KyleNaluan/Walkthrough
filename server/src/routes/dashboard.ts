import {Router} from 'express';
import * as tickets from '../db/tickets.js';
import {dashboardCounts} from '../lib/dashboard.js';
import {today} from '../lib/validate.js';
import {requireRole, requireUser} from '../middleware/auth.js';

/** Story 28: the inspector dashboard. */
export const dashboardRouter = Router();

/**
 * The counts of work waiting for inspectors, across every store, like the
 * ticket list inspectors see (AC 28.1). requireRole runs first, so a store
 * owner gets "Access denied" and no tickets are read (AC 28.5).
 */
dashboardRouter.get(
  '/dashboard',
  requireUser,
  requireRole('inspector'),
  async (_req, res) => {
    const all = await tickets.listTickets({storeIds: null});
    res.json(dashboardCounts(all, today()));
  },
);
