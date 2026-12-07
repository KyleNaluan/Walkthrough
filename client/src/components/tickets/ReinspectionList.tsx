import {Button} from '@mantine/core';
import {IconCheck, IconX} from '@tabler/icons-react';
import {useState} from 'react';
import {Link} from 'react-router';
import {ApiError, apiPost} from '../../api';
import {formatShortDate} from '../../lib/format';
import {useApi} from '../../lib/useApi';
import {TICKET_STATUS_LABEL, recordNumber} from '../../status';
import type {TicketDetail, TicketSummary} from '../../types';
import {Callout} from '../ui/Callout';
import {Panel} from '../ui/Panel';
import {SeverityLabel} from '../ui/Tag';
import classes from './ReinspectionList.module.css';

type Outcome = 'passed' | 'failed';

function ReinspectionRow({
  ticket,
  inspectionId,
}: {
  ticket: TicketSummary;
  inspectionId: number;
}) {
  const [status, setStatus] = useState(ticket.status);
  const [busy, setBusy] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function record(outcome: Outcome) {
    setBusy(outcome);
    setError(null);
    try {
      const saved = await apiPost<TicketDetail>(
        `/api/tickets/${ticket.id}/reinspection`,
        {reinspectionId: ticket.reinspectionId, inspectionId, outcome},
      );
      setStatus(saved.status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
    }
    setBusy(null);
  }

  const number = recordNumber('T', ticket.id);
  return (
    <li className={classes.item}>
      <div className={classes.row} role="group" aria-label={number}>
        <div className={classes.text}>
          <div className={classes.line}>
            <SeverityLabel severity={ticket.severity} />
            <span className={classes.description}>{ticket.description}</span>
          </div>
          <div className={classes.meta}>
            <span>{TICKET_STATUS_LABEL[status]}</span>
            {ticket.reinspectionScheduledFor && (
              <span>
                Due {formatShortDate(ticket.reinspectionScheduledFor)}
              </span>
            )}
            <Link to={`/tickets/${ticket.id}`} className={classes.record}>
              {number}
            </Link>
          </div>
        </div>
        {status === 'reinspection_scheduled' && (
          <div className={classes.buttons}>
            <Button
              color="green"
              leftSection={<IconCheck size={18} />}
              loading={busy === 'passed'}
              disabled={busy !== null}
              onClick={() => void record('passed')}
            >
              Passed
            </Button>
            <Button
              color="red"
              variant="outline"
              leftSection={<IconX size={18} />}
              loading={busy === 'failed'}
              disabled={busy !== null}
              onClick={() => void record('failed')}
            >
              Failed
            </Button>
          </div>
        )}
        {error && (
          <div className={classes.error}>
            <Callout tone="bad">{error}</Callout>
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * The store's tickets with a re-inspection scheduled, for the inspector to
 * record as passed or failed on this inspection (story 12). Shows nothing
 * until some are due.
 */
export function ReinspectionList({
  storeId,
  inspectionId,
}: {
  storeId: number;
  inspectionId: number;
}) {
  const due = useApi<TicketSummary[]>(
    '/api/tickets?status=reinspection_scheduled',
  );
  const tickets =
    due.status === 'done'
      ? due.data.filter((ticket) => ticket.store.id === storeId)
      : [];
  if (tickets.length === 0) return null;
  return (
    <Panel
      title="Re-inspections due"
      count={tickets.length}
      sub="Record each result on this inspection."
    >
      <ul className={classes.list} aria-label="Re-inspections due">
        {tickets.map((ticket) => (
          <ReinspectionRow
            key={ticket.id}
            ticket={ticket}
            inspectionId={inspectionId}
          />
        ))}
      </ul>
    </Panel>
  );
}
