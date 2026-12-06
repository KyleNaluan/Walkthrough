import {Button, Group, Radio, Textarea} from '@mantine/core';
import {DateInput} from '@mantine/dates';
import {useForm} from '@mantine/form';
import {IconArchive, IconPencil, IconTrash} from '@tabler/icons-react';
import {useState} from 'react';
import {ApiError, apiPost, apiPut} from '../../api';
import {isClosed} from '../../lib/closed';
import {formatDateTime} from '../../lib/format';
import {parseDate, today} from '../../lib/today';
import {SEVERITY_LABEL} from '../../status';
import type {Severity, TicketDetail} from '../../types';
import {Callout} from '../ui/Callout';
import {Panel} from '../ui/Panel';
import classes from './TicketPanel.module.css';

const DESCRIPTION_REQUIRED = 'Description is required';
const DEADLINE_REQUIRED = 'Deadline is required';
const IN_PAST = 'Deadline cannot be in the past';
const REASON_REQUIRED = 'A reason is required to withdraw a finding';

function ErrorLine({message}: {message: string | null}) {
  if (!message) return null;
  return <Callout tone="bad">{message}</Callout>;
}

/** Applies a refusal: field messages on their fields, anything else above. */
function showError(
  err: unknown,
  setFieldErrors: (fields: Record<string, string>) => void,
  setError: (message: string) => void,
) {
  if (err instanceof ApiError && err.fields) setFieldErrors(err.fields);
  else setError(err instanceof ApiError ? err.message : 'Could not save');
}

/**
 * The finding's description, severity and deadline, changed by an inspector
 * before the owner sends a fix (AC 30.1). An unchanged overdue deadline may
 * stay as it is; a new one can't be in the past.
 */
