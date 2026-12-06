import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {FilterTabs} from './FilterTabs';

const tabs = [
  {key: 'open', label: 'Open', count: 4},
  {key: 'overdue', label: 'Overdue', count: 2, red: true},
  {key: 'closed', label: 'Closed', count: 0},
] as const;

describe('FilterTabs', () => {
  it('presses the chosen tab and shows each count', () => {
    renderWithTheme(
      <FilterTabs
        label="Show tickets"
        tabs={[...tabs]}
        value="overdue"
        onChange={() => {}}
      />,
    );
    const group = screen.getByRole('group', {name: 'Show tickets'});
    expect(
      within(group).getByRole('button', {name: 'Overdue 2', pressed: true}),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole('button', {name: 'Open 4', pressed: false}),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole('button', {name: 'Closed 0', pressed: false}),
    ).toBeInTheDocument();
  });

  it('calls onChange with the tab that was clicked', async () => {
    const onChange = vi.fn();
    renderWithTheme(
      <FilterTabs
        label="Show tickets"
        tabs={[...tabs]}
        value="open"
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole('button', {name: 'Closed 0'}));
    expect(onChange).toHaveBeenCalledWith('closed');
  });

  it('shows a red count only while it is above zero', () => {
    const {rerender} = renderWithTheme(
      <FilterTabs
        label="Show tickets"
        tabs={[...tabs]}
        value="open"
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('2')).toHaveAttribute('data-red');
    expect(screen.getByText('4')).not.toHaveAttribute('data-red');

    rerender(
      <FilterTabs
        label="Show tickets"
        tabs={[{key: 'overdue', label: 'Overdue', count: 0, red: true}]}
        value="overdue"
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('0')).not.toHaveAttribute('data-red');
  });
});
