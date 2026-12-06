import {fireEvent, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {describe, expect, it, vi} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Row, RowButton, RowLink, RowList} from './RowList';
import {SkeletonRows} from './SkeletonRows';

describe('RowList', () => {
  it('lists linked rows and marks overdue and unread rows on the edge', () => {
    renderWithTheme(
      <MemoryRouter>
        <RowList label="Tickets">
          <RowLink to="/tickets/4" edge="overdue">
            Raw chicken stored above salad
          </RowLink>
          <RowLink to="/tickets/5">Hand sink blocked</RowLink>
          <RowLink to="/notifications" edge="unread">
            Fix submitted
          </RowLink>
        </RowList>
      </MemoryRouter>,
    );
    const list = screen.getByRole('list', {name: 'Tickets'});
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(3);

    const overdue = within(list).getByRole('link', {
      name: 'Raw chicken stored above salad',
    });
    expect(overdue).toHaveAttribute('href', '/tickets/4');
    expect(rows[0]).toHaveAttribute('data-edge', 'overdue');
    expect(rows[1]).not.toHaveAttribute('data-edge');
    expect(rows[2]).toHaveAttribute('data-edge', 'unread');
  });

  it('presses a button row, named by its label, and shows a plain row with no control', () => {
    const onClick = vi.fn();
    renderWithTheme(
      <RowList label="Notifications">
        <RowButton
          onClick={onClick}
          label="Unread: Fix submitted"
          edge="unread"
        >
          Fix submitted
        </RowButton>
        <Row>Nothing to open</Row>
      </RowList>,
    );
    const list = screen.getByRole('list', {name: 'Notifications'});
    const [button, plain] = within(list).getAllByRole('listitem');
    expect(button).toHaveAttribute('data-edge', 'unread');
    fireEvent.click(
      within(button).getByRole('button', {name: 'Unread: Fix submitted'}),
    );
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(plain).toHaveTextContent('Nothing to open');
    expect(within(plain).queryByRole('button')).toBeNull();
    expect(within(plain).queryByRole('link')).toBeNull();
  });
});

describe('SkeletonRows', () => {
  it('is named "Loading" and hides its placeholder rows', () => {
    renderWithTheme(<SkeletonRows rows={4} />);
    const loading = screen.getByRole('status', {name: 'Loading'});
    expect(loading.children).toHaveLength(4);
    for (const row of loading.children) {
      expect(row).toHaveAttribute('aria-hidden', 'true');
    }
  });
});
