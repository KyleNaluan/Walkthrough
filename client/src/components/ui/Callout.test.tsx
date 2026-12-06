import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {Callout} from './Callout';

describe('Callout', () => {
  it('announces a problem as an alert, with its title and text', () => {
    render(
      <Callout tone="bad" title="Changes requested">
        Move the chicken lower.
      </Callout>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('data-tone', 'bad');
    expect(alert).toHaveTextContent('Changes requested');
    expect(alert).toHaveTextContent('Move the chicken lower.');
  });

  it('shows something waiting as a status, not an alert', () => {
    render(<Callout tone="wait" title="Waiting for an inspector" />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Waiting for an inspector',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
