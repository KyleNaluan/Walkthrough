import {Button, CloseButton, Skeleton, TextInput} from '@mantine/core';
import {IconPlus, IconSearch} from '@tabler/icons-react';
import type {ReactNode} from 'react';
import {Link, useSearchParams} from 'react-router';
import {useAuth} from '../auth/useAuth';
import {Flag} from '../components/ui/Flag';
import {GradePlacard} from '../components/ui/GradePlacard';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {RowLink, RowList} from '../components/ui/RowList';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {formatDate, formatShortDate} from '../lib/format';
import {searchStores} from '../lib/searchStores';
import {useApi} from '../lib/useApi';
import {useDesktop} from '../lib/useDesktop';
import {useStoreSummaries, type SummaryState} from '../lib/useStoreSummaries';
import type {Store, StoreSummary} from '../types';
import classes from './StoresPage.module.css';

function countLabel(shown: number, total: number): string {
  const stores = total === 1 ? '1 store' : `${total} stores`;
  return shown === total ? stores : `${shown} of ${stores}`;
}

/**
 * When the store was last inspected, or that one is under way. A phone row
 * gives the date without this year's year.
 */
function lastInspected(summary: StoreSummary, short = false): string {
  if (summary.lastInspection && !summary.lastInspection.completedAt) {
    return 'In progress';
  }
  if (!summary.lastCompleted) return 'Not inspected yet';
  const {completedAt} = summary.lastCompleted;
  return short ? formatShortDate(completedAt) : formatDate(completedAt);
}

/** The latest completed inspection's grade (AC 24.6). */
function Placard({summary, size}: {summary: StoreSummary; size: number}) {
  return (
    <GradePlacard grade={summary.lastCompleted?.grade ?? null} size={size} />
  );
}

function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Panel>
      <div className={classes.empty}>
        <h2>{title}</h2>
        <p>{children}</p>
        {action}
      </div>
    </Panel>
  );
}

/**
 * The store list. Inspectors get every store (story 2); the server sends an
 * owner only their own (story 3), so an owner never sees the full list.
 * The search box filters that list by name or address (story 19). The text
 * is kept in the address (?q=), so Back from a store returns to the results.
 * Each row fills in its grade, findings and last inspection from the store's
 * summary as it arrives.
 */
export function StoresPage() {
  const {user} = useAuth();
  const stores = useApi<Store[]>('/api/stores');
  const summaries = useStoreSummaries(
    stores.status === 'done' ? stores.data.map((store) => store.id) : [],
  );
  const inspector = user?.role === 'inspector';
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';

  function setQuery(value: string) {
    // Replace, not push, so each keystroke is not its own Back step.
    setParams(value ? {q: value} : {}, {replace: true});
  }

  return (
    <div data-width="wide">
      <PageTitle
        title="Stores"
        sub={inspector ? 'All stores' : 'Your stores'}
        action={
          // The server refuses owners too (AC 23.6).
          inspector && (
            <Button
              component={Link}
              to="/stores/new"
              leftSection={<IconPlus size={16} />}
            >
              Add store
            </Button>
          )
        }
      />
      {stores.status === 'loading' && (
        <Panel>
          <SkeletonRows rows={4} />
        </Panel>
      )}
      {stores.status === 'error' && (
        <Notice tone="bad" title="The stores could not be loaded">
          {stores.error.message}
        </Notice>
      )}
      {stores.status === 'done' &&
        (stores.data.length === 0 ? (
          <Empty title={inspector ? 'No stores' : 'No stores yet'}>
            {inspector
              ? 'No stores have been added yet.'
              : 'No stores are linked to your account yet.'}
          </Empty>
        ) : (
          <StoreResults
            stores={stores.data}
            summaries={summaries}
            query={query}
            onQueryChange={setQuery}
          />
        ))}
    </div>
  );
}

