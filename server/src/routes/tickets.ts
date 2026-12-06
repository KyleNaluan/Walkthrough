import {Router, type NextFunction, type Request, type Response} from 'express';
import {z} from 'zod';
import * as tickets from '../db/tickets.js';
import type {AppUser, TicketDetail, TicketStatus} from '../db/types.js';
import {
  assertInspectionAccess,
  assertStoreAccess,
  assertTicketAccess,
  storeIdsVisibleTo,
} from '../lib/access.js';
import {countsToward, DASHBOARD_COUNTS} from '../lib/dashboard.js';
import {HttpError} from '../lib/errors.js';
import {
  deletePhoto,
  photoUpload,
  signedPhotoUrl,
  uploadPhoto,
  validatePhoto,
  type ValidPhoto,
} from '../lib/photos.js';
import {
  idField,
  idParam,
  isOverdue,
  nonBlank,
  notInPast,
  parseBody,
  parseParams,
  today,
} from '../lib/validate.js';
import {requireRole, requireUser} from '../middleware/auth.js';

// Stories 8-12 (ticket list, submit a fix, approve, request changes,
// re-inspection), 17 and 18 (request and decide a deadline extension), 26
// (acknowledge a finding) and 30 (edit or withdraw a finding).
export const ticketsRouter = Router();

// Story 8: the ticket list ----------------------------------------------------

const TICKET_STATUSES = [
  'open',
  'pending_review',
  'changes_requested',
  'reinspection_scheduled',
  'resolved',
  'withdrawn',
] as const satisfies readonly TicketStatus[];

const listQuery = z.object({
  status: z.enum(TICKET_STATUSES, 'Unknown status').optional(),
  // One of the dashboard's counts (story 28).
  show: z.enum(DASHBOARD_COUNTS, 'Unknown filter').optional(),
});

/**
 * Every ticket for an inspector, only their stores' for an owner (AC 8.1,
 * 8.2), earliest deadline first (AC 8.3), optionally one status (AC 8.4)
 * and one of the dashboard's counts (AC 28.3).
 */
ticketsRouter.get('/tickets', requireUser, async (req, res) => {
  const {status, show} = listQuery.parse(req.query);
  const storeIds = await storeIdsVisibleTo(req.user!);
  const all = await tickets.listTickets({storeIds, status});
  // The same rule as the dashboard count, so the list matches it (AC 28.3).
  const date = today();
  const rows = show ? all.filter((row) => countsToward(show, row, date)) : all;
  res.json(
    rows.map((row) => ({
      ...row,
      overdue: isOverdue(row.deadline, row.status), // AC 8.5, 8.6
    })),
  );
});

// Story 9: a ticket's page ----------------------------------------------------
// The finding's own photo is GET /tickets/:ticketId/photo in inspections.ts
// (story 7).

const ticketParams = z.object({ticketId: idParam});
const fixPhotoParams = z.object({ticketId: idParam, fixId: idParam});

const NOT_WAITING_FOR_FIX = 'This ticket is not waiting for a fix';

/** A ticket the user may see: 404 if it doesn't exist, 403 if not theirs. */
async function loadTicket(
  user: AppUser,
  ticketId: number,
): Promise<tickets.TicketRecord> {
  const ticket = await tickets.getTicket(ticketId);
  if (!ticket) throw new HttpError(404, 'Ticket not found');
  await assertStoreAccess(user, ticket.store.id);
  return ticket;
}

function withOverdue(ticket: tickets.TicketRecord): TicketDetail {
  return {...ticket, overdue: isOverdue(ticket.deadline, ticket.status)};
}

/** The ticket again after a change, as the page shows it. */
async function reloadTicket(ticketId: number): Promise<TicketDetail> {
  const ticket = await tickets.getTicket(ticketId);
  if (!ticket) throw new HttpError(404, 'Ticket not found');
  return withOverdue(ticket);
}

ticketsRouter.get('/tickets/:ticketId', requireUser, async (req, res) => {
  const {ticketId} = parseParams(ticketParams, req);
  res.json(withOverdue(await loadTicket(req.user!, ticketId)));
});

