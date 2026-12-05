import {act, fireEvent, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {apiGet} from '../api';
import {AppRoutes} from '../routes';
import {loginAs, renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {owner, stores} from '../test/users';
import {IDLE_TIMEOUT_MS} from './idleTimeout';
import {markActive, readLastActive, readSession} from './session';

const MINUTE = 60 * 1000;
const EXPIRED = 'Session expired, please log in again';

const ownerApi = {
  '/api/stores': stores.slice(0, 2),
  '/api/auth/logout': new Response(null, {status: 204}),
};

/** Lets `ms` pass on the clock, running any timers that fall due. */
function idleFor(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** A click, as the browser sends it: pointerdown first, then click. */
function click() {
  fireEvent.pointerDown(document.body);
  fireEvent.click(document.body);
}

/** Opens the owner's store list, logged in, and waits for it to load. */
async function openStores() {
  const fetch = stubApi(ownerApi);
  renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
  await screen.findByText('2 stores');
  return fetch;
}

function expectLoggedIn() {
  expect(screen.getByText('2 stores')).toBeInTheDocument();
  expect(readSession()).not.toBeNull();
}

function expectExpiredLoginPage() {
  expect(screen.getByRole('heading', {name: 'Log in'})).toBeInTheDocument();
  expect(screen.getByText(EXPIRED)).toBeInTheDocument();
  expect(screen.queryByText('2 stores')).not.toBeInTheDocument();
  expect(readSession()).toBeNull();
}

function logoutCalls(fetch: ReturnType<typeof stubApi>) {
  return fetch.mock.calls.filter(([path]) => path === '/api/auth/logout');
}

beforeEach(() => {
  // Date is faked too: the timeout is worked out from the clock. The clock
  // also moves with real time, so findBy can still wait for the page.
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date'],
    shouldAdvanceTime: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('idle timeout (story 31)', () => {
  it('uses 30 minutes', () => {
    expect(IDLE_TIMEOUT_MS).toBe(30 * MINUTE);
  });

  it('returns to the login page with "Session expired, please log in again" after 30 idle minutes (AC 31.1)', async () => {
    await openStores();
    idleFor(30 * MINUTE);
    expectExpiredLoginPage();
    expect(readLastActive()).toBeNull();
  });

  it('revokes the token when the session times out (AC 31.1)', async () => {
    const fetch = await openStores();
    idleFor(30 * MINUTE);
    expect(logoutCalls(fetch)).toEqual([
      [
        '/api/auth/logout',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: `Bearer test-token-${owner.id}`,
          }),
        }),
      ],
    ]);
  });

  it('stays logged in after 29 minutes 59 seconds with no activity (AC 31.1)', async () => {
    const fetch = await openStores();
    idleFor(30 * MINUTE - 1000);
    expectLoggedIn();
    expect(logoutCalls(fetch)).toEqual([]);
  });

  it('does not count API calls as activity (AC 31.1)', async () => {
    await openStores();
    idleFor(20 * MINUTE);
    await act(() => apiGet('/api/stores'));
    idleFor(10 * MINUTE);
    expectExpiredLoginPage();
  });

  it('times out when the tablet wakes after more than 30 minutes asleep (AC 31.1)', async () => {
    await openStores();
    // Asleep: the clock moves on but no timer runs.
    vi.setSystemTime(Date.now() + 45 * MINUTE);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expectExpiredLoginPage();
  });

  it('times out a reloaded tab that was idle for 30 minutes and revokes its token (AC 31.1)', () => {
    const fetch = stubApi(ownerApi);
    loginAs(owner);
    markActive(Date.now() - 30 * MINUTE);
    renderWithAuth(<AppRoutes />, {route: '/stores'});
    expectExpiredLoginPage();
    expect(logoutCalls(fetch)).toHaveLength(1);
    expect(fetch).not.toHaveBeenCalledWith('/api/stores', expect.anything());
  });

  it('keeps a reloaded tab logged in when it was idle for 29 minutes, and times it out a minute later (AC 31.2)', async () => {
    stubApi(ownerApi);
    loginAs(owner);
    markActive(Date.now() - 29 * MINUTE);
    renderWithAuth(<AppRoutes />, {route: '/stores'});
    await screen.findByText('2 stores');
    expectLoggedIn();
    idleFor(MINUTE);
    expectExpiredLoginPage();
  });

  it.each([
    ['a click', click],
    ['a key press', () => fireEvent.keyDown(document.body, {key: 'a'})],
    ['a touch', () => fireEvent.touchStart(document.body)],
  ])(
    'stays logged in after %s at 29 minutes and starts the 30 minutes again (AC 31.2)',
    async (_name, activity) => {
      await openStores();
      idleFor(29 * MINUTE);
      activity();
      idleFor(29 * MINUTE);
      expectLoggedIn();
      idleFor(MINUTE);
      expectExpiredLoginPage();
    },
  );

  it('counts a click on a control that stops the event (AC 31.2)', async () => {
    await openStores();
    const button = screen.getByRole('button', {name: 'Log out'});
    button.addEventListener('pointerdown', (e) => e.stopPropagation());
    idleFor(29 * MINUTE);
    fireEvent.pointerDown(button);
    idleFor(29 * MINUTE);
    expectLoggedIn();
  });
});

describe('a refused token (story 31)', () => {
  it('goes to the login page with "Session expired, please log in again" when the API refuses the token (AC 31.3)', async () => {
    const fetch = stubApi({
      '/api/stores': Response.json({error: 'Not logged in'}, {status: 401}),
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    expect(
      await screen.findByRole('heading', {name: 'Log in'}),
    ).toBeInTheDocument();
    expect(screen.getByText(EXPIRED)).toBeInTheDocument();
    expect(readSession()).toBeNull();
    // The server already refused the token, so there is nothing to revoke.
    expect(logoutCalls(fetch)).toEqual([]);
  });

  it('shows "Session expired, please log in again" when a reloaded tab\'s token has expired (AC 31.3)', () => {
    stubApi(ownerApi);
    loginAs(owner);
    markActive();
    vi.setSystemTime(Date.now() + 61 * MINUTE);
    markActive();
    renderWithAuth(<AppRoutes />, {route: '/stores'});
    expect(screen.getByRole('heading', {name: 'Log in'})).toBeInTheDocument();
    expect(screen.getByText(EXPIRED)).toBeInTheDocument();
  });
});
