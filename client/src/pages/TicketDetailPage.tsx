import {IconCircleCheck, IconHourglass} from '@tabler/icons-react';
import {useState} from 'react';
import {Link, useParams} from 'react-router';
import {apiGet} from '../api';
import {useAuth} from '../auth/useAuth';
import {Photo} from '../components/Photo';
import {
  AcknowledgeFinding,
  AcknowledgementItem,
} from '../components/tickets/Acknowledgement';
import {
  DeadlineExtension,
  ExtensionBadge,
} from '../components/tickets/DeadlineExtension';
import {
  EditedNote,
  ManageFinding,
  WithdrawnNotice,
} from '../components/tickets/ManageFinding';
import {ReviewForm} from '../components/tickets/ReviewForm';
import {SubmitFixForm} from '../components/tickets/SubmitFixForm';
import {TicketTimeline} from '../components/tickets/TicketTimeline';
import {Crumbs} from '../components/ui/Crumbs';
import {Dl} from '../components/ui/Dl';
import {Facts} from '../components/ui/Facts';
import {Flag} from '../components/ui/Flag';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {SeverityLabel} from '../components/ui/Tag';
import {pendingExtension} from '../lib/extensions';
import {formatDate, formatShortDate} from '../lib/format';
import {useApi} from '../lib/useApi';
import {TICKET_STATUS_LABEL, recordNumber} from '../status';
import type {TicketDetail} from '../types';
import classes from './TicketDetailPage.module.css';

/** What an owner sees in place of the fix form when none can be sent. */
const OWNER_NOTE: Partial<Record<TicketDetail['status'], string>> = {
  pending_review: 'Your fix has been sent and is waiting for review.',
  reinspection_scheduled: 'A re-inspection has been scheduled.',
  resolved: 'This ticket is resolved. No further fix is needed.',
};

/** Where an inspector records a scheduled re-inspection (story 12). */
const INSPECTOR_NOTE =
  'Start an inspection of this store to record the re-inspection result.';

/**
 * The top of the page: severity, status and flags, the finding, its store
 * and record number, and a strip with the deadline and when it was recorded.
 */
function TicketHeader({ticket}: {ticket: TicketDetail}) {
  const {user} = useAuth();
  const record = recordNumber('T', ticket.id);
  const reinspection = ticket.reinspections.find(
    (visit) => visit.outcome === 'pending',
  );
  return (
    <Panel>
      <div className={classes.head}>
        <ul className={classes.flags} aria-label="Ticket status">
          <li>
            <SeverityLabel severity={ticket.severity} />
          </li>
          <li className={classes.status}>
            {TICKET_STATUS_LABEL[ticket.status]}
          </li>
          {ticket.overdue && (
            <li>
              <Flag>Overdue</Flag>
            </li>
          )}
          {pendingExtension(ticket) && (
            <li>
              <ExtensionBadge />
            </li>
          )}
          <AcknowledgementItem
            ticket={ticket}
            forInspector={user?.role === 'inspector'}
          />
        </ul>
        <h1 className={classes.title}>{ticket.description}</h1>
        <p className={classes.sub}>
          <Link to={`/stores/${ticket.store.id}`} className={classes.store}>
            {ticket.store.name}
          </Link>{' '}
          · <span className={classes.mono}>{record}</span>
        </p>
      </div>
      <div className={classes.strip}>
        <Facts
          items={[
            ticket.overdue ? (
              <>
                Deadline{' '}
                <span className={classes.red}>
                  {formatShortDate(ticket.deadline)}, overdue
                </span>
              </>
            ) : (
              <>
                Deadline <b>{formatShortDate(ticket.deadline)}</b>
              </>
            ),
            reinspection && (
              <>
                Re-inspection{' '}
                <b>{formatShortDate(reinspection.scheduledFor)}</b>
              </>
            ),
            <>
              Recorded <b>{formatShortDate(ticket.recordedAt)}</b>
            </>,
          ]}
        />
      </div>
    </Panel>
  );
}

/** The finding as recorded: store, deadline, times and its photo. */
function FindingPanel({ticket}: {ticket: TicketDetail}) {
  return (
    <Panel title="Finding">
      <Dl
        rows={[
          [
            'Store',
            <Link
              key="store"
              to={`/stores/${ticket.store.id}`}
              className={classes.store}
            >
              {ticket.store.name}
            </Link>,
          ],
          [
            'Deadline',
            <span
              key="deadline"
              className={ticket.overdue ? classes.red : undefined}
            >
              {formatDate(ticket.deadline)}
            </span>,
          ],
          ['Recorded', formatDate(ticket.recordedAt)],
          [
            'Inspection',
            <span key="inspection" className={classes.mono}>
              {recordNumber('INS', ticket.inspectionId)}
            </span>,
          ],
        ]}
      />
      <div className={classes.findingFoot}>
        <EditedNote ticket={ticket} />
        <Photo
          alt="Photo of the finding"
          src={() =>
            apiGet<{url: string}>(`/api/tickets/${ticket.id}/photo`).then(
              (res) => res.url,
            )
          }
        />
      </div>
    </Panel>
  );
}

