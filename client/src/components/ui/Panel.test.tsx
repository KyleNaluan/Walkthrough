import {screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Notice} from './Notice';
import {Panel} from './Panel';

describe('Panel', () => {
  it('is a region named by its title, with the count beside it', () => {
    renderWithTheme(
      <Panel title="Open findings" count={3} sub="Newest first">
        <p>Raw chicken stored above salad</p>
      </Panel>,
    );
    const panel = screen.getByRole('region', {name: 'Open findings'});
    expect(
      within(panel).getByRole('heading', {level: 2, name: 'Open findings 3'}),
    ).toBeInTheDocument();
    expect(within(panel).getByText('Newest first')).toBeInTheDocument();
    expect(
      within(panel).getByText('Raw chicken stored above salad'),
    ).toBeInTheDocument();
  });

  it('shows a count of zero', () => {
    renderWithTheme(
      <Panel title="Open findings" count={0}>
        <p>None</p>
      </Panel>,
    );
    expect(
      screen.getByRole('heading', {name: 'Open findings 0'}),
    ).toBeInTheDocument();
  });

  it('puts the aside in the header', () => {
    renderWithTheme(
      <Panel title="History" aside={<a href="/all">View all</a>}>
        <p>Rows</p>
      </Panel>,
    );
    const header = screen
      .getByRole('heading', {name: 'History'})
      .closest('header');
    expect(header).toContainElement(
      screen.getByRole('link', {name: 'View all'}),
    );
  });

  it('has no header and is not a named region without a title', () => {
    renderWithTheme(
      <Panel>
        <p>Body only</p>
      </Panel>,
    );
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('Notice', () => {
  it('reports success as a status with a green edge', () => {
    renderWithTheme(
      <Notice tone="ok" title="Inspection complete">
        Grade B, 18 of 21 items passed.
      </Notice>,
    );
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent('Inspection complete');
    expect(notice).toHaveTextContent('Grade B, 18 of 21 items passed.');
    expect(notice.closest('section')).toHaveAttribute('data-tone', 'ok');
  });

  it('reports a problem as an alert with a red edge', () => {
    renderWithTheme(<Notice tone="bad" title="Could not load the stores" />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not load the stores');
    expect(alert.closest('section')).toHaveAttribute('data-tone', 'bad');
  });
});
