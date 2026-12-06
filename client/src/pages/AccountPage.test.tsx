import {screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';

describe('AccountPage', () => {
  it("shows the user's name, role and email", () => {
    stubApi({});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/account'});
    expect(
      screen.getByRole('heading', {level: 1, name: 'Account'}),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {level: 2, name: 'Sam Carter'}),
    ).toBeInTheDocument();
    expect(screen.getByText('Store owner')).toBeInTheDocument();
    const email = screen.getByRole('definition');
    expect(email).toHaveTextContent('owner1@walkthrough.test');
  });

  it('offers an inspector Add owner, in its own panel', () => {
    stubApi({});
    renderWithAuth(<AppRoutes />, {user: inspector, route: '/account'});
    const panel = screen.getByRole('region', {name: 'Store owners'});
    expect(
      within(panel).getByRole('link', {name: 'Add owner'}),
    ).toHaveAttribute('href', '/owners/new');
  });

  it('marks the Account tab, and keeps Log out in the top bar', () => {
    stubApi({});
    renderWithAuth(<AppRoutes />, {user: owner, route: '/account'});
    const nav = screen.getByRole('navigation', {name: 'Main'});
    expect(within(nav).getByRole('link', {name: 'Account'})).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      within(screen.getByRole('banner')).getByRole('button', {name: 'Log out'}),
    ).toBeInTheDocument();
  });
});
