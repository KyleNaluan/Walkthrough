import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {GradePlacard} from './GradePlacard';

describe('GradePlacard', () => {
  it.each(['A', 'B', 'C', 'F'] as const)(
    'shows grade %s as its letter, named "Grade %s"',
    (letter) => {
      renderWithTheme(
        <GradePlacard grade={{letter, passed: 9, counted: 10}} />,
      );
      const placard = screen.getByRole('img', {name: `Grade ${letter}`});
      expect(placard).toHaveTextContent(letter);
      expect(placard).toHaveAttribute('data-grade', letter);
    },
  );

  it('draws a dash with no letter when not graded (AC 24.5)', () => {
    renderWithTheme(<GradePlacard grade={null} />);
    const placard = screen.getByRole('img', {name: 'Not graded'});
    expect(placard).toHaveTextContent('');
    expect(placard).toHaveAttribute('data-grade', 'none');
  });

  it('sizes the square and its letter from `size`', () => {
    renderWithTheme(
      <GradePlacard grade={{letter: 'B', passed: 8, counted: 10}} size={56} />,
    );
    const placard = screen.getByRole('img', {name: 'Grade B'});
    expect(placard).toHaveStyle({width: '56px', height: '56px'});
    expect(placard).toHaveStyle({fontSize: '30px'});
    expect(placard).not.toHaveAttribute('data-small');
  });
});
