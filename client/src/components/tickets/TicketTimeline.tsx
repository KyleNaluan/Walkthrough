import type {ReactNode} from 'react';
import {apiGet} from '../../api';
import {formatDate, formatDateTime} from '../../lib/format';
import {ROLE_LABEL, recordNumber} from '../../status';
import type {
  ExtensionRequest,
  FixReview,
  FixSubmission,
  Reinspection,
  ReinspectionOutcome,
  ReviewDecision,
  TicketDetail,
} from '../../types';
import {Photo} from '../Photo';
import {Panel} from '../ui/Panel';
import {Tag, type TagTone} from '../ui/Tag';
import classes from './TicketTimeline.module.css';

const DECISION: Record<ReviewDecision, {label: string; tone: TagTone}> = {
  approved: {label: 'Approved', tone: 'pass'},
  changes_requested: {label: 'Changes requested', tone: 'fail'},
  reinspection_scheduled: {label: 'Re-inspection scheduled', tone: 'info'},
};

const OUTCOME: Record<ReinspectionOutcome, string> = {
  pending: 'Re-inspection due',
  passed: 'Re-inspection passed',
  failed: 'Re-inspection failed',
};

/** Someone's own words, such as a fix, a reason or a comment. */
function Said({children}: {children: ReactNode}) {
  return <p className={classes.said}>{children}</p>;
}

/** A note on where things stand, such as "Waiting for review". */
function Note({children}: {children: ReactNode}) {
  return <p className={classes.note}>{children}</p>;
}

function Review({review}: {review: FixReview}) {
  const {label, tone} = DECISION[review.decision];
  return (
    <div className={classes.review}>
      <p className={classes.reviewHead}>
        <Tag tone={tone}>{label}</Tag>
        <span>
          by {review.reviewerName} · {formatDateTime(review.reviewedAt)}
        </span>
      </p>
      {review.comment && <Said>{review.comment}</Said>}
    </div>
  );
}

function Fix({
  ticketId,
  fix,
  number,
}: {
  ticketId: number;
  fix: FixSubmission;
  number: number;
}) {
  return (
    <>
      <Said>{fix.description}</Said>
      <div className={classes.photo}>
        <Photo
          alt={`Photo for fix ${number}`}
          src={() =>
            apiGet<{url: string}>(
              `/api/tickets/${ticketId}/fixes/${fix.id}/photo`,
            ).then((res) => res.url)
          }
        />
      </div>
      {fix.review ? (
        <Review review={fix.review} />
      ) : (
        <Note>Waiting for review</Note>
      )}
    </>
  );
}

/**
 * A timestamp in microseconds. Postgres keeps microseconds, which
 * Date.parse drops, so events less than a millisecond apart stay in order.
 */
function microseconds(timestamp: string): number {
  const fraction = /\.(\d+)/.exec(timestamp)?.[1] ?? '';
  return (
    Date.parse(timestamp.replace(/\.\d+/, '')) * 1000 +
    Number(fraction.slice(0, 6).padEnd(6, '0'))
  );
}

interface Entry {
  key: string;
  /** When it happened, in microseconds, for the order. */
  at: number;
  label: string;
  title: string;
  date: string;
  /** Who did it, such as "by Jordan Reyes", or their role. */
  who?: ReactNode;
  body?: ReactNode;
}

function reinspectionEntry(reinspection: Reinspection, number: number): Entry {
  const {visit} = reinspection;
  return {
    key: `reinspection-${reinspection.id}`,
    // Never before the review that scheduled it.
    at: Math.max(
      microseconds(reinspection.createdAt),
      visit ? microseconds(visit.startedAt) : 0,
    ),
    label: `Re-inspection ${number}`,
    title: OUTCOME[reinspection.outcome],
    date: visit
      ? formatDateTime(visit.startedAt)
      : `Due ${formatDate(reinspection.scheduledFor)}`,
    who: visit && (
      <>
        {recordNumber('INS', visit.inspectionId)} by {visit.inspectorName}
      </>
    ),
  };
}

/** What the owner asked for and why (story 17). */
function ExtensionAsked({request}: {request: ExtensionRequest}) {
  return (
    <>
      <p className={classes.line}>
        From {formatDate(request.previousDeadline)} to{' '}
        <b>{formatDate(request.requestedDeadline)}</b>
      </p>
      <Said>{request.reason}</Said>
      {request.status === 'pending' && <Note>Waiting for a decision</Note>}
      {request.status === 'closed' && (
        <Note>Closed without a decision when the ticket was resolved</Note>
      )}
    </>
  );
}

/** What the inspector decided (story 18). */
function ExtensionDecided({request}: {request: ExtensionRequest}) {
  const {decision} = request;
  if (!decision) return null;
  return (
    <>
      <p className={classes.line}>
        {request.status === 'approved' ? 'Deadline moved to' : 'Deadline stays'}{' '}
        <b>
          {formatDate(
            request.status === 'approved'
              ? request.requestedDeadline
              : request.previousDeadline,
          )}
        </b>
      </p>
      {decision.comment && <Said>{decision.comment}</Said>}
    </>
  );
}

