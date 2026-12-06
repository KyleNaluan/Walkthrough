import request from 'supertest';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as storesDb from '../src/db/stores.js';
import * as ticketsDb from '../src/db/tickets.js';
import type {TicketRecord} from '../src/db/tickets.js';
import type {Severity, TicketStatus} from '../src/db/types.js';
import {summarizeStore} from '../src/lib/summary.js';
import {getSupabaseAdmin} from '../src/lib/supabase.js';
import {isOverdue, today} from '../src/lib/validate.js';
import {asUser} from './helpers/auth.js';
import {stores, users, type UserKey} from './helpers/users.js';

vi.mock('../src/db/stores.js');
vi.mock('../src/db/tickets.js');

const RESPONDED = 'The owner has already responded';
const WITHDRAWN = 'This finding was withdrawn';
const ALREADY_WITHDRAWN = 'This finding was already withdrawn';
const RESOLVED = 'This ticket is already resolved';
const REASON_REQUIRED = 'A reason is required to withdraw a finding';
const EXTENSION_WAITING =
  'Decide the waiting extension request before changing the deadline';
const DEADLINE = '2999-01-10';

interface FakeTicket {
  id: number;
  storeId: number;
  status: TicketStatus;
  description: string;
  severity: Severity;
  deadline: string;
  fixes: number;
  pendingExtension: boolean;
  edit: {at: string; by: string} | null;
  withdrawal: {at: string; by: string; reason: string} | null;
}

let db: Map<number, FakeTicket>;

function ticket(
  id: number,
  storeId: number,
  status: TicketStatus,
  extra: Partial<FakeTicket> = {},
): FakeTicket {
  return {
    id,
    storeId,
    status,
    description: `Finding ${id}`,
    severity: 'medium',
    deadline: DEADLINE,
    fixes: 0,
    pendingExtension: false,
    edit: null,
    withdrawal: null,
    ...extra,
  };
}

function name(id: string): string {
  const user = Object.values(users).find((u) => u.id === id)!;
  return `${user.firstName} ${user.lastName}`;
}

function toRecord(t: FakeTicket): TicketRecord {
  return {
    id: t.id,
    description: t.description,
    severity: t.severity,
    deadline: t.deadline,
    recordedAt: '2026-11-01T15:00:00Z',
    status: t.status,
    inspectionId: 1,
    store: {id: t.storeId, name: stores[t.storeId - 1].name},
    fixes: Array.from({length: t.fixes}, (_, i) => ({
      id: t.id * 10 + i,
      description: 'Fixed it',
      submittedAt: '2026-11-02T15:00:00Z',
      review: null,
    })),
    reinspections: [],
    extensionRequests: t.pendingExtension
      ? [
          {
            id: 40,
            previousDeadline: t.deadline,
            requestedDeadline: '2999-02-01',
            reason: 'Parts',
            requestedAt: '2026-11-02T15:00:00Z',
            requesterName: 'Olivia Owner',
            status: 'pending',
            decision: null,
          },
        ]
      : [],
    acknowledgement: null,
    withdrawal: t.withdrawal && {
      withdrawnAt: t.withdrawal.at,
      inspectorName: name(t.withdrawal.by),
      reason: t.withdrawal.reason,
    },
    edit: t.edit && {editedAt: t.edit.at, inspectorName: name(t.edit.by)},
  };
}

function p0001(message: string) {
  return Object.assign(new Error(message), {code: 'P0001'});
}

