import {fireEvent, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner, stores} from '../test/users';
import type {StoreSuspension} from '../types';

const active: StoreSuspension = {
  id: 5,
  storeId: 1,
  reason: 'Pest activity in the kitchen',
  suspendedAt: '2026-11-20T15:00:00.000Z',
  liftedAt: null,
};
const lifted: StoreSuspension = {
  ...active,
  liftedAt: '2026-11-27T16:30:00.000Z',
};

const suspendedStore = {...stores[0], suspension: active};
const openStore = {...stores[0], suspension: null};

function suspensionPosts(fetch: ReturnType<typeof stubApi>) {
  return fetch.mock.calls.filter(
    ([path, init]) =>
      path === '/api/stores/1/suspension' && init?.method === 'POST',
  );
}

async function openSuspendDialog() {
  fireEvent.click(await screen.findByRole('button', {name: 'Suspend store'}));
  return screen.findByRole('dialog', {name: 'Suspend this store?'});
}

function submitReason(dialog: HTMLElement, reason: string) {
  fireEvent.change(within(dialog).getByLabelText(/^Reason/), {
    target: {value: reason},
  });
  fireEvent.click(within(dialog).getByRole('button', {name: 'Suspend'}));
}

describe('suspending a store (story 29)', () => {
  it('suspends the store and shows the badge, reason and date (AC 29.1)', async () => {
    const fetch = stubApi({
      '/api/stores/1': openStore,
      '/api/stores/1/suspensions': [],
      'POST /api/stores/1/suspension': Response.json(active, {status: 201}),
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    const dialog = await openSuspendDialog();
    submitReason(dialog, '  Pest activity in the kitchen  ');

    expect(await screen.findByText('Suspended')).toBeInTheDocument();
    expect(
      screen.getByText('Pest activity in the kitchen'),
    ).toBeInTheDocument();
    expect(screen.getByText('Nov 20, 2026')).toBeInTheDocument();
    expect(JSON.parse(String(suspensionPosts(fetch)[0][1]?.body))).toEqual({
      reason: 'Pest activity in the kitchen',
    });
    expect(
      screen.getByRole('button', {name: 'Lift suspension'}),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Suspend store'}),
    ).not.toBeInTheDocument();
  });

  it('shows the badge, reason and date of a suspended store (AC 29.1)', async () => {
    stubApi({
      '/api/stores/1': suspendedStore,
      '/api/stores/1/suspensions': [active],
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    expect(await screen.findByText('Suspended')).toBeInTheDocument();
    expect(
      screen.getByText('Pest activity in the kitchen'),
    ).toBeInTheDocument();
    expect(screen.getByText('Nov 20, 2026')).toBeInTheDocument();
  });

  it('shows a Suspended badge in the store list on a suspended store only (AC 29.1)', async () => {
    stubApi({
      '/api/stores': [suspendedStore, {...stores[1], suspension: null}],
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    const diner = await screen.findByRole('link', {name: /Main St Diner/});
    expect(within(diner).getByText('Suspended')).toBeInTheDocument();
    const cafe = screen.getByRole('link', {name: /Westport Cafe/});
    expect(within(cafe).queryByText('Suspended')).not.toBeInTheDocument();
  });

  it.each([[''], ['   ']])(
    'marks the reason as required and sends nothing: %j (AC 29.2)',
    async (reason) => {
      const fetch = stubApi({
        '/api/stores/1': openStore,
        '/api/stores/1/suspensions': [],
      });
      renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
      const dialog = await openSuspendDialog();
      submitReason(dialog, reason);
      expect(
        within(dialog).getByText('Reason is required'),
      ).toBeInTheDocument();
      expect(suspensionPosts(fetch)).toEqual([]);
      expect(screen.queryByText('Suspended')).not.toBeInTheDocument();
    },
  );

  it('shows "Store is already suspended" and changes nothing on the page (AC 29.3)', async () => {
    stubApi({
      '/api/stores/1': openStore,
      '/api/stores/1/suspensions': [],
      'POST /api/stores/1/suspension': Response.json(
        {error: 'Store is already suspended'},
        {status: 409},
      ),
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    const dialog = await openSuspendDialog();
    submitReason(dialog, 'No hot water');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Store is already suspended',
    );
    expect(screen.queryByText('Suspended')).not.toBeInTheDocument();
  });
});

describe('lifting a suspension (story 29)', () => {
  it('lifts the suspension, removes the badge and lists it under Past suspensions (AC 29.4)', async () => {
    let isLifted = false;
    const fetch = stubApi({
      '/api/stores/1': suspendedStore,
      '/api/stores/1/suspensions': () => [isLifted ? lifted : active],
      'POST /api/stores/1/suspension/lift': () => {
        isLifted = true;
        return lifted;
      },
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    fireEvent.click(
      await screen.findByRole('button', {name: 'Lift suspension'}),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Lift this suspension?',
    });
    fireEvent.click(within(dialog).getByRole('button', {name: 'Lift'}));

    expect(
      await screen.findByRole('heading', {name: 'Past suspensions'}),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Pest activity in the kitchen'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Suspended Nov 20, 2026 · Lifted Nov 27, 2026'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Suspended')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Suspend store'}),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      '/api/stores/1/suspension/lift',
      expect.objectContaining({method: 'POST'}),
    );
  });

  it('lists past suspensions with both dates, newest first (AC 29.4)', async () => {
    stubApi({
      '/api/stores/1': openStore,
      '/api/stores/1/suspensions': [
        {
          ...lifted,
          id: 6,
          reason: 'No hot water',
          suspendedAt: '2026-11-29T15:00:00.000Z',
          liftedAt: '2026-11-30T15:00:00.000Z',
        },
        lifted,
      ],
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    const section = (
      await screen.findByRole('heading', {name: 'Past suspensions'})
    ).closest('section')!;
    expect(
      within(section)
        .getAllByText(/^Suspended .* · Lifted /)
        .map((line) => line.textContent),
    ).toEqual([
      'Suspended Nov 29, 2026 · Lifted Nov 30, 2026',
      'Suspended Nov 20, 2026 · Lifted Nov 27, 2026',
    ]);
  });

  it('shows no Past suspensions section when nothing was ever lifted', async () => {
    stubApi({
      '/api/stores/1': suspendedStore,
      '/api/stores/1/suspensions': [active],
    });
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores/1'});
    await screen.findByText('Suspended');
    expect(
      screen.queryByRole('heading', {name: 'Past suspensions'}),
    ).not.toBeInTheDocument();
  });
});

describe('store owners and suspensions (story 29)', () => {
  it('shows the owner the badge, reason and date with no Suspend or Lift button (AC 29.5)', async () => {
    stubApi({
      '/api/stores/1': suspendedStore,
      '/api/stores/1/suspensions': [active],
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    expect(await screen.findByText('Suspended')).toBeInTheDocument();
    expect(
      screen.getByText('Pest activity in the kitchen'),
    ).toBeInTheDocument();
    expect(screen.getByText('Nov 20, 2026')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Lift suspension'}),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Suspend store'}),
    ).not.toBeInTheDocument();
  });

  it('shows the owner no Suspension section or Suspend button on a store that is not suspended (AC 29.5)', async () => {
    stubApi({
      '/api/stores/1': openStore,
      '/api/stores/1/suspensions': [],
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    await screen.findByRole('heading', {name: 'Main St Diner'});
    expect(
      screen.queryByRole('heading', {name: 'Suspension'}),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Suspend store'}),
    ).not.toBeInTheDocument();
  });
});
