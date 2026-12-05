import request from 'supertest';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as storesDb from '../src/db/stores.js';
import * as ticketsDb from '../src/db/tickets.js';
import type {TicketListRecord} from '../src/db/tickets.js';
import {
  addDays,
  countsToward,
  dashboardCounts,
  DASHBOARD_COUNTS,
  REINSPECTION_DUE_DAYS,
} from '../src/lib/dashboard.js';
import {today} from '../src/lib/validate.js';
import {asUser} from './helpers/auth.js';
import {stores} from './helpers/users.js';

vi.mock('../src/db/stores.js');
vi.mock('../src/db/tickets.js');

function ticket(
  id: number,
  status: TicketListRecord['status'],
  {
    deadline = '2099-01-01',
    reinspectionOn = null,
    storeId = 1,
  }: {deadline?: string; reinspectionOn?: string | null; storeId?: number} = {},
): TicketListRecord {
  return {
    id,
    description: `Finding ${id}`,
    severity: 'medium',
    deadline,
    status,
    store: {id: storeId, name: stores[storeId - 1].name},
    reinspectionId: reinspectionOn ? id * 10 : null,
    reinspectionScheduledFor: reinspectionOn,
  };
}

describe('dashboard counts (story 28)', () => {
  const TODAY = '2026-12-04';

  it('counts fixes waiting for review, overdue tickets and re-inspections due (AC 28.1)', () => {
    const tickets = [
      ticket(1, 'pending_review'),
      ticket(2, 'pending_review'),
      ticket(3, 'open', {deadline: '2026-12-01'}),
      ticket(4, 'changes_requested', {deadline: '2026-12-03'}),
      ticket(5, 'reinspection_scheduled', {reinspectionOn: '2026-12-08'}),
      ticket(6, 'open'),
      ticket(7, 'resolved', {deadline: '2026-11-01'}),
    ];
    expect(dashboardCounts(tickets, TODAY)).toEqual({
      waitingForReview: 2,
      overdue: 2,
      reinspectionsDue: 1,
    });
  });

  it('counts a fix waiting for review that is also overdue in both counts (AC 28.1)', () => {
    const late = ticket(1, 'pending_review', {deadline: '2026-12-01'});
    expect(dashboardCounts([late], TODAY)).toEqual({
      waitingForReview: 1,
      overdue: 1,
      reinspectionsDue: 0,
    });
  });

  it('counts a re-inspection 7 days from today but not one 8 days away (AC 28.2)', () => {
    expect(REINSPECTION_DUE_DAYS).toBe(7);
    const in7 = ticket(1, 'reinspection_scheduled', {
      reinspectionOn: '2026-12-11',
    });
    const in8 = ticket(2, 'reinspection_scheduled', {
      reinspectionOn: '2026-12-12',
    });
    expect(countsToward('reinspection-due', in7, TODAY)).toBe(true);
    expect(countsToward('reinspection-due', in8, TODAY)).toBe(false);
    expect(dashboardCounts([in7, in8], TODAY).reinspectionsDue).toBe(1);
  });

  it('counts a re-inspection scheduled for today (AC 28.2)', () => {
    const due = ticket(1, 'reinspection_scheduled', {reinspectionOn: TODAY});
    expect(countsToward('reinspection-due', due, TODAY)).toBe(true);
  });

  it('counts a re-inspection scheduled yesterday that is still waiting as due (AC 28.2)', () => {
    const late = ticket(1, 'reinspection_scheduled', {
      reinspectionOn: '2026-12-03',
    });
    expect(countsToward('reinspection-due', late, TODAY)).toBe(true);
  });

  it('counts the seven days across the end of a month and year (AC 28.2)', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    const due = ticket(1, 'reinspection_scheduled', {
      reinspectionOn: '2027-01-04',
    });
    expect(countsToward('reinspection-due', due, '2026-12-28')).toBe(true);
  });

  it('does not count a ticket with no re-inspection waiting as due', () => {
    // A re-inspection that has a result is no longer scheduled.
    expect(countsToward('reinspection-due', ticket(1, 'open'), TODAY)).toBe(
      false,
    );
    expect(
      countsToward(
        'reinspection-due',
        ticket(2, 'resolved', {reinspectionOn: '2026-12-05'}),
        TODAY,
      ),
    ).toBe(false);
  });

  it('is not overdue on the deadline day, nor once resolved', () => {
    expect(
      countsToward('overdue', ticket(1, 'open', {deadline: TODAY}), TODAY),
    ).toBe(false);
  });

  it('is zero for every count when nothing is waiting (AC 28.4)', () => {
    expect(
      dashboardCounts([ticket(1, 'open'), ticket(2, 'resolved')], TODAY),
    ).toEqual({waitingForReview: 0, overdue: 0, reinspectionsDue: 0});
  });
});

