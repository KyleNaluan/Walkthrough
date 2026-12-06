import {Link} from 'react-router';
import {isClosed} from '../lib/closed';
import {formatShortDate} from '../lib/format';
import {useApi} from '../lib/useApi';
import {recordNumber, TICKET_STATUS} from '../status';
import type {TicketSummary} from '../types';
import classes from './StoreFindings.module.css';
import {Flag} from './ui/Flag';
import {Panel} from './ui/Panel';
import {SkeletonRows} from './ui/SkeletonRows';
import {SeverityLabel} from './ui/Tag';

/** One open finding, linking to its ticket (story 9). */
function FindingRow({ticket}: {ticket: TicketSummary}) {
  const due = formatShortDate(ticket.deadline);
  return (
    <li className={classes.item} data-overdue={ticket.overdue || undefined}>
      <Link to={`/tickets/${ticket.id}`} className={classes.finding}>
        <span className={classes.severity}>
          <SeverityLabel severity={ticket.severity} />
        </span>
        <span className={classes.description}>{ticket.description}</span>
        <span className={classes.status}>
          {TICKET_STATUS[ticket.status].label}
        </span>
        <span className={classes.due}>
          {ticket.overdue ? (
            <span className={classes.red}>Overdue since {due}</span>
          ) : (
            `Due ${due}`
          )}
        </span>
        <span className={classes.record}>{recordNumber('T', ticket.id)}</span>
      </Link>
    </li>
  );
}

/**
 * The store's findings that are not resolved or withdrawn, earliest deadline
 * first as the server sends them (AC 8.3), with the overdue ones marked red
 * (AC 8.5). The server sends an owner only their own stores' tickets (AC
 * 8.2), so this store's are picked out here.
 */
export function StoreFindings({storeId}: {storeId: number}) {
  const tickets = useApi<TicketSummary[]>('/api/tickets');
  const open =
    tickets.status === 'done'
      ? tickets.data.filter(
          (ticket) => ticket.store.id === storeId && !isClosed(ticket.status),
        )
      : [];
  const overdue = open.filter((ticket) => ticket.overdue).length;
  return (
    <Panel
      title="Open findings"
      count={tickets.status === 'done' ? open.length : undefined}
      aside={overdue > 0 && <Flag>{overdue} overdue</Flag>}
    >
      {tickets.status === 'loading' && <SkeletonRows rows={2} />}
      {tickets.status === 'error' && (
        <p role="alert" className={classes.failed}>
          {tickets.error.message}
        </p>
      )}
      {tickets.status === 'done' &&
        (open.length === 0 ? (
          <p className={classes.none}>No open findings.</p>
        ) : (
          <ul className={classes.list} aria-label="Open findings">
            {open.map((ticket) => (
              <FindingRow key={ticket.id} ticket={ticket} />
            ))}
          </ul>
        ))}
    </Panel>
  );
}
