import request from 'supertest';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as inspectionsDb from '../src/db/inspections.js';
import * as storesDb from '../src/db/stores.js';
import * as ticketsDb from '../src/db/tickets.js';
import type {InspectionSummary, Ticket} from '../src/db/types.js';
import {getSupabaseAdmin} from '../src/lib/supabase.js';
import {asUser} from './helpers/auth.js';
import {stores, users} from './helpers/users.js';

vi.mock('../src/db/stores.js');
vi.mock('../src/db/tickets.js');

/**
 * Inspection 8, then the older inspection 7, newest first; only 7 is
 * completed.
 */
const history: InspectionSummary[] = [
  {
    id: 8,
    startedAt: '2026-10-14T14:05:00.000Z',
    inspector: {firstName: 'Ivan', lastName: 'Checks'},
    findingCount: 2,
    completedAt: null,
    grade: null,
  },
  {
    id: 7,
    startedAt: '2026-09-30T15:00:00.000Z',
    inspector: {firstName: 'Ina', lastName: 'Spector'},
    findingCount: 1,
    completedAt: '2026-09-30T16:00:00.000Z',
    grade: {letter: 'A', passed: 9, counted: 10},
  },
];

/** Answers for a checklist of 10 items: `pass` Passes, then Fails. */
const answers = (pass: number) =>
  Array.from({length: 10}, (_, i) => ({answer: i < pass ? 'pass' : 'fail'}));

beforeEach(() => {
  vi.mocked(storesDb.getStore).mockImplementation(
    async (id) => stores.find((store) => store.id === id) ?? null,
  );
});

