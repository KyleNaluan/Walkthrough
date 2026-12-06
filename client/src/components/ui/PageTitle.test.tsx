import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {PageTitle} from './PageTitle';

describe('PageTitle', () => {
  it('shows the title as the page heading, with its count', () => {
    renderWithTheme(<PageTitle title="Stores" count={12} />);
    expect(
      screen.getByRole('heading', {level: 1, name: 'Stores 12'}),
    ).toBeInTheDocument();
  });

  it('shows the record number, sub line and action', () => {
    renderWithTheme(
      <PageTitle
        record="S-0003"
        title="Main St Diner"
        sub="120 Main St, Kansas City"
        action={<button type="button">Start inspection</button>}
      />,
    );
    expect(screen.getByText('S-0003')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {level: 1, name: 'Main St Diner'}),
    ).toBeInTheDocument();
    expect(screen.getByText('120 Main St, Kansas City')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Start inspection'}),
    ).toBeInTheDocument();
  });
});
