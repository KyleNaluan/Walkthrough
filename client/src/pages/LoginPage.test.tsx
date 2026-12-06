import {fireEvent, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {readSession} from '../auth/session';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';

/** Answers the login request with the user, as the server does. */
function stubLoginSuccess(user: typeof inspector) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  stubApi({
    '/api/auth/login': {token: 'abc', expiresAt, user},
    '/api/stores': [],
  });
  return expiresAt;
}

/** Answers the login request as the server does for a refused login. */
function stubLoginRefused() {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json({error: 'Email or password is incorrect'}, {status: 401}),
    );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function submit(email: string, password: string) {
  fireEvent.change(screen.getByLabelText(/^Email/), {target: {value: email}});
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: {value: password},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Log in'}));
}

describe('LoginPage', () => {
  it('logs in, saves the session and goes to the landing page', async () => {
    const expiresAt = stubLoginSuccess(inspector);
    renderWithAuth(<AppRoutes />, {route: '/login'});
    submit(inspector.email, 'secret');
    expect(
      await screen.findByRole('heading', {name: 'Stores'}),
    ).toBeInTheDocument();
    expect(readSession()).toEqual({token: 'abc', expiresAt, user: inspector});
  });

  it("shows the server's message when login fails", async () => {
    stubLoginRefused();
    renderWithAuth(<AppRoutes />, {route: '/login'});
    submit('nobody@walkthrough.test', 'wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect',
    );
  });

  it('lands a store owner on their stores page (AC 1.2)', async () => {
    stubLoginSuccess(owner);
    renderWithAuth(<AppRoutes />, {route: '/login'});
    submit(owner.email, 'secret');
    expect(
      await screen.findByRole('heading', {name: 'Stores'}),
    ).toBeInTheDocument();
    expect(readSession()?.user).toEqual(owner);
  });

  it('stays on the login page with no session after a refused login (AC 1.3)', async () => {
    stubLoginRefused();
    renderWithAuth(<AppRoutes />, {route: '/login'});
    submit(inspector.email, 'wrong');
    await screen.findByRole('alert');
    expect(screen.getByRole('heading', {name: 'Log in'})).toBeInTheDocument();
    expect(readSession()).toBeNull();
  });

  it('shows the same message for SQL injection text and saves no session (AC 1.7)', async () => {
    const fetch = stubLoginRefused();
    renderWithAuth(<AppRoutes />, {route: '/login'});
    submit("' OR 1=1 --", 'anything');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect',
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      email: "' OR 1=1 --",
      password: 'anything',
    });
    expect(readSession()).toBeNull();
  });

  it('marks Email and Password as required with an asterisk', () => {
    renderWithAuth(<AppRoutes />, {route: '/login'});
    for (const name of ['Email', 'Password']) {
      const label = screen.getByText(new RegExp(`^${name}`), {
        selector: 'label',
      });
      expect(label).toHaveAttribute('data-required', 'true');
      expect(label).toHaveTextContent(`${name} *`);
    }
  });

  it('offers no way to sign up (AC 1.8)', () => {
    renderWithAuth(<AppRoutes />, {route: '/login'});
    const signUp = /sign ?up|register|create( an)? account/i;
    expect(screen.queryByRole('link', {name: signUp})).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: signUp}),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(signUp)).not.toBeInTheDocument();
  });

  it('clears the error message when a field is edited', async () => {
    stubLoginRefused();
    renderWithAuth(<AppRoutes />, {route: '/login'});
    submit(inspector.email, 'wrong');
    await screen.findByRole('alert');
    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: {value: 'again'},
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['', 'secret', 'Email is required'],
    ['a@b.test', '', 'Password is required'],
  ])(
    'marks a blank field and sends nothing: %j / %j',
    (email, password, message) => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      renderWithAuth(<AppRoutes />, {route: '/login'});
      submit(email, password);
      expect(screen.getByText(message)).toBeInTheDocument();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('shows no "Session expired" message on a first visit (AC 31.1)', () => {
    renderWithAuth(<AppRoutes />, {route: '/login'});
    expect(screen.queryByText(/Session expired/)).not.toBeInTheDocument();
  });

  it('logs in again after the session expired, at the landing page and without the message (AC 31.1)', async () => {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    stubApi({
      '/api/stores/1': Response.json({error: 'Not logged in'}, {status: 401}),
      '/api/auth/login': {token: 'abc', expiresAt, user: inspector},
      '/api/stores': [],
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores/1'});
    expect(
      await screen.findByText('Session expired, please log in again'),
    ).toBeInTheDocument();
    submit(inspector.email, 'secret');
    // Not store 1, the page the last user was on.
    expect(
      await screen.findByRole('heading', {name: 'Stores'}),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Session expired/)).not.toBeInTheDocument();
  });

  it('shows "Session expired" as a note, not as an error (AC 31.1)', async () => {
    stubApi({
      '/api/stores': Response.json({error: 'Not logged in'}, {status: 401}),
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    const message = await screen.findByText(
      'Session expired, please log in again',
    );
    expect(message.closest('[role="status"]')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('hides "Session expired" once a login is tried, so only its error shows (AC 31.1)', async () => {
    stubApi({
      '/api/stores': Response.json({error: 'Not logged in'}, {status: 401}),
      '/api/auth/login': Response.json(
        {error: 'Email or password is incorrect'},
        {status: 401},
      ),
    });
    renderWithAuth(<AppRoutes />, {user: owner, route: '/stores'});
    await screen.findByText('Session expired, please log in again');
    submit(owner.email, 'wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect',
    );
    expect(screen.queryByText(/Session expired/)).not.toBeInTheDocument();
  });

  it('sends a logged-in user to their landing page', () => {
    stubApi({'/api/stores': []});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/login'});
    expect(screen.getByRole('heading', {name: 'Stores'})).toBeInTheDocument();
  });

  it('shows the not-found page for an unknown address', () => {
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/nowhere'});
    const main = screen.getByRole('main');
    expect(
      within(main).getByRole('heading', {name: 'Page not found'}),
    ).toBeInTheDocument();
    expect(within(main).getByText('Error 404')).toBeInTheDocument();
    expect(
      within(main).getByRole('link', {name: 'Go to the start page'}),
    ).toHaveAttribute('href', '/');
  });
});
