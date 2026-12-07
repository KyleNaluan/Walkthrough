import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Facts} from './Facts';

describe('Facts', () => {
  it('lists each fact in order and leaves out empty ones', () => {
    renderWithTheme(
      <Facts
        items={['3 open', null, false, '1 overdue', undefined, 'Nov 20']}
      />,
    );
    const facts = screen.getAllByRole('listitem');
    expect(facts.map((fact) => fact.textContent)).toEqual([
      '3 open',
      '1 overdue',
      'Nov 20',
    ]);
  });
});
