import request from 'supertest';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as storesDb from '../src/db/stores.js';
import * as suspensionsDb from '../src/db/suspensions.js';
import type {StoreSuspension} from '../src/db/types.js';
import {HttpError} from '../src/lib/errors.js';
import {asUser} from './helpers/auth.js';
import {stores, users, type UserKey} from './helpers/users.js';

vi.mock('../src/db/stores.js');
vi.mock('../src/db/suspensions.js');

const ALREADY_SUSPENDED = 'Store is already suspended';
const NOT_SUSPENDED = 'Store is not suspended';
const SUSPENDED_AT = '2026-11-20T15:00:00.000Z';
const LIFTED_AT = '2026-11-27T16:30:00.000Z';

// The saved suspensions, standing in for the store_suspension table.
let saved: StoreSuspension[];

const isActive = (s: StoreSuspension) => s.liftedAt === null;

beforeEach(() => {
  saved = [];
  vi.mocked(storesDb.getStore).mockImplementation(
    async (id) => stores.find((store) => store.id === id) ?? null,
  );
  vi.mocked(storesDb.listStores).mockResolvedValue(stores);
  vi.mocked(storesDb.listStoresByOwner).mockImplementation(async (ownerId) =>
    stores.filter((store) => store.ownerId === ownerId),
  );
  vi.mocked(suspensionsDb.listActiveSuspensions).mockImplementation(
    async (storeIds) =>
      saved.filter(
        (s) => isActive(s) && (!storeIds || storeIds.includes(s.storeId)),
      ),
  );
  vi.mocked(suspensionsDb.listSuspensions).mockImplementation(async (id) =>
    saved.filter((s) => s.storeId === id).reverse(),
  );
  // Like the one-active-suspension index: a second one is refused.
  vi.mocked(suspensionsDb.suspendStore).mockImplementation(
    async (storeId, _by, reason) => {
      if (saved.some((s) => s.storeId === storeId && isActive(s))) {
        throw new HttpError(409, ALREADY_SUSPENDED);
      }
      const suspension = {
        id: saved.length + 1,
        storeId,
        reason,
        suspendedAt: SUSPENDED_AT,
        liftedAt: null,
      };
      saved.push(suspension);
      return suspension;
    },
  );
  vi.mocked(suspensionsDb.liftSuspension).mockImplementation(
    async (storeId) => {
      const active = saved.find((s) => s.storeId === storeId && isActive(s));
      if (!active) throw new HttpError(409, NOT_SUSPENDED);
      active.liftedAt = LIFTED_AT;
      return {...active};
    },
  );
});

function suspend(storeId: number, body: unknown, as: UserKey = 'inspector') {
  return request(app)
    .post(`/api/stores/${storeId}/suspension`)
    .set(asUser(as))
    .send(body as object);
}

function lift(storeId: number, as: UserKey = 'inspector') {
  return request(app)
    .post(`/api/stores/${storeId}/suspension/lift`)
    .set(asUser(as));
}

const active = (reason: string) => ({
  id: expect.any(Number),
  storeId: 1,
  reason,
  suspendedAt: SUSPENDED_AT,
  liftedAt: null,
});

describe('suspending a store (story 29)', () => {
  it('suspends a store with a reason and sends it with the store and the list (AC 29.1)', async () => {
    const res = await suspend(1, {reason: '  Pest activity in the kitchen  '});
    expect(res.status).toBe(201);
    expect(res.body).toEqual(active('Pest activity in the kitchen'));
    expect(suspensionsDb.suspendStore).toHaveBeenCalledWith(
      1,
      users.inspector.id,
      'Pest activity in the kitchen',
    );

    const store = await request(app)
      .get('/api/stores/1')
      .set(asUser('inspector'));
    expect(store.body.suspension).toEqual(
      active('Pest activity in the kitchen'),
    );

    const list = await request(app).get('/api/stores').set(asUser('inspector'));
    expect(list.body.map((s: {suspension: unknown}) => s.suspension)).toEqual([
      active('Pest activity in the kitchen'),
      null,
      null,
    ]);
  });

  it.each([[''], ['   '], [undefined]])(
    'refuses a reason of %j and saves nothing (AC 29.2)',
    async (reason) => {
      const res = await suspend(1, {reason});
      expect(res.status).toBe(400);
      expect(res.body.fields).toEqual({reason: 'Reason is required'});
      expect(suspensionsDb.suspendStore).not.toHaveBeenCalled();
    },
  );

  it('refuses a second suspension with "Store is already suspended" and keeps the first (AC 29.3)', async () => {
    await suspend(1, {reason: 'Pest activity'});
    const res = await suspend(1, {reason: 'No hot water'});
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: ALREADY_SUSPENDED});

    const store = await request(app)
      .get('/api/stores/1')
      .set(asUser('inspector'));
    expect(store.body.suspension).toEqual(active('Pest activity'));
  });

  it('sends 404 for a store that does not exist and saves nothing', async () => {
    const res = await suspend(99, {reason: 'Pest activity'});
    expect(res.status).toBe(404);
    expect(res.body).toEqual({error: 'Store not found'});
    expect(suspensionsDb.suspendStore).not.toHaveBeenCalled();
  });

  it('refuses a request that is not logged in', async () => {
    const res = await request(app)
      .post('/api/stores/1/suspension')
      .send({reason: 'Pest activity'});
    expect(res.status).toBe(401);
    expect(suspensionsDb.suspendStore).not.toHaveBeenCalled();
  });
});

