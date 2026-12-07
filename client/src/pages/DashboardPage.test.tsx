import {fireEvent, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';
import type {TicketSummary} from '../types';

function summary(id: number, description: string): TicketSummary {
  return {
    id,
    description,
    severity: 'medium',
    deadline: '2026-11-20',
    status: 'open',
    overdue: true,
    store: {id: 1, name: 'Main St Diner'},
    reinspectionId: null,
    reinspectionScheduledFor: null,
  };
}

const counts = {waitingForReview: 2, overdue: 1, reinspectionsDue: 3};

describe('inspector dashboard (story 28)', () => {
  it('shows the number of fixes waiting for review, overdue tickets and re-inspections due (AC 28.1)', async () => {
    stubApi({'/api/dashboard': counts});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
    expect(
      await screen.findByRole('link', {name: /^2\s*Fixes waiting for review/}),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {name: /^1\s*Overdue tickets/}),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {name: /^3\s*Re-inspections due/}),
    ).toBeInTheDocument();
  });

  it('says re-inspections due covers the next 7 days and late ones (AC 28.2)', async () => {
    stubApi({'/api/dashboard': counts});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
    const link = await screen.findByRole('link', {name: /Re-inspections due/});
    expect(link).toHaveTextContent('In the next 7 days, or already late');
  });

  it.each([
    ['Fixes waiting for review', 'waiting-for-review'],
    ['Overdue tickets', 'overdue'],
    ['Re-inspections due', 'reinspection-due'],
  ])(
    'links the %s count to the ticket list showing only those tickets (AC 28.3)',
    async (label, show) => {
      stubApi({'/api/dashboard': counts});
      renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
      expect(
        await screen.findByRole('link', {name: new RegExp(label)}),
      ).toHaveAttribute('href', `/tickets?show=${show}`);
    },
  );

  it('opens the ticket list showing only the tickets in that count (AC 28.3)', async () => {
    const fetch = stubApi({
      '/api/dashboard': counts,
      '/api/tickets?show=overdue': [summary(4, 'Cooler at 48°F')],
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
    fireEvent.click(await screen.findByRole('link', {name: /Overdue tickets/}));
    expect(await screen.findByText('Cooler at 48°F')).toBeInTheDocument();
    expect(screen.getByText('Showing: Overdue tickets')).toBeInTheDocument();
    expect(screen.getByText('1 ticket')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      '/api/tickets?show=overdue',
      expect.anything(),
    );
  });

  it('shows a count of zero without a link (AC 28.3)', async () => {
    stubApi({
      '/api/dashboard': {waitingForReview: 0, overdue: 4, reinspectionsDue: 0},
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
    await screen.findByRole('link', {name: /Overdue tickets/});
    expect(screen.getByText('Fixes waiting for review')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', {name: /Fixes waiting for review/}),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', {name: /Re-inspections due/}),
    ).not.toBeInTheDocument();
  });

  it('shows "Nothing waiting" when every count is zero (AC 28.4)', async () => {
    stubApi({
      '/api/dashboard': {waitingForReview: 0, overdue: 0, reinspectionsDue: 0},
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
    expect(await screen.findByText('Nothing waiting')).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).queryAllByRole('link')).toEqual([]);
  });

  it('shows a store owner "Access denied" and never asks for the counts (AC 28.5)', () => {
    const fetch = stubApi({'/api/dashboard': counts});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/dashboard'});
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByText('Overdue tickets')).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith('/api/dashboard', expect.anything());
  });

  it("shows the server's message when the counts can't be loaded", async () => {
    stubApi({
      '/api/dashboard': Response.json({error: 'Access denied'}, {status: 403}),
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/dashboard'});
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
  });
});

describe('the ticket list opened from a count (story 28)', () => {
  it('shows all tickets again, keeping the status filter, after Show all tickets (AC 28.3)', async () => {
    const fetch = stubApi({
      '/api/tickets?show=overdue': [summary(4, 'Cooler at 48°F')],
      '/api/tickets': [
        summary(4, 'Cooler at 48°F'),
        summary(5, 'Grease on hood filters'),
        {...summary(6, 'Mop sink leaking'), status: 'resolved'},
      ],
    });
    renderWithAuth(<AppRoutes />, {
      user: inspector,
      route: '/tickets?status=open&show=overdue',
    });
    await screen.findByText('Cooler at 48°F');
    fireEvent.click(screen.getByRole('button', {name: 'Show all tickets'}));
    expect(
      await screen.findByText('Grease on hood filters'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Showing:/)).not.toBeInTheDocument();
    expect(fetch).toHaveBeenLastCalledWith('/api/tickets', expect.anything());
    // Still open only.
    expect(screen.queryByText('Mop sink leaking')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Open 2', pressed: true}),
    ).toBeInTheDocument();
  });

  it('says so when nothing is left in the count', async () => {
    stubApi({'/api/tickets?show=reinspection-due': []});
    renderWithAuth(<AppRoutes />, {
      user: inspector,
      route: '/tickets?show=reinspection-due',
    });
    expect(
      await screen.findByText('No re-inspections due right now.'),
    ).toBeInTheDocument();
  });

  it('ignores an unknown ?show= value and lists every ticket', async () => {
    const fetch = stubApi({'/api/tickets': [summary(4, 'Cooler at 48°F')]});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/tickets?show=x'});
    await screen.findByText('Cooler at 48°F');
    expect(fetch).toHaveBeenCalledWith('/api/tickets', expect.anything());
  });
});