ticketsRouter.get(
  '/tickets/:ticketId/fixes/:fixId/photo',
  requireUser,
  async (req, res) => {
    const {ticketId, fixId} = parseParams(fixPhotoParams, req);
    await assertTicketAccess(req.user!, ticketId);
    const path = await tickets.fixPhotoPath(ticketId, fixId);
    if (!path) throw new HttpError(404, 'Photo not found');
    res.json({url: await signedPhotoUrl(path)});
  },
);

// Story 9: submit a fix ------------------------------------------------------

/**
 * Runs before the upload is read, so a refused request (AC 9.3, 9.5) never
 * gets as far as storing a photo. submit_fix checks the status again under a
 * lock, in case it changes in between.
 */
async function canSubmitFix(req: Request, _res: Response, next: NextFunction) {
  const {ticketId} = parseParams(ticketParams, req);
  const ticket = await loadTicket(req.user!, ticketId);
  if (ticket.status !== 'open' && ticket.status !== 'changes_requested') {
    throw new HttpError(409, NOT_WAITING_FOR_FIX);
  }
  next();
}

/** Checks both fields at once so the form can mark every problem (AC 9.4). */
async function parseFix(
  req: Request,
): Promise<{description: string; photo: ValidPhoto}> {
  const raw: unknown = req.body?.description;
  const description = typeof raw === 'string' ? raw.trim() : '';
  const fields: Record<string, string> = {};
  if (!description) fields.description = 'Description is required';

  let photo: ValidPhoto | undefined;
  try {
    photo = await validatePhoto(req.file);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    fields.photo = err.message;
  }

  const messages = Object.values(fields);
  if (messages.length > 0) throw new HttpError(400, messages[0], fields);
  return {description, photo: photo!};
}

ticketsRouter.post(
  '/tickets/:ticketId/fixes',
  requireUser,
  requireRole('store_owner'), // AC 9.6
  canSubmitFix,
  photoUpload,
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    const {description, photo} = await parseFix(req);
    const path = await uploadPhoto('fixes', photo);
    try {
      await tickets.submitFix(ticketId, description, path);
    } catch (err) {
      // Nothing was saved, so the photo would be left with no fix.
      await deletePhoto(path);
      throw err;
    }
    res.status(201).json(await reloadTicket(ticketId));
  },
);

// Stories 10-12: approve, request changes or schedule a re-inspection ---------

const NOTHING_TO_REVIEW = 'This ticket has no fix waiting for review';
const COMMENT_REQUIRED = 'A comment is required to request changes';
const DATE_REQUIRED = 'A re-inspection date is required';

const reviewBody = z.object({
  decision: z.enum(
    ['approved', 'changes_requested', 'reinspection_scheduled'],
    'Decision must be approved, changes_requested or reinspection_scheduled',
  ),
  comment: z.string('Comment must be text').trim().optional(),
  scheduledFor: notInPast('Re-inspection date').optional(),
});

ticketsRouter.post(
  '/tickets/:ticketId/review',
  requireUser,
  requireRole('inspector'), // AC 10.3, 12.6
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    const {decision, comment, scheduledFor} = parseBody(reviewBody, req);
    if (decision === 'changes_requested' && !comment) {
      throw new HttpError(400, COMMENT_REQUIRED, {comment: COMMENT_REQUIRED}); // AC 11.2
    }
    if (decision === 'reinspection_scheduled' && !scheduledFor) {
      throw new HttpError(400, DATE_REQUIRED, {scheduledFor: DATE_REQUIRED}); // AC 12.1
    }

    const ticket = await loadTicket(req.user!, ticketId);
    const fixId = await tickets.latestFixId(ticketId);
    if (ticket.status !== 'pending_review' || fixId == null) {
      throw new HttpError(409, NOTHING_TO_REVIEW); // AC 10.2, 12.5
    }
    // review_fix records the reviewer and time, and checks the status again
    // (AC 10.1, 11.1, 12.1).
    if (decision === 'reinspection_scheduled') {
      await tickets.scheduleReinspection(
        fixId,
        req.user!.id,
        comment || null,
        scheduledFor!,
      );
    } else {
      await tickets.reviewFix(fixId, req.user!.id, decision, comment || null);
    }
    res.json(await reloadTicket(ticketId));
  },
);

// Story 12: record a re-inspection --------------------------------------------

const NOT_SCHEDULED = 'This ticket has no re-inspection scheduled';
const WRONG_STORE = "This inspection is not of the ticket's store";

