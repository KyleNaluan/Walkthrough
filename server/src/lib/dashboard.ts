import type {TicketListRecord} from '../db/tickets.js';
import {isOverdue} from './validate.js';

// Story 28: the inspector dashboard. The dashboard counts and the ticket list
// it opens (?show=) both use countsToward, so a count always matches the list
// it opens (AC 28.3).

/** A re-inspection is due when it is at most this many days away (AC 28.2). */
export const REINSPECTION_DUE_DAYS = 7;

/** The three things the dashboard counts, as named in ?show=. */
export const DASHBOARD_COUNTS = [
  'waiting-for-review',
  'overdue',
  'reinspection-due',
] as const;

export type DashboardCount = (typeof DASHBOARD_COUNTS)[number];

export interface DashboardCounts {
  waitingForReview: number;
  overdue: number;
  reinspectionsDue: number;
}

/** A YYYY-MM-DD date `days` later (or earlier, if negative). */
export function addDays(date: string, days: number): string {
  // Noon UTC, so no time zone can move it to another day.
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/**
 * True if `ticket` is one of the tickets counted under `count` on `today`
 * (YYYY-MM-DD, in the app's time zone):
 * - waiting-for-review: a fix is pending review.
 * - overdue: past its deadline and not closed, the same rule as the ticket
 *   list's Overdue badge.
 * - reinspection-due: a re-inspection still waiting for its visit, dated
 *   REINSPECTION_DUE_DAYS from today or earlier. One whose date has passed
 *   is still due, since the visit hasn't happened.
 */
export function countsToward(
  count: DashboardCount,
  ticket: TicketListRecord,
  today: string,
): boolean {
  switch (count) {
    case 'waiting-for-review':
      return ticket.status === 'pending_review';
    case 'overdue':
      return isOverdue(ticket.deadline, ticket.status, today);
    case 'reinspection-due':
      return (
        ticket.status === 'reinspection_scheduled' &&
        ticket.reinspectionScheduledFor !== null &&
        ticket.reinspectionScheduledFor <= addDays(today, REINSPECTION_DUE_DAYS)
      );
  }
}

/** The dashboard's three counts over `tickets` (AC 28.1). */
export function dashboardCounts(
  tickets: TicketListRecord[],
  today: string,
): DashboardCounts {
  const count = (kind: DashboardCount) =>
    tickets.filter((ticket) => countsToward(kind, ticket, today)).length;
  return {
    waitingForReview: count('waiting-for-review'),
    overdue: count('overdue'),
    reinspectionsDue: count('reinspection-due'),
  };
}
