import type {
  ChecklistAnswer,
  Grade,
  Role,
  Severity,
  TicketStatus,
} from './types';

/** Each role as the app names it. */
export const ROLE_LABEL: Record<Role, string> = {
  inspector: 'Inspector',
  store_owner: 'Store owner',
};

/** Status names as the AC write them. */
export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Open',
  pending_review: 'Pending review',
  changes_requested: 'Changes requested',
  reinspection_scheduled: 'Re-inspection scheduled',
  resolved: 'Resolved',
  // Story 30: closed without a fix.
  withdrawn: 'Withdrawn',
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const CHECKLIST_ANSWER_LABEL: Record<ChecklistAnswer, string> = {
  pass: 'Pass',
  fail: 'Fail',
  na: 'N/A',
};

/** "9 of 10 items passed"; N/A items are in neither number (AC 24.3). */
export function itemsPassed(grade: Grade): string {
  return `${grade.passed} of ${grade.counted} items passed`;
}

/** A record number such as T-0007, as printed on an inspection form. */
export function recordNumber(prefix: string, id: number): string {
  return `${prefix}-${String(id).padStart(4, '0')}`;
}
