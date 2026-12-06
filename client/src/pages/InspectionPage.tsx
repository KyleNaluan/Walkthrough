import {Anchor, Button} from '@mantine/core';
import {IconPhoto, IconPrinter} from '@tabler/icons-react';
import {useState} from 'react';
import {Link, useParams} from 'react-router';
import {apiGet} from '../api';
import {useAuth} from '../auth/useAuth';
import {Checklist} from '../components/Checklist';
import {CompleteInspection} from '../components/CompleteInspection';
import {CompletionSummary} from '../components/CompletionSummary';
import {FindingForm} from '../components/FindingForm';
import {Photo} from '../components/Photo';
import {ReinspectionList} from '../components/tickets/ReinspectionList';
import {Crumbs} from '../components/ui/Crumbs';
import {Facts} from '../components/ui/Facts';
import {GradePlacard} from '../components/ui/GradePlacard';
import {Notice} from '../components/ui/Notice';
import {Panel} from '../components/ui/Panel';
import {PageTitle} from '../components/ui/PageTitle';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {SeverityLabel, Tag} from '../components/ui/Tag';
import {useApi} from '../lib/useApi';
import {TICKET_STATUS, recordNumber} from '../status';
import type {InspectionDetail, Ticket} from '../types';
import classes from './InspectionPage.module.css';

// The viewer's own time zone, e.g. "Oct 14, 2026, 9:05 AM".
const startedFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

// A deadline is a date with no time, e.g. "Jan 15, 2099"; UTC keeps the day.
const deadlineFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

/**
 * The top of the page: the grade, the store, the inspection's state and
 * grade (AC 24.1, 24.5), and a strip with its inspector and times (AC 5.1).
 */
function InspectionHeader({detail}: {detail: InspectionDetail}) {
  const record = recordNumber('INS', detail.id);
  const inspector = `${detail.inspector.firstName} ${detail.inspector.lastName}`;
  return (
    <Panel>
      <div className={classes.island}>
        <div className={classes.placard}>
          <GradePlacard grade={detail.grade} size={56} />
        </div>
        <div className={classes.text}>
          <p className={classes.record}>{record}</p>
          <h1 className={classes.name}>{detail.store.name}</h1>
          <p className={classes.address}>{detail.store.address}</p>
        </div>
        {/* Story 25: only a completed inspection has a report. */}
        {detail.completedAt && (
          <div className={classes.action}>
            <Button
              component={Link}
              to={`/inspections/${detail.id}/print`}
              variant="default"
              leftSection={<IconPrinter size={18} />}
            >
              Print report
            </Button>
          </div>
        )}
        <div className={classes.strip}>
          <Facts
            items={[
              detail.completedAt ? (
                <Tag tone="neutral">Completed</Tag>
              ) : (
                <Tag tone="info">In progress</Tag>
              ),
              <b>
                {detail.grade ? `Grade ${detail.grade.letter}` : 'Not graded'}
              </b>,
              <>
                Inspector <b>{inspector}</b>
              </>,
              <>
                Started{' '}
                <b>{startedFormat.format(new Date(detail.startedAt))}</b>
                {detail.completedAt && (
                  <>
                    , completed{' '}
                    <b>{startedFormat.format(new Date(detail.completedAt))}</b>
                  </>
                )}
              </>,
            ]}
          />
        </div>
      </div>
    </Panel>
  );
}

function FindingRow({ticket}: {ticket: Ticket}) {
  // The photo link is fetched only when the finding is opened (AC 7.1, 7.2).
  const [open, setOpen] = useState(false);
  return (
    <li className={classes.finding}>
      <div className={classes.findingLine}>
        <SeverityLabel severity={ticket.severity} />
        <span className={classes.description}>{ticket.description}</span>
      </div>
      <div className={classes.findingMeta}>
        <span>{TICKET_STATUS[ticket.status].label}</span>
        <span>Due {deadlineFormat.format(new Date(ticket.deadline))}</span>
        <span className={classes.mono}>{recordNumber('T', ticket.id)}</span>
      </div>
      <Anchor
        component="button"
        type="button"
        fz="sm"
        fw={600}
        className={classes.photoToggle}
        // 42px tall so it is easy to tap (AC 21.2).
        style={{minHeight: 42}}
        onClick={() => setOpen((shown) => !shown)}
      >
        <IconPhoto size={16} aria-hidden />
        {open ? 'Hide photo' : 'Show photo'}
      </Anchor>
      {open && (
        <div className={classes.photo}>
          <Photo
            src={() =>
              apiGet<{url: string}>(`/api/tickets/${ticket.id}/photo`).then(
                (body) => body.url,
              )
            }
            alt={ticket.description}
          />
        </div>
      )}
    </li>
  );
}

