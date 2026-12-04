import request from 'supertest';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as storesDb from '../src/db/stores.js';
import * as ticketsDb from '../src/db/tickets.js';
import type {TicketRecord} from '../src/db/tickets.js';
import type {TicketStatus} from '../src/db/types.js';
import {getSupabaseAdmin} from '../src/lib/supabase.js';
import {asUser} from './helpers/auth.js';
import {stores, users, type UserKey} from './helpers/users.js';

vi.mock('../src/db/stores.js');
vi.mock('../src/db/tickets.js');

const ALREADY = 'Already acknowledged';
const RESOLVED = 'This ticket is already resolved';

interface FakeTicket {
  id: number;
  storeId: number;
  status: TicketStatus;
  acknowledgement: {at: string; ownerId: string} | null;
}

let db: Map<number, FakeTicket>;

function name(id: string): string {
  const user = Object.values(users).find((u) => u.id === id)!;
  return `${user.firstName} ${user.lastName}`;
}

/** The fake database as getTicket returns it. */
function toRecord(t: FakeTicket): TicketRecord {
  return {
    id: t.id,
    description: `Finding ${t.id}`,
    severity: 'medium',
    deadline: '2999-01-10',
    recordedAt: '2026-11-01T15:00:00Z',
    status: t.status,
    inspectionId: 1,
    store: {id: t.storeId, name: stores[t.storeId - 1].name},
    fixes: [],
    reinspections: [],
    extensionRequests: [],
    acknowledgement: t.acknowledgement && {
      acknowledgedAt: t.acknowledgement.at,
      ownerName: name(t.acknowledgement.ownerId),
    },
    withdrawal: null,
    edit: null,
  };
}

function p0001(message: string) {
  return Object.assign(new Error(message), {code: 'P0001'});
}

beforeEach(() => {
  // Stores 1-2 belong to ownerA, store 3 to ownerB.
  db = new Map(
    (
      [
        {id: 1, storeId: 1, status: 'open', acknowledgement: null},
        {
          id: 2,
          storeId: 1,
          status: 'open',
          acknowledgement: {
            at: '2026-11-02T15:00:00Z',
            ownerId: users.ownerA.id,
          },
        },
        {id: 3, storeId: 3, status: 'open', acknowledgement: null},
        {id: 4, storeId: 2, status: 'changes_requested', acknowledgement: null},
        {id: 5, storeId: 1, status: 'resolved', acknowledgement: null},
      ] satisfies FakeTicket[]
    ).map((t) => [t.id, t]),
  );
  vi.mocked(storesDb.getStore).mockImplementation(
    async (id) => stores.find((store) => store.id === id) ?? null,
  );
  vi.mocked(ticketsDb.getTicket).mockImplementation(async (id) => {
    const t = db.get(id);
    return t ? toRecord(t) : null;
  });
  // The same checks as acknowledge_ticket in 009.
  vi.mocked(ticketsDb.acknowledgeTicket).mockImplementation(
    async (ticketId, ownerId) => {
      const t = db.get(ticketId)!;
      if (t.status === 'resolved') throw p0001(RESOLVED);
      if (t.acknowledgement) throw p0001(ALREADY);
      t.acknowledgement = {at: '2026-11-15T15:00:00Z', ownerId};
    },
  );
});

function acknowledge(ticketId: number, user: UserKey) {
  return request(app)
    .post(`/api/tickets/${ticketId}/acknowledge`)
    .set(asUser(user))
    .send({});
}

describe('POST /api/tickets/:ticketId/acknowledge (story 26)', () => {
  it('records the owner and time and shows them on the ticket (AC 26.1)', async () => {
    const res = await acknowledge(1, 'ownerA');
    expect(res.status).toBe(200);
    expect(res.body.acknowledgement).toEqual({
      acknowledgedAt: '2026-11-15T15:00:00Z',
      ownerName: 'Olivia Owner',
    });
    expect(ticketsDb.acknowledgeTicket).toHaveBeenCalledWith(
      1,
      users.ownerA.id,
    );
  });

  it('takes an acknowledgement on a ticket that is not Open but unresolved (AC 26.1)', async () => {
    const res = await acknowledge(4, 'ownerA');
    expect(res.status).toBe(200);
    expect(res.body.acknowledgement.ownerName).toBe('Olivia Owner');
  });

  it('refuses a second acknowledgement with "Already acknowledged" (AC 26.2)', async () => {
    const res = await acknowledge(2, 'ownerA');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: ALREADY});
    expect(ticketsDb.acknowledgeTicket).not.toHaveBeenCalled();
    expect(db.get(2)!.acknowledgement!.at).toBe('2026-11-02T15:00:00Z');
  });

  it('passes on the refusal if one arrived in the meantime (AC 26.2)', async () => {
    vi.mocked(ticketsDb.acknowledgeTicket).mockRejectedValueOnce(
      p0001(ALREADY),
    );
    const res = await acknowledge(1, 'ownerA');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: ALREADY});
  });

  it.each(['inspector', 'inspector2'] as const)(
    'refuses the %s with "Access denied" and saves nothing (AC 26.3)',
    async (user) => {
      const res = await acknowledge(1, user);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({error: 'Access denied'});
      expect(ticketsDb.acknowledgeTicket).not.toHaveBeenCalled();
      expect(db.get(1)!.acknowledgement).toBeNull();
    },
  );

  it('refuses another store\'s owner with "Access denied" (AC 26.3)', async () => {
    const res = await acknowledge(3, 'ownerA');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({error: 'Access denied'});
    expect(ticketsDb.acknowledgeTicket).not.toHaveBeenCalled();
  });

  it('refuses a Resolved ticket', async () => {
    const res = await acknowledge(5, 'ownerA');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: RESOLVED});
    expect(ticketsDb.acknowledgeTicket).not.toHaveBeenCalled();
  });

  it('shows an inspector whether the owner has acknowledged (AC 26.4)', async () => {
    const seen = await request(app)
      .get('/api/tickets/2')
      .set(asUser('inspector'));
    expect(seen.body.acknowledgement).toEqual({
      acknowledgedAt: '2026-11-02T15:00:00Z',
      ownerName: 'Olivia Owner',
    });
    const notYet = await request(app)
      .get('/api/tickets/1')
      .set(asUser('inspector'));
    expect(notYet.body.acknowledgement).toBeNull();
  });

  it('sends 404 for a ticket that does not exist', async () => {
    const res = await acknowledge(99, 'ownerA');
    expect(res.status).toBe(404);
  });

  it('refuses a request that is not logged in', async () => {
    const res = await request(app).post('/api/tickets/1/acknowledge');
    expect(res.status).toBe(401);
    expect(ticketsDb.acknowledgeTicket).not.toHaveBeenCalled();
  });
});

describe('acknowledgeTicket (story 26)', () => {
  it('sends the ticket and owner to acknowledge_ticket (AC 26.1)', async () => {
    const calls: unknown[][] = [];
    vi.mocked(getSupabaseAdmin).mockReturnValueOnce({
      rpc: async (...args: unknown[]) => {
        calls.push(args);
        return {error: null};
      },
    } as unknown as ReturnType<typeof getSupabaseAdmin>);
    const actual = await vi.importActual<typeof ticketsDb>(
      '../src/db/tickets.js',
    );
    await actual.acknowledgeTicket(4, users.ownerA.id);
    expect(calls).toEqual([
      ['acknowledge_ticket', {p_ticket_id: 4, p_owner_id: users.ownerA.id}],
    ]);
  });
});
