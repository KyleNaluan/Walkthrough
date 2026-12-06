import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Empty} from './Empty';

describe('Empty', () => {
  it('heads the panel with its title and shows the reason and the action', () => {
    renderWithTheme(
      <Empty title="No tickets" action={<button>Show all tickets</button>}>
        No tickets are resolved.
      </Empty>,
    );
    expect(
      screen.getByRole('heading', {level: 2, name: 'No tickets'}),
    ).toBeInTheDocument();
    expect(screen.getByText('No tickets are resolved.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Show all tickets'}),
    ).toBeInTheDocument();
  });
});