const reinspectionBody = z.object({
  reinspectionId: idField,
  inspectionId: idField,
  outcome: z.enum(['passed', 'failed'], 'Result must be passed or failed'),
});

ticketsRouter.post(
  '/tickets/:ticketId/reinspection',
  requireUser,
  requireRole('inspector'), // AC 12.6
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    const {reinspectionId, inspectionId, outcome} = parseBody(
      reinspectionBody,
      req,
    );
    const ticket = await loadTicket(req.user!, ticketId);
    const store = await assertInspectionAccess(req.user!, inspectionId);
    if (store.id !== ticket.store.id) throw new HttpError(409, WRONG_STORE);
    if (ticket.status !== 'reinspection_scheduled') {
      throw new HttpError(409, NOT_SCHEDULED);
    }
    // record_reinspection links the visit, checks the status again and
    // refuses a re-inspection that is not the one waiting (AC 12.2, 12.3).
    await tickets.recordReinspection(
      ticketId,
      reinspectionId,
      inspectionId,
      outcome,
    );
    res.json(await reloadTicket(ticketId));
  },
);

// Story 17: request a deadline extension --------------------------------------

const ALREADY_RESOLVED = 'This ticket is already resolved';
const WITHDRAWN = 'This finding was withdrawn';

/** 409 for a resolved or withdrawn (story 30) ticket: nothing more to do. */
function assertNotClosed(ticket: tickets.TicketRecord): void {
  if (ticket.status === 'resolved') throw new HttpError(409, ALREADY_RESOLVED);
  if (ticket.status === 'withdrawn') throw new HttpError(409, WITHDRAWN);
}
const ALREADY_WAITING = 'An extension request is already waiting';
const NOT_LATER = 'New deadline must be after the current one';

/** A later deadline than `current`, not in the past, and a reason. */
function extensionBody(current: string) {
  return z.object({
    deadline: z.iso
      .date('New deadline must be a date')
      .refine((date) => date > current, NOT_LATER) // AC 17.2
      .refine((date) => date >= today(), 'New deadline cannot be in the past'),
    reason: nonBlank('Reason'), // AC 17.3
  });
}

ticketsRouter.post(
  '/tickets/:ticketId/extension-requests',
  requireUser,
  requireRole('store_owner'), // AC 17.6: inspectors
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    // Access first, so another store's owner learns nothing but "Access
    // denied" (AC 17.6).
    const ticket = await loadTicket(req.user!, ticketId);
    assertNotClosed(ticket); // AC 17.5
    if (ticket.extensionRequests.some((r) => r.status === 'pending')) {
      throw new HttpError(409, ALREADY_WAITING); // AC 17.4
    }
    const {deadline, reason} = parseBody(extensionBody(ticket.deadline), req);
    // request_extension checks all of this again under a lock, in case the
    // ticket changed in between (AC 17.1).
    await tickets.requestExtension(ticketId, req.user!.id, deadline, reason);
    res.status(201).json(await reloadTicket(ticketId));
  },
);

// Story 18: decide an extension request ---------------------------------------

const NOTHING_WAITING = 'No extension request is waiting';
const ALREADY_DECIDED = 'This extension request has already been decided';
const DENY_COMMENT = 'A comment is required to deny a request';

const decisionParams = z.object({ticketId: idParam, requestId: idParam});
const decisionBody = z.object({
  decision: z.enum(
    ['approved', 'denied'],
    'Decision must be approved or denied',
  ),
  comment: z.string('Comment must be text').trim().optional(),
});

/**
 * Approves or denies the ticket's pending request. The request's ID is in
 * the path, so a page left open can't decide a newer request it never
 * showed.
 */
ticketsRouter.post(
  '/tickets/:ticketId/extension-requests/:requestId/decision',
  requireUser,
  requireRole('inspector'), // AC 18.5
  async (req, res) => {
    const {ticketId, requestId} = parseParams(decisionParams, req);
    const ticket = await loadTicket(req.user!, ticketId);
    // Resolving or withdrawing a ticket closes its request (007, 008), and
    // a closed ticket's deadline no longer matters.
    assertNotClosed(ticket);
    const {decision, comment} = parseBody(decisionBody, req);
    const pending = ticket.extensionRequests.find(
      (r) => r.status === 'pending',
    );
    if (!pending) throw new HttpError(409, NOTHING_WAITING); // AC 18.4
    if (pending.id !== requestId) throw new HttpError(409, ALREADY_DECIDED);
    if (decision === 'denied' && !comment) {
      throw new HttpError(400, DENY_COMMENT, {comment: DENY_COMMENT}); // AC 18.3
    }
    // decide_extension saves the inspector and time, and on approval moves
    // the deadline, so the ticket below is no longer overdue if the new date
    // hasn't passed (AC 18.1, 18.2).
    await tickets.decideExtension(
      requestId,
      req.user!.id,
      decision,
      comment || null,
    );
    res.json(await reloadTicket(ticketId));
  },
);

