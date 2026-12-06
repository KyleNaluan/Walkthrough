import {Link} from 'react-router';
import {formatShortDate} from '../../lib/format';
import {recordNumber, TICKET_STATUS_LABEL} from '../../status';
import type {TicketSummary} from '../../types';
import {SeverityLabel} from '../ui/Tag';
import classes from './TicketRow.module.css';

/**
 * One ticket in a list, linking to its page (story 9): severity,
 * description, status, deadline and record number, with an overdue one
 * marked red (AC 8.5). `withStore` adds the store's name, for lists that
 * cover more than one store.
 */
export function TicketRow({
  ticket,
  withStore,
}: {
  ticket: TicketSummary;
  withStore?: boolean;
}) {
  const due = formatShortDate(ticket.deadline);
  return (
    <li className={classes.item} data-overdue={ticket.overdue || undefined}>
      <Link
        to={`/tickets/${ticket.id}`}
        className={classes.ticket}
        data-store={withStore || undefined}
      >
        <span className={classes.severity}>
          <SeverityLabel severity={ticket.severity} />
        </span>
        <span className={classes.description}>{ticket.description}</span>
        <span className={classes.status}>
          {TICKET_STATUS_LABEL[ticket.status]}
        </span>
        {withStore && (
          <span className={classes.store}>{ticket.store.name}</span>
        )}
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