/**
 * One inspection: its store, inspector and start time (story 5), its
 * findings (story 6) with their photos (story 7), for inspectors the store's
 * re-inspections due (story 12), its checklist (story 15), once completed
 * its summary (story 16), and its grade (story 24).
 */
export function InspectionPage() {
  const {inspectionId} = useParams();
  // A new page for each inspection, so its findings and form never carry over.
  return <InspectionView key={inspectionId} inspectionId={inspectionId} />;
}

function InspectionView({inspectionId}: {inspectionId?: string}) {
  const {user} = useAuth();
  const inspection = useApi<InspectionDetail>(
    `/api/inspections/${inspectionId}`,
  );
  // Findings recorded on this page, after the ones the inspection came with.
  const [added, setAdded] = useState<Ticket[]>([]);
  // The inspection as completed on this page, with every finding (AC 16.1).
  const [completed, setCompleted] = useState<InspectionDetail | null>(null);
  // Whether a checklist item has a Fail still waiting for its finding.
  const [unsavedFail, setUnsavedFail] = useState(false);
  const detail =
    inspection.status === 'done' ? (completed ?? inspection.data) : null;
  const tickets = detail ? [...detail.tickets, ...added] : [];
  // Once completed, nobody can answer or record a finding (AC 16.3).
  const canChange = user?.role === 'inspector' && !detail?.completedAt;

  return (
    <div data-width="reading">
      <Crumbs
        items={[
          {label: 'Stores', to: '/stores'},
          ...(detail
            ? [{label: detail.store.name, to: `/stores/${detail.storeId}`}]
            : []),
          {label: 'Inspection'},
        ]}
      />
      {inspection.status === 'loading' && (
        <Panel>
          <SkeletonRows rows={2} />
        </Panel>
      )}
      {inspection.status === 'error' && (
        <>
          <PageTitle title="Inspection" />
          <Notice tone="bad" title={inspection.error.message} />
        </>
      )}
      {detail && (
        <>
          <InspectionHeader detail={detail} />
          {detail.summary && (
            <CompletionSummary
              summary={detail.summary}
              grade={detail.grade}
              tickets={tickets}
            />
          )}
          {user?.role === 'inspector' && (
            <ReinspectionList
              storeId={detail.storeId}
              inspectionId={detail.id}
            />
          )}
          {/* Reloaded once completed, so it shows the answers saved since. */}
          <Checklist
            key={detail.completedAt ?? 'open'}
            inspectionId={detail.id}
            tickets={tickets}
            canAnswer={canChange}
            onUnsavedFail={setUnsavedFail}
          />
          <Panel title="Findings" count={tickets.length}>
            {tickets.length === 0 ? (
              <p className={classes.empty}>No findings recorded yet.</p>
            ) : (
              <ul className={classes.findings} aria-label="Findings">
                {tickets.map((ticket) => (
                  <FindingRow key={ticket.id} ticket={ticket} />
                ))}
              </ul>
            )}
          </Panel>
          {/* The server refuses owners too (AC 6.8). */}
          {canChange && (
            <Panel
              title="Record a finding"
              sub="Each finding opens a ticket for the store owner."
            >
              <FindingForm
                inspectionId={detail.id}
                onSaved={(ticket) => setAdded((saved) => [...saved, ticket])}
              />
            </Panel>
          )}
          {canChange && (
            <CompleteInspection
              inspectionId={detail.id}
              unsavedFail={unsavedFail}
              onCompleted={(done) => {
                setCompleted(done);
                setAdded([]);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
