import {fireEvent, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspection, inspector, owner, stores, ticket} from '../test/users';
import type {InspectionSummary} from '../types';

/**
 * Store 1's inspections, newest first, as the server sends them; only 7 is
 * completed.
 */
const history: InspectionSummary[] = [
  {
    id: 8,
    startedAt: '2026-10-14T15:05:00.000Z',
    inspector: {firstName: 'Ivan', lastName: 'Checks'},
    findingCount: 2,
    completedAt: null,
    grade: null,
  },
  {
    id: 7,
    startedAt: '2026-09-30T15:00:00.000Z',
    inspector: {firstName: 'Jordan', lastName: 'Reyes'},
    findingCount: 1,
    completedAt: '2026-09-30T16:00:00.000Z',
    grade: {letter: 'A', passed: 9, counted: 10},
  },
];

describe('InspectionHistory', () => {
  it('lists every inspection of the store with date, inspector and findings, newest first (AC 14.1)', async () => {
    stubApi({'/api/stores/1': stores[0], '/api/stores/1/inspections': history});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    const list = await screen.findByRole('list', {name: 'Inspections'});
    const rows = within(list).getAllByRole('link');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('INS-0008');
    expect(rows[0]).toHaveTextContent('Oct 14, 2026');
    expect(rows[0]).toHaveTextContent('Ivan Checks');
    expect(rows[0]).toHaveTextContent('2 findings');
    expect(rows[1]).toHaveTextContent('INS-0007');
    expect(rows[1]).toHaveTextContent('Sep 30, 2026');
    expect(rows[1]).toHaveTextContent('Jordan Reyes');
    expect(rows[1]).toHaveTextContent('1 finding');
  });

  it('shows each inspection as Completed or In progress (AC 16.4)', async () => {
    stubApi({'/api/stores/1': stores[0], '/api/stores/1/inspections': history});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    const list = await screen.findByRole('list', {name: 'Inspections'});
    const rows = within(list).getAllByRole('link');
    expect(rows[0]).toHaveTextContent('In progress');
    expect(rows[0]).not.toHaveTextContent('Completed');
    expect(rows[1]).toHaveTextContent('Completed');
    expect(rows[1]).not.toHaveTextContent('In progress');
  });

  it("shows each completed row's own grade and none on the row in progress (AC 24.6)", async () => {
    stubApi({
      '/api/stores/1': stores[0],
      '/api/stores/1/inspections': [
        ...history,
        {
          id: 6,
          startedAt: '2026-09-02T15:00:00.000Z',
          inspector: {firstName: 'Jordan', lastName: 'Reyes'},
          findingCount: 3,
          completedAt: '2026-09-02T16:00:00.000Z',
          grade: {letter: 'C', passed: 7, counted: 10},
        },
      ],
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    const list = await screen.findByRole('list', {name: 'Inspections'});
    const rows = within(list).getAllByRole('link');
    expect(within(rows[0]).queryByRole('img')).not.toBeInTheDocument();
    expect(rows[0]).not.toHaveTextContent('items passed');
    expect(within(rows[1]).getByRole('img', {name: 'Grade A'})).toBeVisible();
    expect(rows[1]).toHaveTextContent('9 of 10 items passed');
    expect(within(rows[2]).getByRole('img', {name: 'Grade C'})).toBeVisible();
    expect(rows[2]).toHaveTextContent('7 of 10 items passed');
  });

  it("shows the owner their own store's inspection history (AC 14.3)", async () => {
    stubApi({'/api/stores/1': stores[0], '/api/stores/1/inspections': history});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    const list = await screen.findByRole('list', {name: 'Inspections'});
    expect(within(list).getAllByRole('link')).toHaveLength(2);
  });

  it('shows "No inspections yet" for a store with no inspections (AC 14.5)', async () => {
    stubApi({'/api/stores/2': stores[1], '/api/stores/2/inspections': []});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/2'});
    expect(await screen.findByText('No inspections yet')).toBeInTheDocument();
    expect(
      screen.queryByRole('list', {name: 'Inspections'}),
    ).not.toBeInTheDocument();
  });

  it("shows the server's message when the history cannot be loaded", async () => {
    stubApi({
      '/api/stores/1': stores[0],
      '/api/stores/1/summary': {
        openTickets: 0,
        overdueTickets: 0,
        lastInspection: null,
        lastCompleted: null,
      },
      '/api/tickets': [],
      '/api/stores/1/inspections': Response.json(
        {error: 'Internal server error'},
        {status: 500},
      ),
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Internal server error',
    );
    expect(screen.getByText('1 Main St')).toBeInTheDocument();
  });

  it('opens a past inspection from the history and shows its findings with their status (AC 14.2)', async () => {
    stubApi({
      '/api/stores/1': stores[0],
      '/api/stores/1/inspections': history,
      '/api/inspections/7': {
        ...inspection,
        tickets: [
          ticket,
          {
            ...ticket,
            id: 13,
            description: 'No soap at hand sink',
            status: 'resolved',
          },
        ],
      },
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    fireEvent.click(await screen.findByRole('link', {name: /INS-0007/}));
    const first = (
      await screen.findByText('Raw chicken stored above salad')
    ).closest('li')!;
    expect(first).toHaveTextContent('Open');
    const second = screen.getByText('No soap at hand sink').closest('li')!;
    expect(second).toHaveTextContent('Resolved');
  });

  it('shows "Access denied" and asks for no history of another owner\'s store (AC 14.4)', async () => {
    const fetch = stubApi({
      '/api/stores/3': Response.json({error: 'Access denied'}, {status: 403}),
      '/api/stores/3/inspections': history,
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/3'});
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(fetch).not.toHaveBeenCalledWith(
      '/api/stores/3/inspections',
      expect.anything(),
    );
    expect(screen.queryByText(/INS-/)).not.toBeInTheDocument();
  });
});
