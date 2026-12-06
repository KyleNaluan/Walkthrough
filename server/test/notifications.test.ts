import request from 'supertest';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as notificationsDb from '../src/db/notifications.js';
import type {Notification} from '../src/db/types.js';
import {getSupabaseAdmin} from '../src/lib/supabase.js';
import {today} from '../src/lib/validate.js';
import {asUser} from './helpers/auth.js';
import {users} from './helpers/users.js';

vi.mock('../src/db/notifications.js');

const forOwner: Notification[] = [
  {
    id: 12,
    kind: 'deadline_soon',
    ticketId: 4,
    ticketDescription: 'Raw chicken stored above salad',
    storeName: 'Main St Diner',
    deadline: '2026-11-17',
    createdAt: '2026-11-15T16:00:00Z',
    readAt: null,
  },
  {
    id: 11,
    kind: 'new_finding',
    ticketId: 4,
    ticketDescription: 'Raw chicken stored above salad',
    storeName: 'Main St Diner',
    deadline: null,
    createdAt: '2026-11-14T15:00:00Z',
    readAt: '2026-11-14T18:00:00Z',
  },
];

beforeEach(() => {
  vi.mocked(notificationsDb.notifyDeadlinesSoon).mockResolvedValue(1);
  vi.mocked(notificationsDb.listNotifications).mockImplementation(
    async (userId) => (userId === users.ownerA.id ? forOwner : []),
  );
  vi.mocked(notificationsDb.countUnread).mockImplementation(async (userId) =>
    userId === users.ownerA.id ? 1 : 0,
  );
  // Notification 12 is ownerA's; 99 is nobody's.
  vi.mocked(notificationsDb.markRead).mockImplementation(
    async (userId, id) => userId === users.ownerA.id && id === 12,
  );
});

