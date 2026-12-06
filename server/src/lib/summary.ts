import type {TicketStatus} from '../db/types.js';
import type {Grade} from './grade.js';
import {isClosed, isOverdue} from './validate.js';

/** A store's standing at a glance (story 20). */
export interface StoreSummary {
  /** Tickets that are not resolved or withdrawn, whatever step they are at. */
  openTickets: number;
  /** Open tickets whose deadline has passed, as the ticket list counts them. */
  overdueTickets: number;
  /** The most recently started inspection, or null if there has been none. */
  lastInspection: {
    id: number;
    startedAt: string;
    completedAt: string | null;
  } | null;
  /** The most recently completed inspection and its grade (AC 24.6). */
  lastCompleted: {id: number; completedAt: string; grade: Grade | null} | null;
}

/** Counts a store's tickets and finds its latest inspections. */
export function summarizeStore(
  tickets: {status: TicketStatus; deadline: string}[],
  inspections: {
    id: number;
    startedAt: string;
    completedAt: string | null;
    grade: Grade | null;
  }[],
): StoreSummary {
  let latest: StoreSummary['lastInspection'] = null;
  let completed: StoreSummary['lastCompleted'] = null;
  for (const {id, startedAt, completedAt, grade} of inspections) {
    if (!latest || startedAt > latest.startedAt) {
      latest = {id, startedAt, completedAt};
    }
    if (completedAt && (!completed || completedAt > completed.completedAt)) {
      completed = {id, completedAt, grade};
    }
  }
  return {
    openTickets: tickets.filter((ticket) => !isClosed(ticket.status)).length,
    overdueTickets: tickets.filter((ticket) =>
      isOverdue(ticket.deadline, ticket.status),
    ).length,
    lastInspection: latest,
    lastCompleted: completed,
  };
}
