import {describe, expect, it} from 'vitest';
import type {TicketStatus} from '../src/db/types.js';
import {summarizeStore} from '../src/lib/summary.js';
import {today} from '../src/lib/validate.js';

const PAST = '2000-01-01';
const FUTURE = '2999-01-01';

const ticket = (status: TicketStatus, deadline = FUTURE) => ({
  status,
  deadline,
});

describe('summarizeStore (story 20)', () => {
  it('counts every status except resolved as open (AC 20.1)', () => {
    const summary = summarizeStore(
      [
        ticket('open'),
        ticket('pending_review'),
        ticket('changes_requested'),
        ticket('reinspection_scheduled'),
        ticket('resolved'),
      ],
      [],
    );
    expect(summary.openTickets).toBe(4);
  });

  it('counts only open tickets past their deadline as overdue (AC 20.1)', () => {
    const summary = summarizeStore(
      [
        ticket('open', PAST),
        ticket('changes_requested', PAST),
        ticket('open', today()), // due today: not overdue yet
        ticket('open', FUTURE),
        ticket('resolved', PAST), // resolved: never overdue
      ],
      [],
    );
    expect(summary.overdueTickets).toBe(2);
    expect(summary.openTickets).toBe(4);
  });

  it('takes the most recently started inspection (AC 20.1)', () => {
    const summary = summarizeStore(
      [],
      [
        {
          id: 7,
          startedAt: '2026-09-30T15:00:00.000Z',
          completedAt: null,
          grade: null,
        },
        {
          id: 9,
          startedAt: '2026-10-20T15:00:00.000Z',
          completedAt: '2026-10-20T16:00:00.000Z',
          grade: null,
        },
        {
          id: 8,
          startedAt: '2026-10-14T15:00:00.000Z',
          completedAt: null,
          grade: null,
        },
      ],
    );
    expect(summary.lastInspection).toEqual({
      id: 9,
      startedAt: '2026-10-20T15:00:00.000Z',
      completedAt: '2026-10-20T16:00:00.000Z',
    });
  });

  it('keeps an inspection that is still in progress (AC 20.1)', () => {
    const summary = summarizeStore(
      [],
      [
        {
          id: 3,
          startedAt: '2026-11-01T15:00:00.000Z',
          completedAt: null,
          grade: null,
        },
      ],
    );
    expect(summary.lastInspection?.completedAt).toBeNull();
  });

  it("takes the latest completed inspection's grade, skipping one in progress (AC 24.6)", () => {
    const summary = summarizeStore(
      [],
      [
        {
          id: 9,
          startedAt: '2026-10-20T15:00:00.000Z',
          completedAt: null,
          grade: null,
        },
        {
          id: 7,
          startedAt: '2026-09-30T15:00:00.000Z',
          completedAt: '2026-09-30T16:00:00.000Z',
          grade: {letter: 'A', passed: 9, counted: 10},
        },
        {
          id: 8,
          startedAt: '2026-10-14T15:00:00.000Z',
          completedAt: '2026-10-14T16:00:00.000Z',
          grade: {letter: 'C', passed: 10, counted: 10},
        },
      ],
    );
    expect(summary.lastInspection?.id).toBe(9);
    expect(summary.lastCompleted).toEqual({
      id: 8,
      completedAt: '2026-10-14T16:00:00.000Z',
      grade: {letter: 'C', passed: 10, counted: 10},
    });
  });

  it('takes the inspection completed last, even when another started later (AC 24.6)', () => {
    // 7 started first but was completed after 8, which started and
    // completed in between.
    const summary = summarizeStore(
      [],
      [
        {
          id: 7,
          startedAt: '2026-10-12T15:00:00.000Z',
          completedAt: '2026-10-14T16:00:00.000Z',
          grade: {letter: 'B', passed: 8, counted: 10},
        },
        {
          id: 8,
          startedAt: '2026-10-13T15:00:00.000Z',
          completedAt: '2026-10-13T16:00:00.000Z',
          grade: {letter: 'A', passed: 10, counted: 10},
        },
      ],
    );
    expect(summary.lastInspection?.id).toBe(8);
    expect(summary.lastCompleted).toEqual({
      id: 7,
      completedAt: '2026-10-14T16:00:00.000Z',
      grade: {letter: 'B', passed: 8, counted: 10},
    });
  });

  it('has no latest grade when nothing is completed (AC 24.6)', () => {
    const summary = summarizeStore(
      [],
      [
        {
          id: 3,
          startedAt: '2026-11-01T15:00:00.000Z',
          completedAt: null,
          grade: null,
        },
      ],
    );
    expect(summary.lastCompleted).toBeNull();
  });

  it('is zero, zero and no inspection for a store never inspected (AC 20.2)', () => {
    expect(summarizeStore([], [])).toEqual({
      openTickets: 0,
      overdueTickets: 0,
      lastInspection: null,
      lastCompleted: null,
    });
  });

  it('does not count resolved tickets as open (AC 20.1)', () => {
    const summary = summarizeStore(
      [ticket('resolved', PAST), ticket('resolved')],
      [],
    );
    expect(summary).toMatchObject({openTickets: 0, overdueTickets: 0});
  });
});
