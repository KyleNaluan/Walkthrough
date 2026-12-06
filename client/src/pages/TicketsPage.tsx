import {Button} from '@mantine/core';
import {IconLayoutDashboard} from '@tabler/icons-react';
import {useSearchParams} from 'react-router';
import {useAuth} from '../auth/useAuth';
import {TicketRow} from '../components/tickets/TicketRow';
import {Empty} from '../components/ui/Empty';
import {FilterTabs, type FilterTab} from '../components/ui/FilterTabs';
import {Flag} from '../components/ui/Flag';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {RowList} from '../components/ui/RowList';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {dashboardCountFor} from '../lib/dashboard';
import {useApi} from '../lib/useApi';
import {TICKET_STATUS_LABEL} from '../status';
import type {TicketStatus, TicketSummary} from '../types';
import classes from './TicketsPage.module.css';

const ALL = 'all';

type Tab = TicketStatus | typeof ALL;

const STATUSES = Object.keys(TICKET_STATUS_LABEL) as TicketStatus[];

/** The ?status= value if it is a real status, otherwise null (all). */
function statusFrom(params: URLSearchParams): TicketStatus | null {
  const value = params.get('status');
  return value && value in TICKET_STATUS_LABEL ? (value as TicketStatus) : null;
}

/**
 * The ticket list (story 8). The server sends an inspector every ticket and
 * an owner only their stores' (AC 8.1, 8.2), earliest deadline first
 * (AC 8.3). A tab per status filters it (AC 8.4), each with its count, so
 * the list is fetched once and filtered here. The status is kept in the URL
 * (?status=), so Back returns to it. A dashboard count opens it with ?show=,
 * and the server picks out the tickets in that count (AC 28.3).
 */
export function TicketsPage() {
  const {user} = useAuth();
  const [params, setParams] = useSearchParams();
  const status = statusFrom(params);
  const show = dashboardCountFor(params.get('show'));
  const tickets = useApi<TicketSummary[]>(
    show ? `/api/tickets?show=${show.key}` : '/api/tickets',
  );
  const inspector = user?.role === 'inspector';
  const all = tickets.status === 'done' ? tickets.data : undefined;

  /** Sets or removes one filter, keeping the other. */
  function setFilter(name: 'status' | 'show', value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, {replace: true});
  }

  const tabs: FilterTab<Tab>[] = [
    {key: ALL, label: 'All', count: all?.length},
    ...STATUSES.map((key) => ({
      key,
      label: TICKET_STATUS_LABEL[key],
      count: all?.filter((ticket) => ticket.status === key).length,
    })),
  ];

  return (
    <div data-width="wide">
      <PageTitle
        title="Tickets"
        sub={inspector ? 'All stores' : 'Your stores'}
      />
      <div className={classes.tabs}>
        <FilterTabs
          label="Status"
          tabs={tabs}
          value={status ?? ALL}
          onChange={(key) => setFilter('status', key === ALL ? null : key)}
        />
      </div>
      {show && (
        <div className={classes.showing}>
          <p className={classes.showingLabel}>
            <IconLayoutDashboard size={16} aria-hidden />
            Showing: {show.label}
          </p>
          <Button
            variant="subtle"
            size="sm"
            h={42}
            className={classes.showAll}
            onClick={() => setFilter('show', null)}
          >
            Show all tickets
          </Button>
        </div>
      )}
      {tickets.status === 'loading' && (
        <Panel>
          <SkeletonRows rows={4} />
        </Panel>
      )}
      {tickets.status === 'error' && (
        <Notice tone="bad" title="The tickets could not be loaded">
          {tickets.error.message}
        </Notice>
      )}
      {all && (
        <TicketList
          tickets={
            status ? all.filter((ticket) => ticket.status === status) : all
          }
          empty={
            show && all.length === 0
              ? `No ${show.label.toLowerCase()} right now.`
              : status
                ? `No tickets are ${TICKET_STATUS_LABEL[status].toLowerCase()}.`
                : inspector
                  ? 'No findings have been recorded yet.'
                  : 'Your stores have no tickets.'
          }
        />
      )}
    </div>
  );
}

/** The tickets shown, or why there are none. */
function TicketList({
  tickets,
  empty,
}: {
  tickets: TicketSummary[];
  empty: string;
}) {
  if (tickets.length === 0) return <Empty title="No tickets">{empty}</Empty>;
  const overdue = tickets.filter((ticket) => ticket.overdue).length;
  return (
    <Panel
      title={tickets.length === 1 ? '1 ticket' : `${tickets.length} tickets`}
      sub="Earliest deadline first"
      aside={overdue > 0 && <Flag>{overdue} overdue</Flag>}
    >
      <RowList label="Tickets">
        {tickets.map((ticket) => (
          <TicketRow key={ticket.id} ticket={ticket} withStore />
        ))}
      </RowList>
    </Panel>
  );
}
