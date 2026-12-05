import type {Grade} from '../lib/grade.js';

// Value lists from database/001_schema.sql.
export type UserRole = 'inspector' | 'store_owner';
export type Severity = 'low' | 'medium' | 'high';
export type TicketStatus =
  | 'open'
  | 'pending_review'
  | 'changes_requested'
  | 'reinspection_scheduled'
  | 'resolved'
  // From 008: closed without a fix, like resolved (story 30).
  | 'withdrawn';
export type ReviewDecision =
  'approved' | 'changes_requested' | 'reinspection_scheduled';
export type ReinspectionOutcome = 'pending' | 'passed' | 'failed';
// From database/004_checklist.sql.
export type ChecklistAnswer = 'pass' | 'fail' | 'na';
// From database/007_extension_requests.sql.
// closed: the ticket was resolved before an inspector decided.
export type ExtensionStatus = 'pending' | 'approved' | 'denied' | 'closed';

// Rows as Supabase returns them.
export interface AppUserRow {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: UserRole;
}

export interface StoreRow {
  store_id: number;
  name: string;
  address: string;
  owner_id: string;
}

// From database/010_store_suspensions.sql.
export interface StoreSuspensionRow {
  store_suspension_id: number;
  store_id: number;
  reason: string;
  suspended_at: string;
  lifted_at: string | null;
}

export interface InspectionRow {
  inspection_id: number;
  started_at: string;
  store_id: number;
  inspector_id: string;
  completed_at: string | null;
}

export interface TicketRow {
  ticket_id: number;
  description: string;
  severity: Severity;
  deadline: string;
  recorded_at: string;
  status: TicketStatus;
  inspection_id: number;
}

// The camelCase objects the rest of the server uses.
export interface AppUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
}

export interface Store {
  id: number;
  name: string;
  address: string;
  ownerId: string;
}

/** A store suspension (story 29). It is active while liftedAt is null. */
export interface StoreSuspension {
  id: number;
  storeId: number;
  reason: string;
  suspendedAt: string;
  liftedAt: string | null;
}

/** A store as the store list and store page get it, with any suspension. */
export interface StoreWithSuspension extends Store {
  /** The active suspension, or null if the store is not suspended. */
  suspension: StoreSuspension | null;
}

export interface Inspection {
  id: number;
  startedAt: string;
  storeId: number;
  inspectorId: string;
  completedAt: string | null;
}

/** A row of a store's inspection history (story 14). */
export interface InspectionSummary {
  id: number;
  startedAt: string;
  inspector: {firstName: string; lastName: string};
  findingCount: number;
  completedAt: string | null;
  grade: Grade | null;
}

export interface Ticket {
  id: number;
  description: string;
  severity: Severity;
  deadline: string;
  recordedAt: string;
  status: TicketStatus;
  inspectionId: number;
}

/**
 * A row of the ticket list (story 8), with the ID of the re-inspection
 * waiting for a result, if any (story 12).
 */
export interface TicketSummary {
  id: number;
  description: string;
  severity: Severity;
  deadline: string;
  status: TicketStatus;
  overdue: boolean;
  store: {id: number; name: string};
  reinspectionId: number | null;
  /** The date of that re-inspection (YYYY-MM-DD), or null (story 28). */
  reinspectionScheduledFor: string | null;
}

/** An inspector's decision on one fix round. Photo paths are never sent. */
export interface FixReview {
  decision: ReviewDecision;
  comment: string | null;
  reviewedAt: string;
  reviewerName: string;
}

/** One fix round: what the owner sent and, once reviewed, the review. */
export interface FixSubmission {
  id: number;
  description: string;
  submittedAt: string;
  review: FixReview | null;
}

/** A re-inspection; `visit` stays null until its result is recorded. */
export interface Reinspection {
  id: number;
  scheduledFor: string;
  outcome: ReinspectionOutcome;
  createdAt: string;
  visit: {
    inspectionId: number;
    startedAt: string;
    inspectorName: string;
  } | null;
}

/** An inspector withdrawing a finding, with the reason (story 30). */
export interface Withdrawal {
  withdrawnAt: string;
  inspectorName: string;
  reason: string;
}

/** The last change to a finding's description, severity or deadline. */
export interface FindingEdit {
  editedAt: string;
  inspectorName: string;
}

/** Who acknowledged a finding for the store, and when (story 26). */
export interface Acknowledgement {
  acknowledgedAt: string;
  ownerName: string;
}

/** An inspector's decision on an extension request (story 18). */
export interface ExtensionDecision {
  comment: string | null;
  decidedAt: string;
  deciderName: string;
}

/**
 * An owner's request for a later deadline (story 17). `previousDeadline` is
 * the deadline when they asked; `decision` stays null while it is pending,
 * and for a request closed because the ticket was resolved.
 */
export interface ExtensionRequest {
  id: number;
  previousDeadline: string;
  requestedDeadline: string;
  reason: string;
  requestedAt: string;
  requesterName: string;
  status: ExtensionStatus;
  decision: ExtensionDecision | null;
}

/**
 * A ticket with its store, every fix round, every re-inspection and every
 * extension request, oldest first.
 */
export interface TicketDetail {
  id: number;
  description: string;
  severity: Severity;
  deadline: string;
  recordedAt: string;
  status: TicketStatus;
  overdue: boolean;
  inspectionId: number;
  store: {id: number; name: string};
  fixes: FixSubmission[];
  reinspections: Reinspection[];
  extensionRequests: ExtensionRequest[];
  /** The owner's acknowledgement of the finding, or null (story 26). */
  acknowledgement: Acknowledgement | null;
  /** Why and by whom the finding was withdrawn, or null (story 30). */
  withdrawal: Withdrawal | null;
  /** The last edit of the finding, or null if never edited (story 30). */
  edit: FindingEdit | null;
}

/**
 * A checklist item with an inspection's answer, or null if not answered yet;
 * `ticketId` is the finding a failed item is for (story 15).
 */
export interface ChecklistEntry {
  id: number;
  text: string;
  answer: ChecklistAnswer | null;
  ticketId: number | null;
}

/** How many items a completed inspection passed, failed and marked N/A. */
export type ChecklistSummary = Record<ChecklistAnswer, number>;

// Story 27: in-app notifications (009).
export type NotificationKind =
  | 'new_finding'
  | 'fix_submitted'
  | 'fix_approved'
  | 'changes_requested'
  | 'reinspection_scheduled'
  | 'reinspection_passed'
  | 'reinspection_failed'
  | 'deadline_soon';

/** One notification about a ticket; `deadline` only for deadline_soon. */
export interface Notification {
  id: number;
  kind: NotificationKind;
  ticketId: number;
  ticketDescription: string;
  storeName: string;
  deadline: string | null;
  createdAt: string;
  readAt: string | null;
}