/** Each request, and each decision once made (AC 17.1, 18.1, 18.2). */
function extensionEntries(requests: ExtensionRequest[]): Entry[] {
  return requests.flatMap((request, index) => {
    const asked: Entry = {
      key: `extension-${request.id}`,
      at: microseconds(request.requestedAt),
      label: `Extension request ${index + 1}`,
      title: 'Extension requested',
      date: formatDateTime(request.requestedAt),
      who: `by ${request.requesterName}`,
      body: <ExtensionAsked request={request} />,
    };
    if (!request.decision) return [asked];
    const approved = request.status === 'approved';
    return [
      asked,
      {
        key: `extension-decision-${request.id}`,
        at: microseconds(request.decision.decidedAt),
        label: `Extension decision ${index + 1}`,
        title: approved ? 'Extension approved' : 'Extension denied',
        date: formatDateTime(request.decision.decidedAt),
        who: `by ${request.decision.deciderName}`,
        body: <ExtensionDecided request={request} />,
      },
    ];
  });
}

/**
 * The finding, each fix round with its review, each re-inspection and each
 * extension request, oldest first (AC 13.1, 17.1). A review always comes
 * before the next fix or re-inspection result, so it stays with its fix.
 */
function entries(ticket: TicketDetail): Entry[] {
  return [
    {
      key: 'finding',
      at: microseconds(ticket.recordedAt),
      label: 'Finding',
      title: 'Finding recorded',
      date: formatDateTime(ticket.recordedAt),
      // The ticket carries no names for these two, so the role stands in.
      who: ROLE_LABEL.inspector,
    },
    ...ticket.fixes.map((fix, index) => ({
      key: `fix-${fix.id}`,
      at: microseconds(fix.submittedAt),
      label: `Fix ${index + 1}`,
      title: `Fix ${index + 1} submitted`,
      date: formatDateTime(fix.submittedAt),
      who: ROLE_LABEL.store_owner,
      body: <Fix ticketId={ticket.id} fix={fix} number={index + 1} />,
    })),
    ...ticket.reinspections.map((reinspection, index) =>
      reinspectionEntry(reinspection, index + 1),
    ),
    ...extensionEntries(ticket.extensionRequests),
    ...acknowledgementEntries(ticket),
    ...findingChangeEntries(ticket),
  ].sort((a, b) => a.at - b.at);
}

/** When the owner acknowledged the finding, if they have (AC 26.1). */
function acknowledgementEntries(ticket: TicketDetail): Entry[] {
  const {acknowledgement} = ticket;
  if (!acknowledgement) return [];
  return [
    {
      key: 'acknowledged',
      at: microseconds(acknowledgement.acknowledgedAt),
      label: 'Acknowledgement',
      title: `Acknowledged by ${acknowledgement.ownerName}`,
      date: formatDateTime(acknowledgement.acknowledgedAt),
    },
  ];
}

/** The last edit and the withdrawal, if any (AC 30.1, 30.3). */
function findingChangeEntries(ticket: TicketDetail): Entry[] {
  const changes: Entry[] = [];
  if (ticket.edit) {
    changes.push({
      key: 'edited',
      at: microseconds(ticket.edit.editedAt),
      label: 'Finding edit',
      title: 'Finding edited',
      date: formatDateTime(ticket.edit.editedAt),
      who: `by ${ticket.edit.inspectorName}`,
    });
  }
  if (ticket.withdrawal) {
    changes.push({
      key: 'withdrawn',
      at: microseconds(ticket.withdrawal.withdrawnAt),
      label: 'Withdrawal',
      title: 'Finding withdrawn',
      date: formatDateTime(ticket.withdrawal.withdrawnAt),
      who: `by ${ticket.withdrawal.inspectorName}`,
      body: <Said>{ticket.withdrawal.reason}</Said>,
    });
  }
  return changes;
}

/**
 * A ticket's history in its own panel, oldest first (story 13). Each event
 * is a group named by what it is, such as "Fix 2", with its time beside the
 * title.
 */
export function TicketTimeline({ticket}: {ticket: TicketDetail}) {
  const items = entries(ticket);
  return (
    <Panel title="Timeline" count={items.length} sub="Oldest first">
      <ol className={classes.list}>
        {items.map((item) => (
          <li key={item.key} className={classes.item}>
            <div role="group" aria-label={item.label} className={classes.event}>
              <p className={classes.title}>{item.title}</p>
              <span className={classes.when}>{item.date}</span>
              {item.who && <p className={classes.who}>{item.who}</p>}
              {item.body && <div className={classes.body}>{item.body}</div>}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