// Story 26: owner acknowledges a finding --------------------------------------

const ALREADY_ACKNOWLEDGED = 'Already acknowledged';

/**
 * The store's owner says they have seen the finding (AC 26.1). Inspectors and
 * other stores' owners get "Access denied" (AC 26.3).
 */
ticketsRouter.post(
  '/tickets/:ticketId/acknowledge',
  requireUser,
  requireRole('store_owner'),
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    const ticket = await loadTicket(req.user!, ticketId);
    assertNotClosed(ticket);
    if (ticket.acknowledgement) {
      throw new HttpError(409, ALREADY_ACKNOWLEDGED); // AC 26.2
    }
    // acknowledge_ticket checks again under a lock, in case two arrive at once.
    await tickets.acknowledgeTicket(ticketId, req.user!.id);
    res.json(await reloadTicket(ticketId));
  },
);

// Story 30: edit or withdraw a finding ------------------------------------------

const RESPONDED = 'The owner has already responded';
const ALREADY_WITHDRAWN = 'This finding was already withdrawn';
const EXTENSION_WAITING =
  'Decide the waiting extension request before changing the deadline';
const REASON_REQUIRED = 'A reason is required to withdraw a finding';

/** The finding as edited; a new deadline can't be in the past. */
function editBody(current: string) {
  return z.object({
    description: nonBlank('Description'),
    severity: z.enum(['low', 'medium', 'high'], 'Severity is required'),
    // An overdue finding can keep its deadline while the text is fixed.
    deadline: z.iso
      .date('Deadline must be a date')
      .refine(
        (date) => date === current || date >= today(),
        'Deadline cannot be in the past',
      ),
  });
}

/**
 * The inspector changes a finding's description, severity and deadline,
 * until the owner sends a fix (AC 30.1, 30.2). Store owners get "Access
 * denied" (AC 30.4).
 */
ticketsRouter.put(
  '/tickets/:ticketId',
  requireUser,
  requireRole('inspector'),
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    const ticket = await loadTicket(req.user!, ticketId);
    if (ticket.status === 'withdrawn') throw new HttpError(409, WITHDRAWN);
    if (ticket.fixes.length > 0) throw new HttpError(409, RESPONDED); // AC 30.2
    const finding = parseBody(editBody(ticket.deadline), req);
    if (
      finding.deadline !== ticket.deadline &&
      ticket.extensionRequests.some((r) => r.status === 'pending')
    ) {
      throw new HttpError(409, EXTENSION_WAITING, {
        deadline: EXTENSION_WAITING,
      });
    }
    // edit_finding checks again under a lock, so a fix sent meanwhile wins.
    await tickets.editFinding(ticketId, req.user!.id, finding);
    res.json(await reloadTicket(ticketId));
  },
);

const withdrawBody = z.object({
  reason: z.string(REASON_REQUIRED).trim().min(1, REASON_REQUIRED),
});

/**
 * The inspector withdraws a finding with a reason (AC 30.3). It is closed:
 * not open, not overdue, and shown in the timeline. Store owners get
 * "Access denied" (AC 30.4).
 */
ticketsRouter.post(
  '/tickets/:ticketId/withdraw',
  requireUser,
  requireRole('inspector'),
  async (req, res) => {
    const {ticketId} = parseParams(ticketParams, req);
    const ticket = await loadTicket(req.user!, ticketId);
    if (ticket.status === 'resolved') {
      throw new HttpError(409, ALREADY_RESOLVED);
    }
    if (ticket.status === 'withdrawn') {
      throw new HttpError(409, ALREADY_WITHDRAWN);
    }
    const {reason} = parseBody(withdrawBody, req);
    await tickets.withdrawFinding(ticketId, req.user!.id, reason);
    res.json(await reloadTicket(ticketId));
  },
);
