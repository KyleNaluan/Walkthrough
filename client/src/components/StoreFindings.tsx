import {isClosed} from '../lib/closed';
import {useApi} from '../lib/useApi';
import type {TicketSummary} from '../types';
import classes from './StoreFindings.module.css';
import {TicketRow} from './tickets/TicketRow';
import {Flag} from './ui/Flag';
import {Panel} from './ui/Panel';
import {RowList} from './ui/RowList';
import {SkeletonRows} from './ui/SkeletonRows';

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
          <RowList label="Open findings">
            {open.map((ticket) => (
              <TicketRow key={ticket.id} ticket={ticket} />
            ))}
          </RowList>
        ))}
    </Panel>
  );
}
