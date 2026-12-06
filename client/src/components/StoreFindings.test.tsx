import {screen, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner, stores} from '../test/users';
import type {TicketSummary} from '../types';

function finding(
  id: number,
  description: string,
  more: Partial<TicketSummary> = {},
): TicketSummary {
  return {
    id,
    description,
    severity: 'medium',
    deadline: '2099-01-15',
    status: 'open',
    overdue: false,
    store: {id: 1, name: 'Main St Diner'},
    reinspectionId: null,
    ...more,
  };
}

/** Every ticket the server sends, earliest deadline first. */
const tickets: TicketSummary[] = [
  finding(11, 'Walk-in cooler above 41F', {
    severity: 'high',
    deadline: '2026-11-20',
    overdue: true,
  }),
  finding(14, 'Mop sink blocked', {store: {id: 2, name: 'Westport Cafe'}}),
  finding(12, 'Raw chicken stored above salad', {status: 'pending_review'}),
  finding(13, 'No soap at hand sink', {status: 'resolved'}),
  finding(15, 'Cracked floor tile', {status: 'withdrawn'}),
];

function openStore(answer: unknown, user = inspector) {
  stubApi({'/api/stores/1': stores[0], '/api/tickets': answer});
  renderWithAuth(<AppRoutes />, {user, route: '/stores/1'});
}

describe('StoreFindings', () => {
  // Dates in the current year leave the year out.
  beforeEach(() => {
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2026-12-05T12:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it("lists only this store's findings that are not resolved or withdrawn", async () => {
    openStore(tickets);
    const list = await screen.findByRole('list', {name: 'Open findings'});
    const rows = within(list).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/tickets/11',
      '/tickets/12',
    ]);
    expect(rows[0]).toHaveTextContent('Walk-in cooler above 41F');
    expect(rows[0]).toHaveTextContent('High');
    expect(rows[0]).toHaveTextContent('Open');
    expect(rows[0]).toHaveTextContent('Overdue since Nov 20');
    expect(rows[0]).toHaveTextContent('T-0011');
    expect(rows[1]).toHaveTextContent('Pending review');
    expect(rows[1]).toHaveTextContent('Due Jan 15, 2099');
  });

  it('counts the open findings and flags the overdue ones', async () => {
    openStore(tickets, owner);
    const panel = (
      await screen.findByRole('heading', {name: /^Open findings/})
    ).closest('section')!;
    expect(
      await within(panel).findByRole('heading', {name: 'Open findings 2'}),
    ).toBeVisible();
    expect(within(panel).getByText('1 overdue')).toBeVisible();
  });

  it('says so when the store has no open findings', async () => {
    openStore(tickets.slice(1).filter((t) => t.id !== 12));
    expect(await screen.findByText('No open findings.')).toBeInTheDocument();
    expect(
      screen.queryByRole('list', {name: 'Open findings'}),
    ).not.toBeInTheDocument();
  });

  it("shows the server's message when the findings cannot be loaded", async () => {
    openStore(Response.json({error: 'Internal server error'}, {status: 500}));
    const panel = (
      await screen.findByRole('heading', {name: /^Open findings/})
    ).closest('section')!;
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Internal server error',
    );
  });
});