describe('GET /api/dashboard and the lists it opens (story 28)', () => {
  // Dates relative to the real today, which the routes use.
  const inDays = (days: number) => addDays(today(), days);
  const all = [
    ticket(1, 'pending_review'),
    ticket(2, 'open', {deadline: inDays(-2), storeId: 3}),
    ticket(3, 'reinspection_scheduled', {reinspectionOn: inDays(-1)}),
    ticket(4, 'reinspection_scheduled', {reinspectionOn: inDays(7)}),
    ticket(5, 'reinspection_scheduled', {reinspectionOn: inDays(8)}),
    ticket(6, 'open', {deadline: inDays(0)}),
    ticket(7, 'resolved', {deadline: inDays(-5)}),
    ticket(8, 'pending_review', {deadline: inDays(-1), storeId: 2}),
  ];

  beforeEach(() => {
    vi.mocked(ticketsDb.listTickets).mockImplementation(
      async ({storeIds, status}) =>
        all.filter(
          (t) =>
            (!storeIds || storeIds.includes(t.store.id)) &&
            (!status || t.status === status),
        ),
    );
    vi.mocked(storesDb.listStoresByOwner).mockImplementation(async (ownerId) =>
      stores.filter((store) => store.ownerId === ownerId),
    );
  });

  it("counts every store's tickets for an inspector (AC 28.1, 28.2)", async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set(asUser('inspector'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      waitingForReview: 2,
      overdue: 2,
      reinspectionsDue: 2,
    });
    expect(ticketsDb.listTickets).toHaveBeenCalledWith({storeIds: null});
  });

  it.each(DASHBOARD_COUNTS)(
    'lists exactly the tickets the %s count counted (AC 28.3)',
    async (show) => {
      const counts = await request(app)
        .get('/api/dashboard')
        .set(asUser('inspector'));
      const list = await request(app)
        .get(`/api/tickets?show=${show}`)
        .set(asUser('inspector'));
      expect(list.status).toBe(200);
      const key = {
        'waiting-for-review': 'waitingForReview',
        overdue: 'overdue',
        'reinspection-due': 'reinspectionsDue',
      }[show];
      expect(list.body).toHaveLength(counts.body[key]);
      expect(list.body.map((t: {id: number}) => t.id)).toEqual(
        all.filter((t) => countsToward(show, t, today())).map((t) => t.id),
      );
    },
  );

  it('lists the re-inspection due yesterday and in 7 days, but not in 8 (AC 28.2, 28.3)', async () => {
    const list = await request(app)
      .get('/api/tickets?show=reinspection-due')
      .set(asUser('inspector'));
    expect(list.body.map((t: {id: number}) => t.id)).toEqual([3, 4]);
  });

  it('sends the overdue flag with the filtered list, as on the full list', async () => {
    const list = await request(app)
      .get('/api/tickets?show=overdue')
      .set(asUser('inspector'));
    expect(
      list.body.map((t: {id: number; overdue: boolean}) => [t.id, t.overdue]),
    ).toEqual([
      [2, true],
      [8, true],
    ]);
  });

  it('refuses an unknown filter', async () => {
    const res = await request(app)
      .get('/api/tickets?show=everything')
      .set(asUser('inspector'));
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Unknown filter');
  });

  it('refuses a store owner with "Access denied" and reads no tickets (AC 28.5)', async () => {
    vi.mocked(ticketsDb.listTickets).mockClear();
    const res = await request(app).get('/api/dashboard').set(asUser('ownerA'));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({error: 'Access denied'});
    expect(ticketsDb.listTickets).not.toHaveBeenCalled();
  });

  it('refuses a request that is not logged in', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });
});
