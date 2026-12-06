import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Dl} from './Dl';

describe('Dl', () => {
  it('pairs each label with its value', () => {
    renderWithTheme(
      <Dl
        rows={[
          ['Name', 'Main St Diner'],
          ['Owner', <a href="/o">Olivia Owner</a>],
        ]}
      />,
    );
    const terms = screen.getAllByRole('term');
    const values = screen.getAllByRole('definition');
    expect(terms.map((term) => term.textContent)).toEqual(['Name', 'Owner']);
    expect(values[0]).toHaveTextContent('Main St Diner');
    expect(values[1]).toContainElement(
      screen.getByRole('link', {name: 'Olivia Owner'}),
    );
  });
});