describe('GET /api/stores/:storeId/inspections (story 14)', () => {
  // Only this block fakes listInspectionsForStore; the query tests below use
  // the real one.
  afterEach(() => {
    vi.mocked(inspectionsDb.listInspectionsForStore).mockRestore();
  });

  beforeEach(() => {
    vi.spyOn(inspectionsDb, 'listInspectionsForStore').mockResolvedValue(
      history,
    );
  });

  it.each(['inspector', 'inspector2'] as const)(
    "lists a store's inspections with date, inspector and number of findings for any inspector (AC 14.1)",
    async (user) => {
      const res = await request(app)
        .get('/api/stores/3/inspections')
        .set(asUser(user));
      expect(res.status).toBe(200);
      expect(res.body).toEqual(history);
      expect(inspectionsDb.listInspectionsForStore).toHaveBeenCalledWith(3);
    },
  );

  it("lists the owner's own store's inspections (AC 14.3)", async () => {
    const res = await request(app)
      .get('/api/stores/1/inspections')
      .set(asUser('ownerA'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual(history);
    expect(inspectionsDb.listInspectionsForStore).toHaveBeenCalledWith(1);
  });

  it("refuses another owner's store history and sends no inspection (AC 14.4)", async () => {
    const res = await request(app)
      .get('/api/stores/3/inspections')
      .set(asUser('ownerA'));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({error: 'Access denied'});
    expect(inspectionsDb.listInspectionsForStore).not.toHaveBeenCalled();
  });

  it('sends whether each inspection is completed (AC 16.4)', async () => {
    const res = await request(app)
      .get('/api/stores/1/inspections')
      .set(asUser('ownerA'));
    expect(res.status).toBe(200);
    expect(
      res.body.map((row: InspectionSummary) => [row.id, row.completedAt]),
    ).toEqual([
      [8, null],
      [7, '2026-09-30T16:00:00.000Z'],
    ]);
  });

  it('is an empty list for a store with no inspections (AC 14.5)', async () => {
    vi.mocked(inspectionsDb.listInspectionsForStore).mockResolvedValueOnce([]);
    const res = await request(app)
      .get('/api/stores/2/inspections')
      .set(asUser('inspector'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it.each([{}, {Authorization: 'Bearer nonsense'}])(
    'refuses a history request that is not logged in and sends no inspection',
    async (headers) => {
      const res = await request(app)
        .get('/api/stores/1/inspections')
        .set(headers);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({error: 'Not logged in'});
      expect(inspectionsDb.listInspectionsForStore).not.toHaveBeenCalled();
    },
  );

  it("refuses another owner's history and sends no grade (AC 24.7)", async () => {
    const res = await request(app)
      .get('/api/stores/1/inspections')
      .set(asUser('ownerB'));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({error: 'Access denied'});
    expect(inspectionsDb.listInspectionsForStore).not.toHaveBeenCalled();
  });

  it('sends "Store not found" and no inspection for a store that does not exist', async () => {
    const res = await request(app)
      .get('/api/stores/99/inspections')
      .set(asUser('inspector'));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({error: 'Store not found'});
    expect(inspectionsDb.listInspectionsForStore).not.toHaveBeenCalled();
  });

  it('refuses a store ID that is not a number and sends no inspection', async () => {
    const res = await request(app)
      .get('/api/stores/abc/inspections')
      .set(asUser('inspector'));
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid ID');
    expect(inspectionsDb.listInspectionsForStore).not.toHaveBeenCalled();
  });
});

describe('listInspectionsForStore query', () => {
  /** A fake Supabase query that records each call and returns `rows`. */
  function fakeQuery(rows: unknown[]) {
    const calls: [string, ...unknown[]][] = [];
    const query: Record<string, unknown> = {};
    for (const name of ['from', 'select', 'eq', 'order']) {
      query[name] = (...args: unknown[]) => {
        calls.push([name, ...args]);
        return query;
      };
    }
    query.overrideTypes = async () => ({data: rows, error: null});
    vi.mocked(getSupabaseAdmin).mockReturnValueOnce(
      query as unknown as ReturnType<typeof getSupabaseAdmin>,
    );
    return calls;
  }

  it('asks the database for the newest inspection first (AC 14.1)', async () => {
    const calls = fakeQuery([
      {
        inspection_id: 8,
        started_at: '2026-10-14T14:05:00.000Z',
        inspector: {first_name: 'Ivan', last_name: 'Checks'},
        ticket: [
          {severity: 'low', status: 'open'},
          {severity: 'high', status: 'open'},
        ],
        completed_at: null,
        checklist_answer: answers(10),
      },
    ]);
    const result = await inspectionsDb.listInspectionsForStore(3);
    expect(calls).toContainEqual(['eq', 'store_id', 3]);
    const orders = calls.filter(([name]) => name === 'order');
    expect(orders).toEqual([
      ['order', 'started_at', {ascending: false}],
      ['order', 'inspection_id', {ascending: false}],
    ]);
    expect(result).toEqual([history[0]]);
  });

  it("asks the database for each inspection's answers and finding severities and statuses (AC 24.6)", async () => {
    const calls = fakeQuery([]);
    await inspectionsDb.listInspectionsForStore(3);
    expect(calls).toContainEqual([
      'select',
      'inspection_id, started_at, inspector:app_user(first_name, last_name), ticket(severity, status), completed_at, checklist_answer(answer)',
    ]);
  });

  it("sends each completed inspection's grade and none for one in progress (AC 24.6)", async () => {
    const row = {
      started_at: '2026-10-14T14:05:00.000Z',
      inspector: {first_name: 'Ina', last_name: 'Spector'},
    };
    fakeQuery([
      {
        ...row,
        inspection_id: 9,
        ticket: [],
        completed_at: null,
        checklist_answer: answers(10),
      },
      {
        ...row,
        inspection_id: 8,
        ticket: [{severity: 'high', status: 'open'}],
        completed_at: '2026-10-14T15:00:00.000Z',
        checklist_answer: answers(10),
      },
      {
        ...row,
        inspection_id: 7,
        ticket: [],
        completed_at: '2026-09-30T16:00:00.000Z',
        checklist_answer: answers(8),
      },
    ]);
    const result = await inspectionsDb.listInspectionsForStore(1);
    expect(result.map((r) => [r.id, r.grade])).toEqual([
      [9, null],
      [8, {letter: 'C', passed: 10, counted: 10}],
      [7, {letter: 'B', passed: 8, counted: 10}],
    ]);
  });

  it('does not cap the grade for a withdrawn High finding (AC 30.3)', async () => {
    const row = {
      started_at: '2026-10-14T14:05:00.000Z',
      inspector: {first_name: 'Ina', last_name: 'Spector'},
      completed_at: '2026-10-14T15:00:00.000Z',
      checklist_answer: answers(9),
    };
    fakeQuery([
      {
        ...row,
        inspection_id: 8,
        ticket: [{severity: 'high', status: 'withdrawn'}],
      },
      {
        ...row,
        inspection_id: 7,
        ticket: [
          {severity: 'high', status: 'withdrawn'},
          {severity: 'high', status: 'resolved'},
        ],
      },
    ]);
    const result = await inspectionsDb.listInspectionsForStore(1);
    expect(result.map((r) => [r.id, r.grade])).toEqual([
      [8, {letter: 'A', passed: 9, counted: 10}],
      [7, {letter: 'C', passed: 9, counted: 10}],
    ]);
  });

  it('leaves withdrawn findings out of the finding count (AC 30.3)', async () => {
    const row = {
      started_at: '2026-10-14T14:05:00.000Z',
      inspector: {first_name: 'Ina', last_name: 'Spector'},
      completed_at: null,
      checklist_answer: answers(10),
    };
    fakeQuery([
      {
        ...row,
        inspection_id: 8,
        ticket: [
          {severity: 'low', status: 'open'},
          {severity: 'medium', status: 'withdrawn'},
          {severity: 'high', status: 'resolved'},
        ],
      },
      {
        ...row,
        inspection_id: 7,
        ticket: [{severity: 'low', status: 'withdrawn'}],
      },
    ]);
    const result = await inspectionsDb.listInspectionsForStore(1);
    expect(result.map((r) => [r.id, r.findingCount])).toEqual([
      [8, 2],
      [7, 0],
    ]);
  });

  it("asks the database for each inspection's completion time (AC 16.4)", async () => {
    const calls = fakeQuery([
      {
        inspection_id: 7,
        started_at: '2026-09-30T15:00:00.000Z',
        inspector: {first_name: 'Ina', last_name: 'Spector'},
        ticket: [{severity: 'medium', status: 'open'}],
        completed_at: '2026-09-30T16:00:00.000Z',
        checklist_answer: answers(9),
      },
    ]);
    const result = await inspectionsDb.listInspectionsForStore(1);
    expect(calls).toContainEqual([
      'select',
      expect.stringContaining('completed_at'),
    ]);
    expect(result).toEqual([history[1]]);
  });
});

describe('GET /api/inspections/:inspectionId (story 14)', () => {
  afterEach(() => {
    vi.mocked(inspectionsDb.getInspection).mockRestore();
  });

  it("opens a past inspection with each finding's status for the store's owner (AC 14.2)", async () => {
    const finding: Ticket = {
      id: 12,
      description: 'Raw chicken stored above salad',
      severity: 'high',
      deadline: '2026-10-07',
      recordedAt: '2026-09-30T15:10:00.000Z',
      status: 'open',
      inspectionId: 7,
    };
    const fixed: Ticket = {
      ...finding,
      id: 13,
      description: 'No soap at hand sink',
      status: 'resolved',
    };
    vi.mocked(storesDb.storeIdForInspection).mockResolvedValue(1);
    vi.spyOn(inspectionsDb, 'getInspection').mockResolvedValue({
      id: 7,
      startedAt: '2026-09-30T15:00:00.000Z',
      storeId: 1,
      inspectorId: users.inspector.id,
      completedAt: null,
    });
    vi.mocked(ticketsDb.listTicketsForInspection).mockResolvedValue([
      finding,
      fixed,
    ]);
    const res = await request(app)
      .get('/api/inspections/7')
      .set(asUser('ownerA'));
    expect(res.status).toBe(200);
    expect(
      res.body.tickets.map((t: {id: number; status: string}) => [
        t.id,
        t.status,
      ]),
    ).toEqual([
      [12, 'open'],
      [13, 'resolved'],
    ]);
  });
});
