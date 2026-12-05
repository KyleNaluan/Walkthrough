import {Router} from 'express';
import {z} from 'zod';
import * as inspections from '../db/inspections.js';
import * as stores from '../db/stores.js';
import * as suspensions from '../db/suspensions.js';
import * as tickets from '../db/tickets.js';
import type {Store, StoreSuspension, StoreWithSuspension} from '../db/types.js';
import * as users from '../db/users.js';
import {assertStoreAccess} from '../lib/access.js';
import {HttpError} from '../lib/errors.js';
import {summarizeStore} from '../lib/summary.js';
import {idParam, nonBlank, parseBody, parseParams} from '../lib/validate.js';
import {requireRole, requireUser} from '../middleware/auth.js';

// Stories 2, 3, 14, 20, 23 and 29 (store list, store detail, inspection
// history, summary card, adding a store and suspensions).
export const storesRouter = Router();

const OWNER_NOT_STORE_OWNER = 'Owner must be a store owner account';

const storeParams = z.object({storeId: idParam});

const newStoreBody = z.object({
  name: nonBlank('Name'),
  address: nonBlank('Address'),
  ownerId: nonBlank('Owner').pipe(z.guid(OWNER_NOT_STORE_OWNER)),
});

const suspendBody = z.object({reason: nonBlank('Reason')});

/** Adds each store's active suspension, or null (AC 29.1). */
function withSuspensions(
  list: Store[],
  active: StoreSuspension[],
): StoreWithSuspension[] {
  const byStore = new Map(active.map((s) => [s.storeId, s]));
  return list.map((store) => ({
    ...store,
    suspension: byStore.get(store.id) ?? null,
  }));
}

/**
 * Every store for an inspector; only their own for an owner (AC 2.3). Each
 * comes with its active suspension, so the list can show the badge.
 */
storesRouter.get('/stores', requireUser, async (req, res) => {
  const user = req.user!;
  if (user.role === 'inspector') {
    const [list, active] = await Promise.all([
      stores.listStores(),
      suspensions.listActiveSuspensions(),
    ]);
    res.json(withSuspensions(list, active));
    return;
  }
  const list = await stores.listStoresByOwner(user.id);
  const active =
    list.length === 0
      ? []
      : await suspensions.listActiveSuspensions(list.map((s) => s.id));
  res.json(withSuspensions(list, active));
});

// requireRole runs before the body is read, so a store owner is refused
// whatever they send (AC 23.6).
storesRouter.post(
  '/stores',
  requireUser,
  requireRole('inspector'),
  async (req, res) => {
    const store = parseBody(newStoreBody, req);
    const owner = await users.getUserById(store.ownerId);
    if (owner?.role !== 'store_owner') {
      throw new HttpError(400, OWNER_NOT_STORE_OWNER, {
        ownerId: OWNER_NOT_STORE_OWNER,
      });
    }
    if (await stores.storeExists(store.name, store.address)) {
      throw new HttpError(409, stores.STORE_TAKEN);
    }
    res.status(201).json(await stores.createStore(store));
  },
);

storesRouter.get('/stores/:storeId', requireUser, async (req, res) => {
  const {storeId} = parseParams(storeParams, req);
  const store = await assertStoreAccess(req.user!, storeId);
  const active = await suspensions.listActiveSuspensions([storeId]);
  res.json(withSuspensions([store], active)[0]);
});

/**
 * Suspends a store with a reason (AC 29.1). requireRole runs before the body
 * is read, so a store owner is refused whatever they send (AC 29.5).
 */
storesRouter.post(
  '/stores/:storeId/suspension',
  requireUser,
  requireRole('inspector'),
  async (req, res) => {
    const {storeId} = parseParams(storeParams, req);
    const {reason} = parseBody(suspendBody, req);
    await assertStoreAccess(req.user!, storeId);
    res
      .status(201)
      .json(await suspensions.suspendStore(storeId, req.user!.id, reason));
  },
);

/** Lifts a store's suspension; it stays in the history (AC 29.4, 29.5). */
storesRouter.post(
  '/stores/:storeId/suspension/lift',
  requireUser,
  requireRole('inspector'),
  async (req, res) => {
    const {storeId} = parseParams(storeParams, req);
    await assertStoreAccess(req.user!, storeId);
    res.json(await suspensions.liftSuspension(storeId, req.user!.id));
  },
);

/**
 * A store's suspensions, lifted or not, newest first (AC 29.4). The store's
 * owner sees their own (AC 29.5); another owner gets 403.
 */
storesRouter.get(
  '/stores/:storeId/suspensions',
  requireUser,
  async (req, res) => {
    const {storeId} = parseParams(storeParams, req);
    await assertStoreAccess(req.user!, storeId);
    res.json(await suspensions.listSuspensions(storeId));
  },
);

/**
 * A store's inspections, newest first (AC 14.1). Inspectors see any store's,
 * owners only their own (AC 14.3, 14.4).
 */
storesRouter.get(
  '/stores/:storeId/inspections',
  requireUser,
  async (req, res) => {
    const {storeId} = parseParams(storeParams, req);
    await assertStoreAccess(req.user!, storeId);
    res.json(await inspections.listInspectionsForStore(storeId));
  },
);

/**
 * A store's open and overdue ticket counts and its latest inspection (story
 * 20). Access is checked first, so another owner gets 403 and no counts
 * (AC 20.3).
 */
storesRouter.get('/stores/:storeId/summary', requireUser, async (req, res) => {
  const {storeId} = parseParams(storeParams, req);
  await assertStoreAccess(req.user!, storeId);
  const [storeTickets, history] = await Promise.all([
    tickets.listTickets({storeIds: [storeId]}),
    inspections.listInspectionsForStore(storeId),
  ]);
  res.json(summarizeStore(storeTickets, history));
});