function StoreResults({
  stores,
  summaries,
  query,
  onQueryChange,
}: {
  stores: Store[];
  summaries: (storeId: number) => SummaryState;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const desktop = useDesktop();
  const shown = searchStores(stores, query);
  return (
    <>
      <div className={classes.toolbar}>
        <p className={classes.count} aria-live="polite">
          {countLabel(shown.length, stores.length)}
        </p>
        <TextInput
          className={classes.search}
          // Not type="search": Chrome would add a second clear button.
          inputMode="search"
          enterKeyHint="search"
          aria-label="Search stores"
          placeholder="Search by name or address"
          value={query}
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          leftSection={<IconSearch size={18} />}
          rightSectionWidth={42}
          rightSection={
            query && (
              <CloseButton
                size={42}
                aria-label="Clear search"
                onClick={() => onQueryChange('')}
              />
            )
          }
        />
      </div>
      {shown.length === 0 ? (
        <Empty
          title="No stores match"
          action={
            <Button variant="default" onClick={() => onQueryChange('')}>
              Clear search
            </Button>
          }
        >
          No store name or address contains “{query.trim()}”.
        </Empty>
      ) : (
        <Panel>
          {desktop ? (
            <StoreTable stores={shown} summaries={summaries} />
          ) : (
            <RowList label="Stores">
              {shown.map((store) => (
                <StoreRow
                  key={store.id}
                  store={store}
                  summary={summaries(store.id)}
                />
              ))}
            </RowList>
          )}
        </Panel>
      )}
    </>
  );
}

function StoreName({store}: {store: Store}) {
  return (
    <span className={classes.name}>
      <span className={classes.nameText}>{store.name}</span>
      {store.suspension && <Flag>Suspended</Flag>}
    </span>
  );
}

function isOverdue(summary: SummaryState): boolean {
  return summary.status === 'done' && summary.data.overdueTickets > 0;
}

/** Phones: one linked row per store, with a red edge if any are overdue. */
function StoreRow({store, summary}: {store: Store; summary: SummaryState}) {
  return (
    <RowLink
      to={`/stores/${store.id}`}
      edge={isOverdue(summary) ? 'overdue' : undefined}
    >
      <span className={classes.row}>
        <span className={classes.placard}>
          {summary.status === 'done' && (
            <Placard summary={summary.data} size={34} />
          )}
          {summary.status === 'loading' && <Skeleton width={34} height={34} />}
        </span>
        <StoreName store={store} />
        <span className={classes.right}>
          {summary.status === 'done' && lastInspected(summary.data, true)}
          {summary.status === 'error' && 'Summary not available'}
          {summary.status === 'loading' && <Skeleton width={56} height={10} />}
        </span>
        <span className={classes.meta}>{store.address}</span>
        <span className={classes.right}>
          {summary.status === 'done' && <Findings summary={summary.data} />}
          {summary.status === 'loading' && <Skeleton width={44} height={10} />}
        </span>
      </span>
    </RowLink>
  );
}

/** A row's findings: overdue in red first, then open, then a faint 0 open. */
function Findings({summary}: {summary: StoreSummary}) {
  if (summary.overdueTickets > 0) {
    return (
      <span className={classes.red}>{summary.overdueTickets} overdue</span>
    );
  }
  return summary.openTickets > 0 ? (
    <span className={classes.ink}>{summary.openTickets} open</span>
  ) : (
    <span className={classes.faint}>0 open</span>
  );
}

/** Desktops: a table, each row opening its store. */
function StoreTable({
  stores,
  summaries,
}: {
  stores: Store[];
  summaries: (storeId: number) => SummaryState;
}) {
  return (
    <table className={classes.table} aria-label="Stores">
      <thead>
        <tr>
          <th scope="col" className={classes.gradeCol}>
            Grade
          </th>
          <th scope="col">Store</th>
          <th scope="col" className={classes.num}>
            Open findings
          </th>
          <th scope="col" className={classes.num}>
            Overdue
          </th>
          <th scope="col" className={classes.lastCol}>
            Last inspected
          </th>
        </tr>
      </thead>
      <tbody>
        {stores.map((store) => {
          const summary = summaries(store.id);
          return (
            <tr
              key={store.id}
              data-edge={isOverdue(summary) ? 'overdue' : undefined}
            >
              <td>
                {summary.status === 'done' && (
                  <Placard summary={summary.data} size={28} />
                )}
                {summary.status === 'loading' && (
                  <Skeleton width={28} height={28} />
                )}
              </td>
              <td className={classes.storeCell}>
                {/* The link covers the whole row (see the CSS). */}
                <Link to={`/stores/${store.id}`} className={classes.storeLink}>
                  <StoreName store={store} />
                  <span className={classes.meta}>{store.address}</span>
                </Link>
              </td>
              <SummaryCells summary={summary} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function SummaryCells({summary}: {summary: SummaryState}) {
  if (summary.status === 'loading') {
    return (
      <>
        <td className={classes.num}>
          <Skeleton width={20} height={10} ml="auto" />
        </td>
        <td className={classes.num}>
          <Skeleton width={20} height={10} ml="auto" />
        </td>
        <td>
          <Skeleton width={90} height={10} />
        </td>
      </>
    );
  }
  if (summary.status === 'error') {
    return (
      <td colSpan={3} className={classes.faint}>
        Summary not available
      </td>
    );
  }
  const {openTickets, overdueTickets} = summary.data;
  const last = lastInspected(summary.data);
  return (
    <>
      <td className={classes.num}>
        <span className={openTickets ? undefined : classes.faint}>
          {openTickets}
        </span>
      </td>
      <td className={classes.num}>
        {overdueTickets ? (
          <span className={classes.countBox}>{overdueTickets}</span>
        ) : (
          <span className={classes.faint}>0</span>
        )}
      </td>
      <td>
        <span
          className={
            summary.data.lastCompleted && last !== 'In progress'
              ? undefined
              : classes.faint
          }
        >
          {last}
        </span>
      </td>
    </>
  );
}