describe('lifting a suspension (story 29)', () => {
  it('lifts the suspension and keeps it with its reason and both dates (AC 29.4)', async () => {
    await suspend(1, {reason: 'Pest activity'});
    const res = await lift(1);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ...active('Pest activity'),
      liftedAt: LIFTED_AT,
    });
    expect(suspensionsDb.liftSuspension).toHaveBeenCalledWith(
      1,
      users.inspector.id,
    );

    const store = await request(app)
      .get('/api/stores/1')
      .set(asUser('inspector'));
    expect(store.body.suspension).toBeNull();

    const history = await request(app)
      .get('/api/stores/1/suspensions')
      .set(asUser('inspector'));
    expect(history.status).toBe(200);
    expect(history.body).toEqual([
      {...active('Pest activity'), liftedAt: LIFTED_AT},
    ]);
  });

  it('keeps every suspension in the history, newest first (AC 29.4)', async () => {
    await suspend(1, {reason: 'Pest activity'});
    await lift(1);
    await suspend(1, {reason: 'No hot water'});
    const history = await request(app)
      .get('/api/stores/1/suspensions')
      .set(asUser('inspector'));
    expect(
      history.body.map((s: StoreSuspension) => [s.reason, s.liftedAt]),
    ).toEqual([
      ['No hot water', null],
      ['Pest activity', LIFTED_AT],
    ]);
  });

  it('refuses to lift a store that is not suspended', async () => {
    const res = await lift(1);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: NOT_SUSPENDED});
  });

  it('sends 404 for a store that does not exist', async () => {
    const res = await lift(99);
    expect(res.status).toBe(404);
    expect(suspensionsDb.liftSuspension).not.toHaveBeenCalled();
  });
});

describe('store owners and suspensions (story 29)', () => {
  it("shows the owner their own store's suspension with its reason and date (AC 29.5)", async () => {
    await suspend(1, {reason: 'Pest activity'});
    const store = await request(app).get('/api/stores/1').set(asUser('ownerA'));
    expect(store.status).toBe(200);
    expect(store.body.suspension).toEqual(active('Pest activity'));

    const list = await request(app).get('/api/stores').set(asUser('ownerA'));
    expect(list.body.map((s: {suspension: unknown}) => s.suspension)).toEqual([
      active('Pest activity'),
      null,
    ]);
    // Only the owner's own stores are asked about.
    expect(suspensionsDb.listActiveSuspensions).toHaveBeenLastCalledWith([
      1, 2,
    ]);
  });

  it.each([
    ['suspend', () => suspend(1, {reason: 'Owner wants a break'}, 'ownerA')],
    ['lift', () => lift(1, 'ownerA')],
  ])(
    'refuses an owner\'s %s request on their own store with "Access denied" and changes nothing (AC 29.5)',
    async (_name, send) => {
      await suspend(1, {reason: 'Pest activity'});
      vi.mocked(storesDb.getStore).mockClear();
      const res = await send();
      expect(res.status).toBe(403);
      expect(res.body).toEqual({error: 'Access denied'});
      expect(storesDb.getStore).not.toHaveBeenCalled();
      expect(suspensionsDb.suspendStore).toHaveBeenCalledOnce();
      expect(suspensionsDb.liftSuspension).not.toHaveBeenCalled();
      expect(saved).toEqual([active('Pest activity')]);
    },
  );

  it("shows an owner their own store's history, and refuses another owner's (AC 29.5)", async () => {
    await suspend(1, {reason: 'Pest activity'});
    const own = await request(app)
      .get('/api/stores/1/suspensions')
      .set(asUser('ownerA'));
    expect(own.status).toBe(200);
    expect(own.body).toEqual([active('Pest activity')]);

    vi.mocked(suspensionsDb.listSuspensions).mockClear();
    const other = await request(app)
      .get('/api/stores/1/suspensions')
      .set(asUser('ownerB'));
    expect(other.status).toBe(403);
    expect(other.body).toEqual({error: 'Access denied'});
    expect(suspensionsDb.listSuspensions).not.toHaveBeenCalled();
  });

  it('does not ask about suspensions for an owner with no stores', async () => {
    vi.mocked(storesDb.listStoresByOwner).mockResolvedValueOnce([]);
    const res = await request(app).get('/api/stores').set(asUser('ownerB'));
    expect(res.body).toEqual([]);
    expect(suspensionsDb.listActiveSuspensions).not.toHaveBeenCalled();
  });
});
