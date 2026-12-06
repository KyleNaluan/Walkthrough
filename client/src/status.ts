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

/** Status names as the AC write them, with one colour each. */
export const TICKET_STATUS: Record<
  TicketStatus,
  {label: string; color: string}
> = {
  open: {label: 'Open', color: 'orange'},
  pending_review: {label: 'Pending review', color: 'navy'},
  changes_requested: {label: 'Changes requested', color: 'red'},
  reinspection_scheduled: {label: 'Re-inspection scheduled', color: 'grape'},
  resolved: {label: 'Resolved', color: 'green'},
  // Story 30: closed without a fix.
  withdrawn: {label: 'Withdrawn', color: 'gray'},
};

export const SEVERITY: Record<Severity, {label: string; color: string}> = {
  low: {label: 'Low', color: 'yellow'},
  medium: {label: 'Medium', color: 'orange'},
  high: {label: 'High', color: 'red'},
};

export const CHECKLIST_ANSWER: Record<
  ChecklistAnswer,
  {label: string; color: string}
> = {
  pass: {label: 'Pass', color: 'green'},
  fail: {label: 'Fail', color: 'red'},
  na: {label: 'N/A', color: 'gray'},
};

/** Whether an inspection is completed (story 16), with one colour each. */
export const INSPECTION_STATE: Record<
  'completed' | 'in_progress',
  {label: string; color: string}
> = {
  completed: {label: 'Completed', color: 'green'},
  in_progress: {label: 'In progress', color: 'navy'},
};

/** Grade letters (story 24), with one colour each. */
export const GRADE: Record<Grade['letter'], {color: string}> = {
  A: {color: 'green'},
  B: {color: 'teal'},
  C: {color: 'orange'},
  F: {color: 'red'},
};

/** "9 of 10 items passed"; N/A items are in neither number (AC 24.3). */
export function itemsPassed(grade: Grade): string {
  return `${grade.passed} of ${grade.counted} items passed`;
}

/** A record number such as T-0007, as printed on an inspection form. */
export function recordNumber(prefix: string, id: number): string {
  return `${prefix}-${String(id).padStart(4, '0')}`;
}