describe('GET /api/notifications (story 27)', () => {
  it("sends the user's own notifications, newest first, and the unread count (AC 27.5)", async () => {
    const res = await request(app)
      .get('/api/notifications')
      .set(asUser('ownerA'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({unread: 1, notifications: forOwner});
    expect(notificationsDb.listNotifications).toHaveBeenCalledWith(
      users.ownerA.id,
    );
    expect(notificationsDb.countUnread).toHaveBeenCalledWith(users.ownerA.id);
  });

  it("never sends another user's notifications (AC 27.5)", async () => {
    const res = await request(app)
      .get('/api/notifications')
      .set(asUser('ownerB'));
    expect(res.body).toEqual({unread: 0, notifications: []});
    expect(notificationsDb.listNotifications).toHaveBeenCalledWith(
      users.ownerB.id,
    );
  });

  it("adds an owner's deadline warnings for today before listing (AC 27.3)", async () => {
    await request(app).get('/api/notifications').set(asUser('ownerA'));
    expect(notificationsDb.notifyDeadlinesSoon).toHaveBeenCalledWith(
      users.ownerA.id,
      today(),
    );
  });

  it('adds no deadline warnings for an inspector (AC 27.3)', async () => {
    const res = await request(app)
      .get('/api/notifications')
      .set(asUser('inspector'));
    expect(res.status).toBe(200);
    expect(notificationsDb.notifyDeadlinesSoon).not.toHaveBeenCalled();
  });

  it('refuses a request that is not logged in', async () => {
    const res = await request(app).get('/api/notifications');
    expect(res.status).toBe(401);
    expect(notificationsDb.listNotifications).not.toHaveBeenCalled();
  });
});

describe('GET /api/notifications/unread-count (story 27)', () => {
  it("sends the user's unread count for the navigation (AC 27.4)", async () => {
    const res = await request(app)
      .get('/api/notifications/unread-count')
      .set(asUser('ownerA'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({unread: 1});
    expect(notificationsDb.notifyDeadlinesSoon).toHaveBeenCalledWith(
      users.ownerA.id,
      today(),
    );
  });

  it("counts only the user's own (AC 27.5)", async () => {
    const res = await request(app)
      .get('/api/notifications/unread-count')
      .set(asUser('inspector'));
    expect(res.body).toEqual({unread: 0});
    expect(notificationsDb.countUnread).toHaveBeenCalledWith(
      users.inspector.id,
    );
  });
});

describe('POST /api/notifications/:notificationId/read (story 27)', () => {
  it("marks one of the user's notifications read (AC 27.4)", async () => {
    const res = await request(app)
      .post('/api/notifications/12/read')
      .set(asUser('ownerA'));
    expect(res.status).toBe(204);
    expect(notificationsDb.markRead).toHaveBeenCalledWith(users.ownerA.id, 12);
  });

  it("answers 404 for another user's notification and marks nothing (AC 27.5)", async () => {
    const res = await request(app)
      .post('/api/notifications/12/read')
      .set(asUser('ownerB'));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({error: 'Notification not found'});
  });

  it('refuses an ID that is not a number', async () => {
    const res = await request(app)
      .post('/api/notifications/abc/read')
      .set(asUser('ownerA'));
    expect(res.status).toBe(400);
    expect(notificationsDb.markRead).not.toHaveBeenCalled();
  });

  it('refuses a request that is not logged in', async () => {
    const res = await request(app).post('/api/notifications/12/read');
    expect(res.status).toBe(401);
  });
});

/**
 * A fake Supabase client: every query method is recorded and chains; a
 * query resolves to the next entry of `results`, in order.
 */
function fakeClient(results: unknown[]) {
  const calls: [string, ...unknown[]][] = [];
  const queue = [...results];
  const chain = (): Record<string, unknown> => {
    const query: Record<string, unknown> = {};
    for (const name of ['select', 'eq', 'is', 'order', 'limit', 'update']) {
      query[name] = (...args: unknown[]) => {
        calls.push([name, ...args]);
        return query;
      };
    }
    const next = async () => queue.shift();
    query.overrideTypes = next;
    query.maybeSingle = next;
    query.then = (resolve: (value: unknown) => void) => next().then(resolve);
    return query;
  };
  const client = {
    from: (table: string) => {
      calls.push(['from', table]);
      return chain();
    },
    rpc: async (...args: unknown[]) => {
      calls.push(['rpc', ...args]);
      return queue.shift();
    },
  };
  vi.mocked(getSupabaseAdmin).mockReturnValueOnce(
    client as unknown as ReturnType<typeof getSupabaseAdmin>,
  );
  return calls;
}

describe('notifications data layer (story 27)', () => {
  const real = () =>
    vi.importActual<typeof notificationsDb>('../src/db/notifications.js');

  it("reads only the user's own, newest first, with the ticket and store (AC 27.5)", async () => {
    const calls = fakeClient([
      {
        data: [
          {
            notification_id: 11,
            kind: 'new_finding',
            ticket_id: 4,
            deadline: null,
            created_at: '2026-11-14T15:00:00Z',
            read_at: null,
            ticket: {
              description: 'Raw chicken',
              inspection: {store: {name: 'Main St Diner'}},
            },
          },
        ],
        error: null,
      },
    ]);
    const list = await (await real()).listNotifications(users.ownerA.id);
    expect(list).toEqual([
      {
        id: 11,
        kind: 'new_finding',
        ticketId: 4,
        ticketDescription: 'Raw chicken',
        storeName: 'Main St Diner',
        deadline: null,
        createdAt: '2026-11-14T15:00:00Z',
        readAt: null,
      },
    ]);
    expect(calls).toContainEqual(['from', 'notification']);
    expect(calls).toContainEqual(['eq', 'user_id', users.ownerA.id]);
    expect(calls).toContainEqual(['order', 'created_at', {ascending: false}]);
    expect(calls).toContainEqual(['limit', 50]);
  });

  it('counts unread notifications of that user only (AC 27.4, 27.5)', async () => {
    const calls = fakeClient([{count: 3, error: null}]);
    expect(await (await real()).countUnread(users.ownerA.id)).toBe(3);
    expect(calls).toContainEqual(['eq', 'user_id', users.ownerA.id]);
    expect(calls).toContainEqual(['is', 'read_at', null]);
  });

  it('marks an unread notification read, only for its user (AC 27.4)', async () => {
    const calls = fakeClient([
      {data: {read_at: null}, error: null},
      {error: null},
    ]);
    expect(await (await real()).markRead(users.ownerA.id, 12)).toBe(true);
    const update = calls.findIndex(([name]) => name === 'update');
    expect(update).toBeGreaterThan(-1);
    expect(calls.slice(update)).toEqual(
      expect.arrayContaining([
        ['eq', 'notification_id', 12],
        ['eq', 'user_id', users.ownerA.id],
        ['is', 'read_at', null],
      ]),
    );
  });

  it('keeps the first read time of a notification already read', async () => {
    const calls = fakeClient([
      {data: {read_at: '2026-11-14T18:00:00Z'}, error: null},
    ]);
    expect(await (await real()).markRead(users.ownerA.id, 12)).toBe(true);
    expect(calls.some(([name]) => name === 'update')).toBe(false);
  });

  it("finds nothing for another user's notification (AC 27.5)", async () => {
    const calls = fakeClient([{data: null, error: null}]);
    expect(await (await real()).markRead(users.ownerB.id, 12)).toBe(false);
    expect(calls).toContainEqual(['eq', 'user_id', users.ownerB.id]);
    expect(calls.some(([name]) => name === 'update')).toBe(false);
  });

  it('sends the owner and date to notify_deadlines_soon (AC 27.3)', async () => {
    const calls = fakeClient([{data: 2, error: null}]);
    expect(
      await (await real()).notifyDeadlinesSoon(users.ownerA.id, '2026-11-15'),
    ).toBe(2);
    expect(calls).toEqual([
      [
        'rpc',
        'notify_deadlines_soon',
        {p_owner_id: users.ownerA.id, p_today: '2026-11-15'},
      ],
    ]);
  });
});