function EditFindingForm({
  ticket,
  onSaved,
  onCancel,
}: {
  ticket: TicketDetail;
  onSaved: (ticket: TicketDetail) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<{
    description: string;
    severity: Severity;
    deadline: string | null;
  }>({
    initialValues: {
      description: ticket.description,
      severity: ticket.severity,
      deadline: ticket.deadline,
    },
    validate: {
      description: (value) =>
        value.trim() === '' ? DESCRIPTION_REQUIRED : null,
      deadline: (value) => {
        if (!value) return DEADLINE_REQUIRED;
        return value !== ticket.deadline && value < today() ? IN_PAST : null;
      },
    },
    onValuesChange: () => setError(null),
  });

  async function save(values: typeof form.values) {
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await apiPut<TicketDetail>(`/api/tickets/${ticket.id}`, {
          description: values.description.trim(),
          severity: values.severity,
          deadline: values.deadline,
        }),
      );
    } catch (err) {
      showError(err, form.setErrors, setError);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={form.onSubmit(save)} noValidate>
      <div className={classes.body}>
        <Textarea
          label="Description"
          withAsterisk
          autosize
          minRows={2}
          disabled={busy}
          {...form.getInputProps('description')}
        />
        <Radio.Group
          label="Severity"
          withAsterisk
          {...form.getInputProps('severity')}
        >
          <Group mt={4}>
            {Object.entries(SEVERITY_LABEL).map(([value, label]) => (
              <Radio key={value} value={value} label={label} disabled={busy} />
            ))}
          </Group>
        </Radio.Group>
        <DateInput
          label="Deadline"
          valueFormat="YYYY-MM-DD"
          placeholder="YYYY-MM-DD"
          dateParser={parseDate}
          withAsterisk
          disabled={busy}
          {...form.getInputProps('deadline')}
        />
        <ErrorLine message={error} />
        <div className={classes.pair}>
          <Button type="submit" loading={busy}>
            Save changes
          </Button>
          <Button variant="default" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Withdrawing needs a reason, which goes in the timeline (AC 30.3). */
function WithdrawFindingForm({
  ticket,
  onSaved,
  onCancel,
}: {
  ticket: TicketDetail;
  onSaved: (ticket: TicketDetail) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    initialValues: {reason: ''},
    validate: {
      reason: (value) => (value.trim() === '' ? REASON_REQUIRED : null),
    },
    onValuesChange: () => setError(null),
  });

  async function withdraw({reason}: typeof form.values) {
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await apiPost<TicketDetail>(`/api/tickets/${ticket.id}/withdraw`, {
          reason: reason.trim(),
        }),
      );
    } catch (err) {
      showError(err, form.setErrors, setError);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={form.onSubmit(withdraw)} noValidate>
      <div className={classes.body}>
        <p className={classes.text}>
          A withdrawn finding is closed. It no longer counts as open or overdue,
          and the owner sees the reason.
        </p>
        <Textarea
          label="Reason"
          description="Why this finding should not stand."
          withAsterisk
          autosize
          minRows={2}
          disabled={busy}
          {...form.getInputProps('reason')}
        />
        <ErrorLine message={error} />
        <div className={classes.pair}>
          <Button
            type="submit"
            color="red"
            leftSection={<IconTrash size={18} />}
            loading={busy}
          >
            Withdraw finding
          </Button>
          <Button variant="default" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}

/**
 * An inspector's changes to a finding (story 30): edit it until the owner
 * sends a fix, or withdraw it with a reason. Store owners never see this,
 * and the server refuses them too (AC 30.4).
 */
export function ManageFinding({
  ticket,
  onChange,
}: {
  ticket: TicketDetail;
  onChange: (ticket: TicketDetail) => void;
}) {
  const [mode, setMode] = useState<'idle' | 'edit' | 'withdraw'>('idle');
  if (isClosed(ticket.status)) return null;
  const responded = ticket.fixes.length > 0;
  const done = (updated: TicketDetail) => {
    setMode('idle');
    onChange(updated);
  };

  return (
    <Panel title="Change this finding">
      {mode === 'edit' && (
        <EditFindingForm
          ticket={ticket}
          onSaved={done}
          onCancel={() => setMode('idle')}
        />
      )}
      {mode === 'withdraw' && (
        <WithdrawFindingForm
          ticket={ticket}
          onSaved={done}
          onCancel={() => setMode('idle')}
        />
      )}
      {mode === 'idle' && (
        <div className={classes.body}>
          {responded && (
            <p className={classes.text}>
              The owner has already responded, so the finding can no longer be
              edited.
            </p>
          )}
          <div className={classes.actions}>
            {!responded && (
              <Button
                variant="default"
                leftSection={<IconPencil size={18} />}
                onClick={() => setMode('edit')}
              >
                Edit finding
              </Button>
            )}
            <Button
              variant="outline"
              color="red"
              leftSection={<IconTrash size={18} />}
              onClick={() => setMode('withdraw')}
            >
              Withdraw finding
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

/** Shown at the top of a withdrawn finding, for everyone (AC 30.3). */
export function WithdrawnNotice({ticket}: {ticket: TicketDetail}) {
  const {withdrawal} = ticket;
  if (ticket.status !== 'withdrawn' || !withdrawal) return null;
  return (
    <Panel>
      <div className={classes.notice}>
        <IconArchive size={20} aria-hidden />
        <div>
          <div className={classes.noticeHead}>
            <p className={classes.lead}>
              Withdrawn by {withdrawal.inspectorName}
            </p>
            <span className={classes.when}>
              {formatDateTime(withdrawal.withdrawnAt)}
            </span>
          </div>
          <p className={classes.quote}>{withdrawal.reason}</p>
          <p className={classes.closed}>
            This finding is closed. Nothing more is needed.
          </p>
        </div>
      </div>
    </Panel>
  );
}

/** "Edited by … · time", under the finding's details (AC 30.1). */
export function EditedNote({ticket}: {ticket: TicketDetail}) {
  if (!ticket.edit) return null;
  return (
    <p className={classes.text}>
      Edited by {ticket.edit.inspectorName} ·{' '}
      {formatDateTime(ticket.edit.editedAt)}
    </p>
  );
}
