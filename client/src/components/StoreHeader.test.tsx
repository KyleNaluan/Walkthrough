import {fireEvent, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspection, inspector, owner, stores} from '../test/users';
import type {StoreSummary} from '../types';

const summary: StoreSummary = {
  openTickets: 4,
  overdueTickets: 2,
  lastInspection: {
    id: 7,
    startedAt: '2026-10-14T15:00:00.000Z',
    completedAt: '2026-10-14T17:00:00.000Z',
  },
  lastCompleted: {
    id: 7,
    completedAt: '2026-10-14T17:00:00.000Z',
    grade: {letter: 'A', passed: 9, counted: 10},
  },
};

/** The header panel at the top of the store page, once loaded. */
async function header() {
  const name = await screen.findByRole('heading', {
    level: 1,
    name: 'Main St Diner',
  });
  return name.closest('section')!;
}

function openStore(answer: unknown, user = inspector) {
  return {
    fetch: stubApi({
      '/api/stores/1': stores[0],
      '/api/stores/1/inspections': [],
      '/api/stores/1/summary': answer,
      '/api/tickets': [],
      '/api/inspections/7': inspection,
    }),
    view: renderWithAuth(<AppRoutes />, {user, route: '/stores/1'}),
  };
}

/** Summary with inspection 8 started but not completed. */
const inProgress: StoreSummary = {
  ...summary,
  lastInspection: {
    id: 8,
    startedAt: '2026-11-02T15:00:00.000Z',
    completedAt: null,
  },
};

describe('StoreHeader (story 20)', () => {
  it('shows the open and overdue counts and the last inspection date (AC 20.1)', async () => {
    openStore(summary);
    const section = await header();
    expect(await within(section).findByText(/Last inspected/)).toBeVisible();
    expect(section).toHaveTextContent('4 open, 2 overdue');
    expect(section).toHaveTextContent('Last inspected Oct 14, 2026');
  });

  it('shows the start date and In progress for an unfinished inspection (AC 20.1)', async () => {
    openStore(inProgress);
    const section = await header();
    expect(await within(section).findByText(/In progress/)).toBeVisible();
    expect(section).toHaveTextContent('In progress, started Nov 2, 2026');
  });

  it('opens the last inspection from the strip', async () => {
    openStore(summary);
    const section = await header();
    fireEvent.click(
      await within(section).findByRole('link', {name: 'Oct 14, 2026'}),
    );
    expect(
      await screen.findByText(`INS-${String(inspection.id).padStart(4, '0')}`),
    ).toBeInTheDocument();
  });

  it('shows "Not inspected yet" and no open findings for a store never inspected (AC 20.2)', async () => {
    openStore({
      openTickets: 0,
      overdueTickets: 0,
      lastInspection: null,
      lastCompleted: null,
    });
    const section = await header();
    expect(
      await within(section).findByText('Not inspected yet'),
    ).toBeInTheDocument();
    expect(section).toHaveTextContent('0 open');
    expect(section).not.toHaveTextContent('overdue');
  });

  it('shows "Access denied" and no counts when the server refuses (AC 20.3)', async () => {
    openStore(Response.json({error: 'Access denied'}, {status: 403}), owner);
    const section = await header();
    expect(await within(section).findByRole('alert')).toHaveTextContent(
      'Access denied',
    );
    expect(section).not.toHaveTextContent(/\bopen\b/);
    expect(section).toHaveTextContent('1 Main St');
  });

  it("shows the latest completed inspection's grade with a link to it (AC 24.6)", async () => {
    // The last inspection started is still in progress; 7 is the latest
    // completed one.
    openStore(inProgress);
    const section = await header();
    const link = await within(section).findByRole('link', {
      name: 'Grade A, open inspection INS-0007',
    });
    expect(link).toHaveAttribute('href', '/inspections/7');
    expect(within(section).getByRole('img', {name: 'Grade A'})).toBeVisible();
    expect(section).toHaveTextContent('Grade A, 9 of 10 items passed');
  });

  it('links "Not graded" to the latest completed inspection when every item was N/A (AC 24.6)', async () => {
    openStore({
      ...summary,
      lastCompleted: {...summary.lastCompleted!, grade: null},
    });
    const section = await header();
    const link = await within(section).findByRole('link', {
      name: 'Not graded, open inspection INS-0007',
    });
    expect(link).toHaveAttribute('href', '/inspections/7');
    expect(
      within(section).getByRole('img', {name: 'Not graded'}),
    ).toBeVisible();
    expect(section).not.toHaveTextContent(/items passed/);
  });

  it('shows "Not graded" when no inspection is completed (AC 24.6)', async () => {
    openStore({...inProgress, lastCompleted: null});
    const section = await header();
    expect(await within(section).findByText('Not graded')).toBeInTheDocument();
    expect(
      within(section).queryByRole('link', {name: /open inspection/}),
    ).not.toBeInTheDocument();
    expect(section).not.toHaveTextContent(/items passed/);
  });

  it('asks the server for this store only', async () => {
    const {fetch} = openStore(summary);
    const section = await header();
    await within(section).findByText(/Last inspected/);
    expect(fetch).toHaveBeenCalledWith(
      '/api/stores/1/summary',
      expect.anything(),
    );
  });
});

describe('Continue inspection', () => {
  it('links an inspector to the inspection in progress, beside Start inspection', async () => {
    openStore(inProgress);
    const section = await header();
    expect(
      await within(section).findByRole('link', {name: 'Continue inspection'}),
    ).toHaveAttribute('href', '/inspections/8');
    expect(
      within(section).getByRole('button', {name: 'Start inspection'}),
    ).toBeInTheDocument();
  });

  it('is not offered once the last inspection is completed', async () => {
    openStore(summary);
    const section = await header();
    await within(section).findByText(/Last inspected/);
    expect(
      within(section).queryByRole('link', {name: 'Continue inspection'}),
    ).not.toBeInTheDocument();
  });

  it('is not offered to a store owner (AC 5.2)', async () => {
    openStore(inProgress, owner);
    const section = await header();
    await within(section).findByText(/In progress/);
    expect(
      within(section).queryByRole('link', {name: 'Continue inspection'}),
    ).not.toBeInTheDocument();
  });
});