beforeEach(() => {
  // Stores 1-2 belong to ownerA, store 3 to ownerB.
  db = new Map(
    [
      ticket(1, 1, 'open'),
      ticket(2, 1, 'changes_requested', {fixes: 1}),
      ticket(3, 3, 'open'),
      ticket(4, 2, 'open', {pendingExtension: true}),
      ticket(5, 1, 'resolved', {fixes: 1}),
      ticket(6, 1, 'withdrawn', {
        withdrawal: {
          at: '2026-11-03T15:00:00Z',
          by: users.inspector.id,
          reason: 'Duplicate',
        },
      }),
      // Overdue, never answered.
      ticket(7, 1, 'open', {deadline: '2000-01-10'}),
      ticket(8, 1, 'pending_review', {fixes: 1}),
    ].map((t) => [t.id, t]),
  );
  vi.mocked(storesDb.getStore).mockImplementation(
    async (id) => stores.find((store) => store.id === id) ?? null,
  );
  vi.mocked(ticketsDb.getTicket).mockImplementation(async (id) => {
    const t = db.get(id);
    return t ? toRecord(t) : null;
  });
  // The same checks as edit_finding in 008.
  vi.mocked(ticketsDb.editFinding).mockImplementation(
    async (ticketId, inspectorId, finding) => {
      const t = db.get(ticketId)!;
      if (t.status === 'withdrawn') throw p0001(WITHDRAWN);
      if (t.fixes > 0) throw p0001(RESPONDED);
      if (finding.deadline !== t.deadline && t.pendingExtension) {
        throw p0001(EXTENSION_WAITING);
      }
      Object.assign(t, finding, {
        edit: {at: '2026-11-15T15:00:00Z', by: inspectorId},
      });
    },
  );
  // The same checks as withdraw_finding in 008.
  vi.mocked(ticketsDb.withdrawFinding).mockImplementation(
    async (ticketId, inspectorId, reason) => {
      const t = db.get(ticketId)!;
      if (t.status === 'resolved') throw p0001(RESOLVED);
      if (t.status === 'withdrawn') throw p0001(ALREADY_WITHDRAWN);
      t.status = 'withdrawn';
      t.pendingExtension = false;
      t.withdrawal = {at: '2026-11-15T16:00:00Z', by: inspectorId, reason};
    },
  );
});

