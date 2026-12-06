import {screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Crumbs} from './Crumbs';

describe('Crumbs', () => {
  it('links each earlier page and marks the last as the current page', () => {
    renderWithTheme(
      <MemoryRouter>
        <Crumbs
          items={[
            {label: 'Stores', to: '/stores'},
            {label: 'Main St Diner', to: '/stores/1'},
            {label: 'Inspection'},
          ]}
        />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', {name: 'Breadcrumb'});
    expect(within(nav).getByRole('link', {name: 'Stores'})).toHaveAttribute(
      'href',
      '/stores',
    );
    expect(
      within(nav).getByRole('link', {name: 'Main St Diner'}),
    ).toHaveAttribute('href', '/stores/1');
    expect(within(nav).getByText('Inspection')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getAllByRole('link')).toHaveLength(2);
  });
});
