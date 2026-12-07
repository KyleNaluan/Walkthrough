import {IconChevronRight} from '@tabler/icons-react';
import {useAuth} from '../auth/useAuth';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {Row, RowLink, RowList} from '../components/ui/RowList';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {DASHBOARD_COUNTS} from '../lib/dashboard';
import {useApi} from '../lib/useApi';
import type {DashboardCounts} from '../types';
import classes from './DashboardPage.module.css';

/**
 * The inspector dashboard (story 28): how many fixes wait for review, how
 * many tickets are overdue and how many re-inspections are due, across every
 * store. A count above zero opens the ticket list showing those tickets
 * (AC 28.3). The server refuses store owners too (AC 28.5); this just says so
 * without asking for the counts.
 */
export function DashboardPage() {
  const {user} = useAuth();
  if (user?.role !== 'inspector') {
    return <Notice tone="bad" title="Access denied" />;
  }
  return <InspectorDashboard />;
}

function InspectorDashboard() {
  const counts = useApi<DashboardCounts>('/api/dashboard');
  return (
    <>
      <PageTitle title="Dashboard" sub="All stores" />
      {counts.status === 'loading' && (
        <Panel>
          <SkeletonRows rows={3} />
        </Panel>
      )}
      {counts.status === 'error' && (
        <Notice tone="bad" title="The counts could not be loaded">
          {counts.error.message}
        </Notice>
      )}
      {counts.status === 'done' &&
        (DASHBOARD_COUNTS.every(({field}) => counts.data[field] === 0) ? (
          // AC 28.4
          <Notice tone="ok" title="Nothing waiting">
            No fixes to review, overdue tickets or re-inspections due.
          </Notice>
        ) : (
          <Panel>
            <RowList label="Counts">
              {DASHBOARD_COUNTS.map((count) => (
                <CountRow
                  key={count.key}
                  to={`/tickets?show=${count.key}`}
                  value={counts.data[count.field]}
                  label={count.label}
                  hint={count.hint}
                  overdue={count.key === 'overdue'}
                />
              ))}
            </RowList>
          </Panel>
        ))}
    </>
  );
}

/**
 * One count. Above zero it links to the tickets it counts (AC 28.3), and
 * overdue tickets are marked red.
 */
function CountRow({
  to,
  value,
  label,
  hint,
  overdue,
}: {
  to: string;
  value: number;
  label: string;
  hint: string;
  overdue: boolean;
}) {
  const red = overdue && value > 0;
  const body = (
    <span className={classes.count}>
      <span
        className={classes.value}
        data-zero={value === 0 || undefined}
        data-red={red || undefined}
      >
        {value}
      </span>
      <span className={classes.text}>
        <span className={classes.label}>{label}</span>
        <span className={classes.hint}>{hint}</span>
      </span>
      {value > 0 && (
        <IconChevronRight size={18} className={classes.chevron} aria-hidden />
      )}
    </span>
  );
  if (value === 0) return <Row>{body}</Row>;
  return (
    <RowLink to={to} edge={red ? 'overdue' : undefined}>
      {body}
    </RowLink>
  );
}