function Ticket({
  ticket,
  onChange,
}: {
  ticket: TicketDetail;
  onChange: (ticket: TicketDetail) => void;
}) {
  const {user} = useAuth();
  const isOwner = user?.role === 'store_owner';
  const canSubmitFix =
    isOwner &&
    (ticket.status === 'open' || ticket.status === 'changes_requested');
  const canReview =
    user?.role === 'inspector' && ticket.status === 'pending_review';
  const latestReview = ticket.fixes.at(-1)?.review;
  const note = isOwner
    ? OWNER_NOTE[ticket.status]
    : ticket.status === 'reinspection_scheduled'
      ? INSPECTOR_NOTE
      : undefined;

  return (
    <>
      <TicketHeader ticket={ticket} />
      <WithdrawnNotice ticket={ticket} />
      {isOwner && <AcknowledgeFinding ticket={ticket} onChange={onChange} />}

      {/* AC 11.3: the owner sees what still needs to be done. */}
      {ticket.status === 'changes_requested' &&
        latestReview?.decision === 'changes_requested' &&
        latestReview.comment && (
          <Notice
            tone="bad"
            title={`Changes requested by ${latestReview.reviewerName}`}
          >
            {latestReview.comment}
          </Notice>
        )}

      {/* On phones the finding comes first; on a desktop it is the side
          column beside the timeline and the next step. */}
      <div className={classes.grid}>
        <div className={classes.side}>
          <FindingPanel ticket={ticket} />
        </div>
        <div className={classes.main}>
          <TicketTimeline ticket={ticket} />

          {canSubmitFix && (
            <Panel
              title={
                ticket.status === 'changes_requested'
                  ? 'Submit another fix'
                  : 'Submit a fix'
              }
            >
              <SubmitFixForm ticketId={ticket.id} onSubmitted={onChange} />
            </Panel>
          )}
          {note && (
            <Panel>
              <p className={classes.note}>
                {ticket.status === 'resolved' ? (
                  <IconCircleCheck size={18} aria-hidden />
                ) : (
                  <IconHourglass size={18} aria-hidden />
                )}
                {note}
              </p>
            </Panel>
          )}

          {canReview && (
            <Panel title="Review the latest fix">
              <ReviewForm ticketId={ticket.id} onReviewed={onChange} />
            </Panel>
          )}

          <DeadlineExtension ticket={ticket} onChange={onChange} />

          {user?.role === 'inspector' && (
            <ManageFinding ticket={ticket} onChange={onChange} />
          )}
        </div>
      </div>
    </>
  );
}

/**
 * One ticket: the finding, a timeline of its history (story 13), and the
 * next step for whoever is looking. Owners submit fixes (story 9) and ask for
 * a later deadline (story 17); inspectors approve (story 10) or request
 * changes (story 11) and decide extension requests (story 18). Owners
 * acknowledge a finding and inspectors see whether they have (story 26).
 * Inspectors edit or withdraw a finding (story 30). The server
 * checks access and status for each step.
 */
export function TicketDetailPage() {
  const {ticketId} = useParams();
  const loaded = useApi<TicketDetail>(`/api/tickets/${ticketId}`);
  // The ticket as a submit or review returned it, newer than `loaded`.
  const [updated, setUpdated] = useState<TicketDetail | null>(null);
  const ticket =
    updated && String(updated.id) === ticketId
      ? updated
      : loaded.status === 'done'
        ? loaded.data
        : null;

  return (
    <div data-width="wide">
      <Crumbs
        items={[
          {label: 'Tickets', to: '/tickets'},
          {label: ticket ? recordNumber('T', ticket.id) : 'Ticket'},
        ]}
      />
      {!ticket && loaded.status === 'loading' && (
        <Panel>
          <SkeletonRows rows={2} />
        </Panel>
      )}
      {!ticket && loaded.status === 'error' && (
        <>
          <PageTitle title="Ticket" />
          <Notice tone="bad" title={loaded.error.message} />
        </>
      )}
      {ticket && <Ticket ticket={ticket} onChange={setUpdated} />}
    </div>
  );
}
