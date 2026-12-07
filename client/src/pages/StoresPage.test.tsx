import {fireEvent, screen, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import type {StoreSummary} from '../types';
import {inspector, owner, stores} from '../test/users';
import {atDesktopWidth} from '../test/viewport';

/** Store 1 graded B with 2 overdue, store 2 mid-inspection, store 3 new. */
const summaries: Record<string, StoreSummary> = {
  '/api/stores/1/summary': {
    openTickets: 3,
    overdueTickets: 2,
    lastInspection: {
      id: 7,
      startedAt: '2026-10-14T14:05:00.000Z',
      completedAt: '2026-10-14T15:00:00.000Z',
    },
    lastCompleted: {
      id: 7,
      completedAt: '2026-10-14T15:00:00.000Z',
      grade: {letter: 'B', passed: 8, counted: 10},
    },
  },
  '/api/stores/2/summary': {
    openTickets: 1,
    overdueTickets: 0,
    lastInspection: {
      id: 9,
      startedAt: '2026-11-02T14:05:00.000Z',
      completedAt: null,
    },
    lastCompleted: null,
  },
  '/api/stores/3/summary': {
    openTickets: 0,
    overdueTickets: 0,
    lastInspection: null,
    lastCompleted: null,
  },
};

describe('StoresPage', () => {
  it('lists every store with its name and address for an inspector (AC 2.1)', async () => {
    stubApi({'/api/stores': stores});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    expect(await screen.findByText('3 stores')).toBeInTheDocument();
    expect(screen.getByText('All stores')).toBeInTheDocument();
    for (const store of stores) {
      const row = screen.getByRole('link', {name: new RegExp(store.name)});
      expect(within(row).getByText(store.address)).toBeInTheDocument();
    }
  });

  it("opens a store's detail page when it is chosen (AC 2.2)", async () => {
    stubApi({'/api/stores': stores, '/api/stores/3': stores[2]});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    fireEvent.click(await screen.findByRole('link', {name: /River Market/}));
    expect(
      await screen.findByRole('heading', {name: 'River Market'}),
    ).toBeInTheDocument();
    expect(screen.getByText('S-0003')).toBeInTheDocument();
    expect(screen.getByText('3 River Rd')).toBeInTheDocument();
  });

  it('shows an owner only the stores the server sends, as their own (AC 2.3)', async () => {
    const fetch = stubApi({'/api/stores': stores.slice(0, 2)});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    expect(await screen.findByText('2 stores')).toBeInTheDocument();
    expect(screen.getByText('Your stores')).toBeInTheDocument();
    expect(screen.queryByText('All stores')).not.toBeInTheDocument();
    expect(screen.queryByText('River Market')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/stores', expect.anything());
  });

  it('shows "No stores" when there are none (AC 2.4)', async () => {
    stubApi({'/api/stores': []});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    expect(await screen.findByText('No stores')).toBeInTheDocument();
    expect(
      document.querySelector('a[href^="/stores/"]:not([href="/stores/new"])'),
    ).toBeNull();
  });

  it('lands a new owner with no stores on "No stores yet" (AC 22.6)', async () => {
    stubApi({'/api/stores': []});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/'});
    expect(
      await screen.findByRole('heading', {name: 'Stores'}),
    ).toBeInTheDocument();
    expect(await screen.findByText('No stores yet')).toBeInTheDocument();
    expect(
      screen.getByText('No stores are linked to your account yet.'),
    ).toBeInTheDocument();
  });

  it("shows the server's message when the list cannot load", async () => {
    stubApi({
      '/api/stores': Response.json(
        {error: 'Internal server error'},
        {status: 500},
      ),
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Internal server error',
    );
  });

  it('shows an inspector an Add store button that opens the form (AC 23.1)', async () => {
    stubApi({'/api/stores': stores, '/api/users/store-owners': [owner]});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    fireEvent.click(await screen.findByRole('link', {name: 'Add store'}));
    expect(
      await screen.findByRole('heading', {name: 'Add store'}),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('combobox', {name: /^Owner/}),
    ).toBeInTheDocument();
  });

  it('shows Add store only to inspectors (AC 23.6)', async () => {
    stubApi({'/api/stores': stores.slice(0, 2)});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    expect(await screen.findByText('2 stores')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', {name: 'Add store'}),
    ).not.toBeInTheDocument();
  });

  it('shows grey rows while the list loads', () => {
    stubApi({'/api/stores': () => new Promise(() => {})});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    expect(screen.getByRole('status', {name: 'Loading'})).toBeInTheDocument();
  });
});

describe('StoresPage rows', () => {
  // Phone rows leave out this year's year, so the year is fixed.
  beforeEach(() => {
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2026-12-05T12:00:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function row(name: string) {
    return screen.getByRole('link', {name: new RegExp(name)});
  }

  it('fills in each row from its summary on a phone', async () => {
    stubApi({'/api/stores': stores, ...summaries});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    expect(await screen.findByText('2 overdue')).toBeInTheDocument();
    const diner = row('Main St Diner');
    expect(within(diner).getByRole('img', {name: 'Grade B'})).toBeVisible();
    expect(within(diner).getByText('Oct 14')).toBeInTheDocument();
    expect(within(diner).getByText('2 overdue')).toBeInTheDocument();
    expect(diner.closest('li')).toHaveAttribute('data-edge', 'overdue');

    const cafe = row('Westport Cafe');
    expect(within(cafe).getByRole('img', {name: 'Not graded'})).toBeVisible();
    expect(within(cafe).getByText('In progress')).toBeInTheDocument();
    expect(within(cafe).getByText('1 open')).toBeInTheDocument();
    expect(cafe.closest('li')).not.toHaveAttribute('data-edge');

    const market = row('River Market');
    expect(within(market).getByText('Not inspected yet')).toBeInTheDocument();
    expect(within(market).getByText('0 open')).toBeInTheDocument();
  });

  it('shows the same in a table on a desktop', async () => {
    atDesktopWidth();
    stubApi({'/api/stores': stores, ...summaries});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    const table = await screen.findByRole('table', {name: 'Stores'});
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Grade', 'Store', 'Open findings', 'Overdue', 'Last inspected']);
    await within(table).findByText('Oct 14, 2026');
    const diner = row('Main St Diner').closest('tr')!;
    expect(
      within(diner)
        .getAllByRole('cell')
        .map((td) => td.textContent),
    ).toEqual(['B', 'Main St Diner1 Main St', '3', '2', 'Oct 14, 2026']);
    expect(diner).toHaveAttribute('data-edge', 'overdue');
    expect(within(diner).getByRole('img', {name: 'Grade B'})).toBeVisible();
    expect(row('Main St Diner')).toHaveAttribute('href', '/stores/1');
    const cafe = row('Westport Cafe').closest('tr')!;
    expect(within(cafe).getByText('In progress')).toBeInTheDocument();
  });

  it('keeps the other rows when one summary fails', async () => {
    stubApi({
      '/api/stores': stores,
      ...summaries,
      '/api/stores/2/summary': Response.json(
        {error: 'Internal server error'},
        {status: 500},
      ),
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    await screen.findByText('2 overdue');
    expect(
      await within(row('Westport Cafe')).findByText('Summary not available'),
    ).toBeInTheDocument();
    expect(
      within(row('Main St Diner')).getByText('2 overdue'),
    ).toBeInTheDocument();
    expect(within(row('Westport Cafe')).getByText('2 West St')).toBeVisible();
  });
});
