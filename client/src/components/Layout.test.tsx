import {screen, waitFor, within} from '@testing-library/react';
import {beforeEach, describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';
import {atDesktopWidth} from '../test/viewport';

/**
 * Waits for the open page to load. The inspection and ticket pages load on
 * first visit, and a test that ends before they arrive leaves React work that
 * can run after jsdom is gone ("window is not defined").
 */
async function pageLoaded() {
  await waitFor(() =>
    expect(
      screen.queryByRole('status', {name: 'Loading'}),
    ).not.toBeInTheDocument(),
  );
}

describe('Layout on a phone', () => {
  beforeEach(() => {
    stubApi({
      '/api/stores': [],
      '/api/notifications/unread-count': {unread: 2},
    });
  });

  it('shows the app name, the bell and Log out in the top bar', async () => {
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    const header = screen.getByRole('banner');
    expect(within(header).getByText('Walkthrough')).toBeInTheDocument();
    expect(
      await within(header).findByRole('link', {
        name: 'Notifications, 2 unread',
      }),
    ).toHaveAttribute('href', '/notifications');
    expect(
      within(header).getByRole('button', {name: 'Log out'}),
    ).toBeInTheDocument();
  });

  it('puts Stores, Tickets and Account in the tab bar, marking the current one', () => {
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    const nav = screen.getByRole('navigation', {name: 'Main'});
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Stores',
      'Tickets',
      'Account',
    ]);
    expect(links[0]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).not.toHaveAttribute('aria-current');
  });

  it('marks Stores while an inspection is open', async () => {
    stubApi({});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/inspections/7'});
    await pageLoaded();
    const nav = screen.getByRole('navigation', {name: 'Main'});
    expect(within(nav).getByRole('link', {name: 'Stores'})).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it("leaves the user's name to the Account page", () => {
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    expect(screen.queryByText('Sam Carter')).not.toBeInTheDocument();
  });
});

describe('Layout on a desktop', () => {
  beforeEach(() => {
    atDesktopWidth();
    stubApi({
      '/api/stores': [],
      '/api/notifications/unread-count': {unread: 2},
    });
  });

  it("shows the app name, the nav, and the user's name and role", async () => {
    renderWithAuth(<AppRoutes />, {user: owner, route: '/tickets'});
    expect(screen.getByText('Walkthrough')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', {name: 'Main'});
    expect(
      await within(nav).findByRole('link', {name: 'Notifications, 2 unread'}),
    ).toHaveAttribute('href', '/notifications');
    expect(within(nav).getByRole('link', {name: 'Tickets'})).toHaveAttribute(
      'aria-current',
      'page',
    );
    const account = screen.getByRole('link', {name: /Sam Carter/});
    expect(account).toHaveAttribute('href', '/account');
    expect(account).toHaveTextContent('Store owner');
    expect(screen.getByRole('button', {name: 'Log out'})).toBeInTheDocument();
  });

  it('has no top bar or tab bar', () => {
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(
      screen.queryByRole('link', {name: 'Account'}),
    ).not.toBeInTheDocument();
  });
});

describe('Dashboard in the nav (story 28)', () => {
  beforeEach(() => {
    stubApi({'/api/stores': []});
  });

  it.each([
    ['phone', () => {}],
    ['desktop', atDesktopWidth],
  ])('puts Dashboard first in the nav for an inspector on a %s', (_, width) => {
    width();
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/stores'});
    const nav = screen.getByRole('navigation', {name: 'Main'});
    const links = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(links[0]).toBe('Dashboard');
    expect(links.slice(1, 3)).toEqual(['Stores', 'Tickets']);
  });

  it('hides Dashboard from a store owner (AC 28.5)', () => {
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    expect(
      screen.queryByRole('link', {name: 'Dashboard'}),
    ).not.toBeInTheDocument();
  });
});

// AC 21.3: on every page, Stores, Tickets and Log out are on screen, with no
// menu to open first: in the top bar and tab bar on a phone, and in the
// sidebar on a desktop.
describe('navigation on every page (story 21)', () => {
  const pages = [
    '/stores',
    '/stores/1',
    '/inspections/7',
    '/tickets',
    '/tickets/5',
    '/owners/new',
    '/stores/new',
  ];

  it.each(pages)(
    'shows Stores, Tickets and Log out to an inspector on %s (AC 21.3)',
    async (route) => {
      stubApi({});
      renderWithAuth(<AppRoutes />, {user: inspector, route});
      await pageLoaded();
      // The main nav's, not the store page's breadcrumb.
      const nav = screen.getByRole('navigation', {name: 'Main'});
      expect(within(nav).getByRole('link', {name: 'Stores'})).toBeVisible();
      expect(within(nav).getByRole('link', {name: 'Tickets'})).toBeVisible();
      expect(screen.getByRole('button', {name: 'Log out'})).toBeInTheDocument();
    },
  );

  it.each(['/stores', '/stores/1', '/tickets', '/tickets/5'])(
    'shows Stores, Tickets and Log out to a store owner on %s (AC 21.3)',
    async (route) => {
      stubApi({});
      renderWithAuth(<AppRoutes />, {user: owner, route});
      await pageLoaded();
      // The main nav's, not the store page's breadcrumb.
      const nav = screen.getByRole('navigation', {name: 'Main'});
      expect(within(nav).getByRole('link', {name: 'Stores'})).toBeVisible();
      expect(within(nav).getByRole('link', {name: 'Tickets'})).toBeVisible();
      expect(screen.getByRole('button', {name: 'Log out'})).toBeInTheDocument();
    },
  );

  it.each(['/stores/1', '/tickets/5', '/account'])(
    'shows Stores, Tickets and Log out in the sidebar on %s on a desktop (AC 21.3)',
    async (route) => {
      atDesktopWidth();
      stubApi({});
      renderWithAuth(<AppRoutes />, {user: owner, route});
      await pageLoaded();
      // The main nav's, not the store page's breadcrumb.
      const nav = screen.getByRole('navigation', {name: 'Main'});
      expect(within(nav).getByRole('link', {name: 'Stores'})).toBeVisible();
      expect(within(nav).getByRole('link', {name: 'Tickets'})).toBeVisible();
      expect(screen.getByRole('button', {name: 'Log out'})).toBeInTheDocument();
    },
  );
});
