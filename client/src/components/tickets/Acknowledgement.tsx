import {Button} from '@mantine/core';
import {IconEye} from '@tabler/icons-react';
import {useState} from 'react';
import {ApiError, apiPost} from '../../api';
import {isClosed} from '../../lib/closed';
import {formatDate} from '../../lib/format';
import type {TicketDetail} from '../../types';
import {Callout} from '../ui/Callout';
import {Panel} from '../ui/Panel';
import {Tag} from '../ui/Tag';
import classes from './TicketPanel.module.css';

/**
 * Whether the owner has seen the finding, as an item in the list of labels
 * next to the status (AC 26.4). Inspectors see both states; owners see it
 * once they have acknowledged, and a closed ticket shows only "Acknowledged".
 */
export function AcknowledgementItem({
  ticket,
  forInspector,
}: {
  ticket: TicketDetail;
  forInspector: boolean;
}) {
  if (ticket.acknowledgement) {
    return (
      <li>
        <Tag tone="pass">Acknowledged</Tag>
      </li>
    );
  }
  if (!forInspector || isClosed(ticket.status)) return null;
  return (
    <li>
      <Tag tone="neutral">Not acknowledged yet</Tag>
    </li>
  );
}

/**
 * The owner's "I've seen this" for a finding at their store (story 26). It
 * shows only until they acknowledge; the server refuses a second one with
 * "Already acknowledged" (AC 26.2).
 */
export function AcknowledgeFinding({
  ticket,
  onChange,
}: {
  ticket: TicketDetail;
  onChange: (ticket: TicketDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ticket.acknowledgement || isClosed(ticket.status)) return null;

  async function acknowledge() {
    setBusy(true);
    setError(null);
    try {
      onChange(
        await apiPost<TicketDetail>(
          `/api/tickets/${ticket.id}/acknowledge`,
          {},
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  // A plain panel, not an alert: this is a prompt, and an alert would
  // announce itself as an error to screen readers.
  return (
    <Panel>
      <div className={classes.notice} data-tone="ask">
        <IconEye size={20} aria-hidden />
        <div className={classes.noticeBody}>
          <p className={classes.lead}>Have you seen this finding?</p>
          <p className={classes.text}>
            Let the inspector know you have seen it. The deadline is{' '}
            {formatDate(ticket.deadline)}.
          </p>
          <div className={classes.actions}>
            <Button onClick={() => void acknowledge()} loading={busy}>
              Acknowledge finding
            </Button>
          </div>
          {error && <Callout tone="bad">{error}</Callout>}
        </div>
      </div>
    </Panel>
  );
}
