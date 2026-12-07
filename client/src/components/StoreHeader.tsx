import {Button, Skeleton} from '@mantine/core';
import {IconArrowRight, IconClipboardList} from '@tabler/icons-react';
import type {ReactNode} from 'react';
import {Link} from 'react-router';
import {formatDate} from '../lib/format';
import {useApi, type ApiState} from '../lib/useApi';
import {itemsPassed, recordNumber} from '../status';
import type {Store, StoreSummary} from '../types';
import classes from './StoreHeader.module.css';
import {Facts} from './ui/Facts';
import {Flag} from './ui/Flag';
import {GradePlacard} from './ui/GradePlacard';
import {Panel} from './ui/Panel';

/** A link inside the strip's text, with a 42px tall tap area (AC 21.2). */
function StripLink({
  to,
  label,
  children,
}: {
  to: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={classes.stripLink} aria-label={label}>
      {children}
    </Link>
  );
}

/**
 * The latest completed inspection's grade, linked to it (AC 24.6), or "Not
 * graded" when none is completed or every item was N/A.
 */
function GradeFact({summary}: {summary: StoreSummary}) {
  const last = summary.lastCompleted;
  if (!last) return <b>Not graded</b>;
  const record = recordNumber('INS', last.id);
  const name = last.grade ? `Grade ${last.grade.letter}` : 'Not graded';
  return (
    <>
      <b>
        <StripLink
          to={`/inspections/${last.id}`}
          label={`${name}, open inspection ${record}`}
        >
          {name}
        </StripLink>
      </b>
      {last.grade && `, ${itemsPassed(last.grade)}`}
    </>
  );
}

/**
 * Open and overdue findings (AC 20.1), the latest grade (AC 24.6) and the
 * last inspection, linked to it, or "Not inspected yet" (AC 20.2).
 */
function summaryFacts(summary: StoreSummary): ReactNode[] {
  const last = summary.lastInspection;
  return [
    // A store never inspected has only "Not inspected yet" (AC 20.2).
    last && <GradeFact key="grade" summary={summary} />,
    <>
      <b>{summary.openTickets}</b> open
      {summary.overdueTickets > 0 && (
        <>
          ,{' '}
          <span className={classes.red}>{summary.overdueTickets} overdue</span>
        </>
      )}
    </>,
    last ? (
      last.completedAt ? (
        <>
          Last inspected{' '}
          <b>
            <StripLink to={`/inspections/${last.id}`}>
              {formatDate(last.completedAt)}
            </StripLink>
          </b>
        </>
      ) : (
        <>
          <b>In progress</b>, started{' '}
          <b>
            <StripLink to={`/inspections/${last.id}`}>
              {formatDate(last.startedAt)}
            </StripLink>
          </b>
        </>
      )
    ) : (
      <b>Not inspected yet</b>
    ),
  ];
}

/** The inspection under way, if the summary shows one. */
function openInspectionId(summary: ApiState<StoreSummary>): number | null {
  if (summary.status !== 'done') return null;
  const last = summary.data.lastInspection;
  return last && !last.completedAt ? last.id : null;
}

/**
 * An inspector's actions: Start inspection (story 5), and Continue
 * inspection when one is under way. Start stays beside it, as before, since
 * the server lets a second inspection start.
 */
function Actions({
  continueId,
  busy,
  onStart,
}: {
  continueId: number | null;
  busy: boolean;
  onStart: () => void;
}) {
  return (
    <div className={classes.actions}>
      {continueId !== null && (
        <Button
          component={Link}
          to={`/inspections/${continueId}`}
          rightSection={<IconArrowRight size={16} />}
        >
          Continue inspection
        </Button>
      )}
      <Button
        variant={continueId === null ? 'filled' : 'default'}
        leftSection={<IconClipboardList size={16} />}
        loading={busy}
        onClick={onStart}
      >
        Start inspection
      </Button>
    </div>
  );
}

/**
 * The top of a store page: its grade, name, address and any suspension, the
 * inspector's actions, and a strip with the store's standing (story 20).
 * The summary loads on its own, so the rest of the page still shows if it
 * fails, for example "Access denied" (AC 20.3).
 */
export function StoreHeader({
  store,
  suspended,
  inspector,
  busy,
  onStartInspection,
}: {
  store: Store;
  suspended: boolean;
  inspector: boolean;
  busy: boolean;
  onStartInspection: () => void;
}) {
  const summary = useApi<StoreSummary>(`/api/stores/${store.id}/summary`);
  const continueId = openInspectionId(summary);
  return (
    <Panel>
      <div className={classes.island}>
        <div className={classes.placard}>
          {summary.status === 'done' && (
            <GradePlacard
              grade={summary.data.lastCompleted?.grade ?? null}
              size={56}
            />
          )}
          {summary.status === 'loading' && <Skeleton width={56} height={56} />}
        </div>
        <div className={classes.text}>
          <h1 className={classes.name}>{store.name}</h1>
          <p className={classes.address}>{store.address}</p>
          {suspended && <Flag>Suspended</Flag>}
        </div>
        {
          // The server refuses owners too (AC 5.2).
          inspector && (
            <div className={classes.action}>
              <Actions
                continueId={continueId}
                busy={busy}
                onStart={onStartInspection}
              />
            </div>
          )
        }
        <div className={classes.strip}>
          {summary.status === 'loading' && <Skeleton height={12} width="60%" />}
          {summary.status === 'error' && (
            <p role="alert" className={classes.failed}>
              {summary.error.message}
            </p>
          )}
          {summary.status === 'done' && (
            <Facts items={summaryFacts(summary.data)} />
          )}
        </div>
      </div>
    </Panel>
  );
}
