import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';
import type {Notification} from '../types';

const COUNT = '/api/notifications/unread-count';

function notification(
  id: number,
  kind: Notification['kind'],
  extra: Partial<Notification> = {},
): Notification {
  return {
    id,
    kind,
    ticketId: 4,
    ticketDescription: 'Raw chicken stored above salad',
    storeName: 'Main St Diner',
    deadline: null,
    createdAt: `2026-11-${10 + id}T15:00:00Z`,
    readAt: null,
    ...extra,
  };
}

const list = [
  notification(5, 'deadline_soon', {deadline: '2099-01-10'}),
  notification(4, 'changes_requested'),
  notification(3, 'fix_approved', {readAt: '2026-11-13T18:00:00Z'}),
  notification(2, 'reinspection_scheduled', {
    readAt: '2026-11-12T18:00:00Z',
  }),
  notification(1, 'new_finding', {readAt: '2026-11-11T18:00:00Z'}),
];

/** The rows of the notifications list, top to bottom. */
function rows() {
  return screen.getAllByRole('button', {name: /Raw chicken/});
}

describe('in-app notifications (story 27)', () => {
  it('shows the unread count in the navigation (AC 27.4)', async () => {
    stubApi({[COUNT]: {unread: 3}, '/api/stores': []});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    const bell = await screen.findByRole('link', {
      name: 'Notifications, 3 unread',
    });
    expect(bell).toHaveAttribute('href', '/notifications');
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('shows no count when nothing is unread (AC 27.4)', async () => {
    stubApi({[COUNT]: {unread: 0}, '/api/stores': []});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    expect(
      await screen.findByRole('link', {name: 'Notifications'}),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', {name: /unread/})).toBeNull();
  });

  it('lists the notifications newest first, unread ones marked (AC 27.1, 27.2, 27.3)', async () => {
    stubApi({
      [COUNT]: {unread: 2},
      '/api/notifications': {unread: 2, notifications: list},
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/notifications'});
    expect(await screen.findByText('2 unread')).toBeInTheDocument();
    expect(rows().map((row) => row.getAttribute('aria-label'))).toEqual([
      'Unread: Due Jan 10, 2099: Raw chicken stored above salad',
      'Unread: Changes requested: Raw chicken stored above salad',
      'Fix approved: Raw chicken stored above salad',
      'Re-inspection scheduled: Raw chicken stored above salad',
      'New finding: Raw chicken stored above salad',
    ]);
    expect(within(rows()[0]).getByText('Main St Diner')).toBeInTheDocument();
  });

  it('titles an inspector\'s fix notification "Fix submitted" (AC 27.1)', async () => {
    stubApi({
      '/api/notifications': {
        unread: 1,
        notifications: [notification(6, 'fix_submitted')],
      },
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/notifications'});
    expect(
      await screen.findByRole('button', {
        name: 'Unread: Fix submitted: Raw chicken stored above salad',
      }),
    ).toBeInTheDocument();
  });

  it('opening an unread one marks it read and goes to its ticket (AC 27.4)', async () => {
    let unread = 2;
    const fetch = stubApi({
      [COUNT]: () => ({unread}),
      '/api/notifications': {unread: 2, notifications: list},
      'POST /api/notifications/4/read': () => {
        unread = 1;
        return new Response(null, {status: 204});
      },
      '/api/tickets/4': Response.json({error: 'Not found'}, {status: 404}),
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/notifications'});
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Unread: Changes requested: Raw chicken stored above salad',
      }),
    );
    const crumbs = await screen.findByRole('navigation', {name: 'Breadcrumb'});
    expect(
      within(crumbs).getByRole('link', {name: 'Tickets'}),
    ).toBeInTheDocument();
    expect(
      fetch.mock.calls.filter(([, init]) => init?.method === 'POST'),
    ).toHaveLength(1);
    // The count is asked for again on the ticket page.
    expect(
      await screen.findByRole('link', {name: 'Notifications, 1 unread'}),
    ).toBeInTheDocument();
  });

  it('opening a read one only goes to its ticket (AC 27.4)', async () => {
    const fetch = stubApi({
      '/api/notifications': {unread: 2, notifications: list},
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/notifications'});
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Fix approved: Raw chicken stored above salad',
      }),
    );
    const crumbs = await screen.findByRole('navigation', {name: 'Breadcrumb'});
    expect(
      within(crumbs).getByRole('link', {name: 'Tickets'}),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(([, init]) => init?.method === 'POST'),
      ).toHaveLength(0),
    );
  });

  it('says when there are none', async () => {
    stubApi({'/api/notifications': {unread: 0, notifications: []}});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/notifications'});
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument();
  });
});