/** A YYYY-MM-DD date `days` from today in the app's time zone. */
function inDays(days: number): string {
  const date = new Date(`${today()}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const newFinding = {
  description: '  Raw chicken stored above salad  ',
  severity: 'high',
  deadline: '2999-03-01',
};

function edit(ticketId: number, user: UserKey, body: object = newFinding) {
  return request(app)
    .put(`/api/tickets/${ticketId}`)
    .set(asUser(user))
    .send(body);
}

function withdraw(ticketId: number, user: UserKey, body: object) {
  return request(app)
    .post(`/api/tickets/${ticketId}/withdraw`)
    .set(asUser(user))
    .send(body);
}

describe('PUT /api/tickets/:ticketId (story 30)', () => {
  it('changes the description, severity and deadline before any fix (AC 30.1)', async () => {
    const res = await edit(1, 'inspector');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      description: 'Raw chicken stored above salad',
      severity: 'high',
      deadline: '2999-03-01',
      edit: {editedAt: '2026-11-15T15:00:00Z', inspectorName: 'Ina Spector'},
    });
    expect(ticketsDb.editFinding).toHaveBeenCalledWith(1, users.inspector.id, {
      description: 'Raw chicken stored above salad',
      severity: 'high',
      deadline: '2999-03-01',
    });
  });

  it('lets any inspector edit, not only the one who recorded it (AC 30.1)', async () => {
    const res = await edit(1, 'inspector2');
    expect(res.status).toBe(200);
    expect(res.body.edit.inspectorName).toBe('Ivan Checks');
  });

  it('keeps an overdue deadline that is not changed (AC 30.1)', async () => {
    const res = await edit(7, 'inspector', {
      ...newFinding,
      deadline: '2000-01-10',
    });
    expect(res.status).toBe(200);
    expect(res.body.overdue).toBe(true);
  });

  it.each([
    [
      'a blank description',
      {description: '   '},
      'description',
      'Description is required',
    ],
    [
      'an unknown severity',
      {severity: 'urgent'},
      'severity',
      'Severity is required',
    ],
    [
      'a new deadline in the past',
      {deadline: inDays(-1)},
      'deadline',
      'Deadline cannot be in the past',
    ],
    [
      'a date that does not exist',
      {deadline: '2999-02-31'},
      'deadline',
      'Deadline must be a date',
    ],
  ])(
    'refuses %s, marks the field and saves nothing (AC 30.1)',
    async (_, change, field, message) => {
      const res = await edit(1, 'inspector', {...newFinding, ...change});
      expect(res.status).toBe(400);
      expect(res.body.fields).toEqual({[field]: message});
      expect(ticketsDb.editFinding).not.toHaveBeenCalled();
    },
  );

  it.each([
    [2, 'Changes requested'],
    [8, 'Pending review'],
    [5, 'Resolved'],
  ])(
    'refuses ticket %i (%s), which has a fix, with "The owner has already responded" (AC 30.2)',
    async (ticketId) => {
      const before = structuredClone(db.get(ticketId));
      const res = await edit(ticketId, 'inspector');
      expect(res.status).toBe(409);
      expect(res.body).toEqual({error: RESPONDED});
      expect(ticketsDb.editFinding).not.toHaveBeenCalled();
      expect(db.get(ticketId)).toEqual(before);
    },
  );

  it('passes on the refusal if a fix arrived in the meantime (AC 30.2)', async () => {
    vi.mocked(ticketsDb.editFinding).mockRejectedValueOnce(p0001(RESPONDED));
    const res = await edit(1, 'inspector');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: RESPONDED});
  });

  it('refuses a new deadline while an extension request waits', async () => {
    const res = await edit(4, 'inspector');
    expect(res.status).toBe(409);
    expect(res.body.fields).toEqual({deadline: EXTENSION_WAITING});
    expect(ticketsDb.editFinding).not.toHaveBeenCalled();
  });

  it('takes other changes while an extension request waits', async () => {
    const res = await edit(4, 'inspector', {...newFinding, deadline: DEADLINE});
    expect(res.status).toBe(200);
  });

  it('refuses to edit a withdrawn finding', async () => {
    const res = await edit(6, 'inspector');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: WITHDRAWN});
  });

  it.each([
    ["the store's owner", 'ownerA'],
    ["another store's owner", 'ownerB'],
  ] as const)(
    'refuses %s with "Access denied" and saves nothing (AC 30.4)',
    async (_, user) => {
      const res = await edit(1, user);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({error: 'Access denied'});
      expect(ticketsDb.editFinding).not.toHaveBeenCalled();
    },
  );

  it('sends 404 for a ticket that does not exist', async () => {
    const res = await edit(99, 'inspector');
    expect(res.status).toBe(404);
  });
});

describe('POST /api/tickets/:ticketId/withdraw (story 30)', () => {
  it('withdraws with the reason, and the ticket shows who, when and why (AC 30.3)', async () => {
    const res = await withdraw(1, 'inspector', {
      reason: '  Recorded at the wrong store  ',
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('withdrawn');
    expect(res.body.withdrawal).toEqual({
      withdrawnAt: '2026-11-15T16:00:00Z',
      inspectorName: 'Ina Spector',
      reason: 'Recorded at the wrong store',
    });
    expect(ticketsDb.withdrawFinding).toHaveBeenCalledWith(
      1,
      users.inspector.id,
      'Recorded at the wrong store',
    );
  });

  it('takes an overdue finding out of Overdue (AC 30.3)', async () => {
    const before = await request(app)
      .get('/api/tickets/7')
      .set(asUser('inspector'));
    expect(before.body.overdue).toBe(true);
    const res = await withdraw(7, 'inspector', {reason: 'Not a violation'});
    expect(res.body.overdue).toBe(false);
  });

  it('withdraws a finding that already has a fix (AC 30.3)', async () => {
    const res = await withdraw(8, 'inspector', {reason: 'Wrong store'});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('withdrawn');
  });

  it.each([undefined, '', '   '])(
    'refuses reason %j, marks it as required and saves nothing (AC 30.3)',
    async (reason) => {
      const res = await withdraw(1, 'inspector', {reason});
      expect(res.status).toBe(400);
      expect(res.body.fields).toEqual({reason: REASON_REQUIRED});
      expect(ticketsDb.withdrawFinding).not.toHaveBeenCalled();
      expect(db.get(1)!.status).toBe('open');
    },
  );

  it.each([
    [5, RESOLVED],
    [6, ALREADY_WITHDRAWN],
  ])('refuses ticket %i with "%s"', async (ticketId, message) => {
    const res = await withdraw(ticketId, 'inspector', {reason: 'x'});
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: message});
    expect(ticketsDb.withdrawFinding).not.toHaveBeenCalled();
  });

  it.each(['ownerA', 'ownerB'] as const)(
    'refuses %s with "Access denied" and withdraws nothing (AC 30.4)',
    async (user) => {
      const res = await withdraw(1, user, {reason: 'x'});
      expect(res.status).toBe(403);
      expect(res.body).toEqual({error: 'Access denied'});
      expect(ticketsDb.withdrawFinding).not.toHaveBeenCalled();
      expect(db.get(1)!.status).toBe('open');
    },
  );

  it('refuses a request that is not logged in', async () => {
    const res = await request(app)
      .post('/api/tickets/1/withdraw')
      .send({reason: 'x'});
    expect(res.status).toBe(401);
  });
});

describe('a withdrawn finding is closed (story 30)', () => {
  it('is not counted as open or overdue in a store summary (AC 30.3)', () => {
    const summary = summarizeStore(
      [
        {status: 'open', deadline: '2000-01-01'},
        {status: 'withdrawn', deadline: '2000-01-01'},
        {status: 'withdrawn', deadline: '2999-01-01'},
      ],
      [],
    );
    expect(summary).toMatchObject({openTickets: 1, overdueTickets: 1});
  });

  it('is never overdue (AC 30.3)', () => {
    expect(isOverdue('2000-01-01', 'withdrawn')).toBe(false);
    expect(isOverdue('2000-01-01', 'open')).toBe(true);
  });

  it('can be listed with the status filter', async () => {
    vi.mocked(ticketsDb.listTickets).mockResolvedValue([]);
    const res = await request(app)
      .get('/api/tickets?status=withdrawn')
      .set(asUser('inspector'));
    expect(res.status).toBe(200);
    expect(ticketsDb.listTickets).toHaveBeenCalledWith({
      storeIds: null,
      status: 'withdrawn',
    });
  });

  it.each([
    ['acknowledge', '/api/tickets/6/acknowledge', 'ownerA', {}],
    [
      'request an extension',
      '/api/tickets/6/extension-requests',
      'ownerA',
      {deadline: '2999-02-01', reason: 'Parts'},
    ],
  ] as const)(
    'refuses to %s on it with "This finding was withdrawn"',
    async (_, path, user, body) => {
      const res = await request(app).post(path).set(asUser(user)).send(body);
      expect(res.status).toBe(409);
      expect(res.body).toEqual({error: WITHDRAWN});
    },
  );

  it('refuses a fix for it', async () => {
    const res = await request(app)
      .post('/api/tickets/6/fixes')
      .set(asUser('ownerA'))
      .field('description', 'Fixed');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({error: 'This ticket is not waiting for a fix'});
  });
});

describe('editFinding and withdrawFinding (story 30)', () => {
  function fakeRpc() {
    const calls: unknown[][] = [];
    vi.mocked(getSupabaseAdmin).mockReturnValueOnce({
      rpc: async (...args: unknown[]) => {
        calls.push(args);
        return {error: null};
      },
    } as unknown as ReturnType<typeof getSupabaseAdmin>);
    return calls;
  }

  it('sends the ticket, inspector and new values to edit_finding (AC 30.1)', async () => {
    const actual = await vi.importActual<typeof ticketsDb>(
      '../src/db/tickets.js',
    );
    const calls = fakeRpc();
    await actual.editFinding(4, users.inspector.id, {
      description: 'Raw chicken',
      severity: 'high',
      deadline: '2999-03-01',
    });
    expect(calls).toEqual([
      [
        'edit_finding',
        {
          p_ticket_id: 4,
          p_inspector_id: users.inspector.id,
          p_description: 'Raw chicken',
          p_severity: 'high',
          p_deadline: '2999-03-01',
        },
      ],
    ]);
  });

  it('sends the ticket, inspector and reason to withdraw_finding (AC 30.3)', async () => {
    const actual = await vi.importActual<typeof ticketsDb>(
      '../src/db/tickets.js',
    );
    const calls = fakeRpc();
    await actual.withdrawFinding(4, users.inspector.id, 'Wrong store');
    expect(calls).toEqual([
      [
        'withdraw_finding',
        {
          p_ticket_id: 4,
          p_inspector_id: users.inspector.id,
          p_reason: 'Wrong store',
        },
      ],
    ]);
  });
});
