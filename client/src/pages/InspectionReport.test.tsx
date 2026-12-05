import {fireEvent, screen, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';
import type {ChecklistEntry, InspectionDetail} from '../types';

const inspection: InspectionDetail = {
  id: 7,
  startedAt: '2026-10-14T14:05:00Z',
  storeId: 1,
  inspectorId: 'inspector-1',
  completedAt: '2026-10-14T15:20:00Z',
  store: {id: 1, name: 'Main St Diner', address: '1 Main St', ownerId: 'o1'},
  inspector: {firstName: 'Ina', lastName: 'Spector'},
  tickets: [
    {
      id: 12,
      description: 'Raw chicken stored above salad',
      severity: 'medium',
      deadline: '2026-10-20',
      recordedAt: '2026-10-14T14:30:00Z',
      status: 'open',
      inspectionId: 7,
    },
    {
      id: 13,
      description: 'Hand sink blocked',
      severity: 'low',
      deadline: '2026-10-25',
      recordedAt: '2026-10-14T14:40:00Z',
      status: 'withdrawn',
      inspectionId: 7,
    },
  ],
  summary: {pass: 8, fail: 1, na: 1},
  grade: {letter: 'B', passed: 8, counted: 9},
};

const checklist: ChecklistEntry[] = [
  ...Array.from({length: 8}, (_, i) => ({
    id: i + 1,
    text: `Item ${i + 1}`,
    answer: 'pass' as const,
    ticketId: null,
  })),
  {
    id: 9,
    text: 'Raw meat stored below ready-to-eat food',
    answer: 'fail',
    ticketId: 12,
  },
  {id: 10, text: 'Ice machine clean', answer: 'na', ticketId: null},
];

function openReport(answers: Record<string, unknown> = {}) {
  return stubApi({
    '/api/inspections/7': inspection,
    '/api/inspections/7/checklist': checklist,
    ...answers,
  });
}

beforeEach(() => {
  window.print = vi.fn();
});
afterEach(() => {
  vi.restoreAllMocks();
});

function render(user: typeof owner, route = '/inspections/7/print') {
  renderWithAuth(<AppRoutes />, {user, route});
}

describe('printable inspection report (story 25)', () => {
  it('shows the store, dates, inspector, grade, checklist and findings (AC 25.1)', async () => {
    openReport();
    render(inspector);
    const details = await screen.findByRole('table', {
      name: 'Inspection details',
    });
    for (const text of [
      'Main St Diner',
      '1 Main St',
      'Ina Spector',
      'B · 8 of 9 items passed',
    ]) {
      expect(within(details).getByText(text)).toBeInTheDocument();
    }
    // Started and Completed.
    expect(
      within(details).getAllByText(/Oct 14, 2026/, {selector: 'td'}),
    ).toHaveLength(2);

    const items = within(
      screen.getByRole('table', {name: 'Checklist'}),
    ).getAllByRole('row');
    expect(items).toHaveLength(11); // header and 10 items
    expect(items[9]).toHaveTextContent(
      'Raw meat stored below ready-to-eat foodFailT-0012',
    );
    expect(items[10]).toHaveTextContent('Ice machine cleanN/A');

    const findings = within(
      screen.getByRole('table', {name: 'Findings'}),
    ).getAllByRole('row');
    expect(findings[1]).toHaveTextContent(
      'T-0012Raw chicken stored above saladMediumOct 20, 2026Open',
    );
    expect(findings[2]).toHaveTextContent('Withdrawn');
  });

  it('shows "Not graded" when every item is N/A (AC 25.1)', async () => {
    openReport({
      '/api/inspections/7': {...inspection, grade: null},
    });
    render(inspector);
    const details = await screen.findByRole('table', {
      name: 'Inspection details',
    });
    expect(within(details).getByText('Not graded')).toBeInTheDocument();
  });

  it('has no navigation, and its buttons are hidden when printed (AC 25.2)', async () => {
    openReport();
    render(inspector);
    const print = await screen.findByRole('button', {name: 'Print'});
    expect(screen.queryByRole('link', {name: 'Stores'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Log out'})).toBeNull();
    expect(print.closest('.no-print')).not.toBeNull();
    expect(
      screen
        .getByRole('link', {name: 'Back to inspection'})
        .closest('.no-print'),
    ).not.toBeNull();
    fireEvent.click(print);
    expect(window.print).toHaveBeenCalledOnce();
  });

  it('lays tables out with fixed columns that fit the page (AC 25.2)', async () => {
    openReport();
    render(inspector);
    await screen.findByRole('table', {name: 'Checklist'});
    for (const table of screen.getAllByRole('table')) {
      const widths = [...table.querySelectorAll('col')].map((col) =>
        parseFloat(col.style.width),
      );
      expect(widths.reduce((a, b) => a + b, 0)).toBe(100);
    }
    expect(document.head.textContent + document.body.innerHTML).toContain(
      'table-layout: fixed',
    );
  });

  it("shows the store's owner the report of their own store (AC 25.3)", async () => {
    openReport();
    render(owner);
    expect(
      await screen.findByRole('table', {name: 'Checklist'}),
    ).toBeInTheDocument();
  });

  it('shows another store\'s owner "Access denied" and no report (AC 25.3)', async () => {
    openReport({
      '/api/inspections/7': Response.json(
        {error: 'Access denied'},
        {status: 403},
      ),
      '/api/inspections/7/checklist': Response.json(
        {error: 'Access denied'},
        {status: 403},
      ),
    });
    render(owner);
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', {name: 'Print'})).toBeNull();
  });

  it('has no report or Print button for an inspection in progress (AC 25.4)', async () => {
    openReport({
      '/api/inspections/7': {...inspection, completedAt: null, summary: null},
    });
    render(inspector);
    expect(
      await screen.findByText(/still in progress, so it has no report yet/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Print'})).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('offers Print report on a completed inspection only (AC 25.4)', async () => {
    openReport({
      '/api/stores/1/inspections': [],
      '/api/stores/1/reinspections': [],
    });
    render(inspector, '/inspections/7');
    const link = await screen.findByRole('link', {name: 'Print report'});
    expect(link).toHaveAttribute('href', '/inspections/7/print');
  });

  it('offers no Print report while the inspection is in progress (AC 25.4)', async () => {
    openReport({
      '/api/inspections/7': {...inspection, completedAt: null, summary: null},
    });
    render(inspector, '/inspections/7');
    await screen.findByText('In progress');
    expect(screen.queryByRole('link', {name: 'Print report'})).toBeNull();
  });
});
