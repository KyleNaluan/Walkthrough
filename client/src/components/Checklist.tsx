import {NativeSelect} from '@mantine/core';
import {IconCheck, IconMinus, IconX} from '@tabler/icons-react';
import {useCallback, useEffect, useId, useState} from 'react';
import {ApiError, apiPut} from '../api';
import {useApi} from '../lib/useApi';
import {CHECKLIST_ANSWER_LABEL, recordNumber} from '../status';
import type {ChecklistAnswer, ChecklistEntry, Ticket} from '../types';
import classes from './Checklist.module.css';
import {Panel} from './ui/Panel';
import {SkeletonRows} from './ui/SkeletonRows';
import {AnswerLabel} from './ui/Tag';

const FINDING_REQUIRED = 'Record a finding for a failed item';

const ANSWERS = [
  {value: 'pass', Icon: IconCheck},
  {value: 'fail', Icon: IconX},
  {value: 'na', Icon: IconMinus},
] as const;

/**
 * How many items are answered, as a line of text and a bar with one segment
 * per item, coloured by its answer.
 */
function Progress({answers}: {answers: (ChecklistAnswer | null)[]}) {
  const done = answers.filter(Boolean).length;
  return (
    <div className={classes.progress}>
      <p className={classes.progressLine}>
        <span>
          <b>
            {done} of {answers.length}
          </b>{' '}
          answered
        </span>
        <span className={classes.dim}>{answers.length - done} to go</span>
      </p>
      <div
        className={classes.bar}
        style={{gridTemplateColumns: `repeat(${answers.length}, 1fr)`}}
        aria-hidden
      >
        {answers.map((answer, i) => (
          <span key={i} data-answer={answer ?? undefined} />
        ))}
      </div>
    </div>
  );
}

/** An item and its answer, with nothing to change (AC 15.5). */
function ChecklistResult({
  entry,
  number,
}: {
  entry: ChecklistEntry;
  number: number;
}) {
  return (
    <li
      className={classes.result}
      role="group"
      aria-label={entry.text}
      data-fail={entry.answer === 'fail' || undefined}
    >
      <span className={classes.number}>{number}</span>
      <span className={classes.text}>{entry.text}</span>
      <span className={classes.outcome}>
        <AnswerLabel answer={entry.answer} />
        {entry.ticketId != null && (
          <span className={classes.record}>
            {recordNumber('T', entry.ticketId)}
          </span>
        )}
      </span>
    </li>
  );
}

function ChecklistRow({
  entry,
  number,
  inspectionId,
  tickets,
  onSaved,
  onUnsavedFail,
}: {
  entry: ChecklistEntry;
  number: number;
  inspectionId: number;
  tickets: Ticket[];
  onSaved: (itemId: number, answer: ChecklistAnswer | null) => void;
  onUnsavedFail: (itemId: number, unsaved: boolean) => void;
}) {
  const questionId = useId();
  const [saved, setSaved] = useState(entry);
  // What the control shows: the saved answer, or a Fail waiting for its
  // finding.
  const [choice, setChoice] = useState(entry.answer);
  // The answer being sent; the row is locked until the server replies.
  const [sending, setSending] = useState<{
    answer: ChecklistAnswer;
    ticketId: number | null;
  } | null>(null);
  const busy = sending !== null;
  const [error, setError] = useState<string | null>(null);
  const unsavedFail = choice === 'fail' && saved.answer !== 'fail';
  useEffect(() => {
    onUnsavedFail(entry.id, unsavedFail);
    return () => onUnsavedFail(entry.id, false);
  }, [entry.id, unsavedFail, onUnsavedFail]);

  async function save(answer: ChecklistAnswer, ticketId: number | null) {
    setSending({answer, ticketId});
    setError(null);
    try {
      const result = await apiPut<ChecklistEntry>(
        `/api/inspections/${inspectionId}/checklist/${entry.id}`,
        {answer, ticketId},
      );
      setSaved(result);
      setChoice(result.answer);
      onSaved(entry.id, result.answer);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
      setChoice(saved.answer);
    }
    setSending(null);
  }

  function pick(answer: ChecklistAnswer) {
    setChoice(answer);
    setError(null);
    // A Fail is sent once its finding is chosen (AC 15.2).
    if (answer !== 'fail') void save(answer, null);
  }

  const shown = sending ?? saved;
  const findingId = shown.answer === 'fail' ? String(shown.ticketId) : '';
  return (
    <li
      className={classes.item}
      role="group"
      aria-label={entry.text}
      data-fail={choice === 'fail' || undefined}
    >
      <p className={classes.question}>
        <span className={classes.number}>{number}</span>
        <span id={questionId}>{entry.text}</span>
      </p>
      <div
        className={classes.answers}
        role="radiogroup"
        aria-labelledby={questionId}
      >
        {ANSWERS.map(({value, Icon}) => (
          <label
            key={value}
            className={classes.answer}
            data-answer={value}
            data-checked={choice === value || undefined}
            data-disabled={busy || undefined}
          >
            <input
              type="radio"
              name={questionId}
              value={value}
              checked={choice === value}
              disabled={busy}
              onChange={() => pick(value)}
              className={classes.radio}
            />
            <Icon size={18} stroke={2.25} aria-hidden />
            {CHECKLIST_ANSWER_LABEL[value]}
          </label>
        ))}
      </div>
      {choice === 'fail' && (
        <div className={classes.failFields}>
          <NativeSelect
            label="Finding for this item"
            description={
              tickets.length === 0
                ? 'Record the finding below, then choose it here.'
                : undefined
            }
            data={[
              {value: '', label: 'Choose a finding'},
              ...tickets.map((ticket) => ({
                value: String(ticket.id),
                label: `${recordNumber('T', ticket.id)} ${ticket.description}`,
              })),
            ]}
            value={findingId}
            error={findingId ? undefined : FINDING_REQUIRED}
            disabled={busy}
            onChange={(event) => {
              const id = event.currentTarget.value;
              if (id) void save('fail', Number(id));
            }}
          />
        </div>
      )}
      {error && (
        <p role="alert" className={classes.error}>
          {error}
        </p>
      )}
    </li>
  );
}

/**
 * An inspection's standard checklist (story 15). Inspectors answer each item
 * Pass, Fail or N/A, and a Fail names one of `tickets`, this inspection's
 * findings. Store owners see the answers only. `onUnsavedFail` hears whether
 * any Fail still waits for its finding.
 */
export function Checklist({
  inspectionId,
  tickets,
  canAnswer,
  onUnsavedFail,
}: {
  inspectionId: number;
  tickets: Ticket[];
  canAnswer: boolean;
  onUnsavedFail: (unsaved: boolean) => void;
}) {
  const checklist = useApi<ChecklistEntry[]>(
    `/api/inspections/${inspectionId}/checklist`,
  );
  // Answers saved on this page, by item, for the progress bar.
  const [answered, setAnswered] = useState<
    Readonly<Record<number, ChecklistAnswer | null>>
  >({});
  const markSaved = useCallback(
    (itemId: number, answer: ChecklistAnswer | null) =>
      setAnswered((answers) => ({...answers, [itemId]: answer})),
    [],
  );
  // The items with a Fail chosen and not saved yet, waiting for its finding.
  const [unsaved, setUnsaved] = useState<ReadonlySet<number>>(new Set());
  const markUnsaved = useCallback((itemId: number, waiting: boolean) => {
    setUnsaved((ids) => {
      if (ids.has(itemId) === waiting) return ids;
      const next = new Set(ids);
      if (waiting) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }, []);
  const anyUnsaved = unsaved.size > 0;
  useEffect(() => onUnsavedFail(anyUnsaved), [anyUnsaved, onUnsavedFail]);
  const entries = checklist.status === 'done' ? checklist.data : null;
  return (
    <Panel title="Checklist" count={entries?.length}>
      {checklist.status === 'loading' && <SkeletonRows />}
      {checklist.status === 'error' && (
        <p role="alert" className={classes.failed}>
          {checklist.error.message}
        </p>
      )}
      {entries && canAnswer && entries.length > 0 && (
        <Progress
          answers={entries.map((entry) =>
            entry.id in answered ? answered[entry.id] : entry.answer,
          )}
        />
      )}
      {entries && entries.length > 0 && (
        <ol className={classes.list}>
          {entries.map((entry, i) =>
            canAnswer ? (
              <ChecklistRow
                key={entry.id}
                entry={entry}
                number={i + 1}
                inspectionId={inspectionId}
                tickets={tickets}
                onSaved={markSaved}
                onUnsavedFail={markUnsaved}
              />
            ) : (
              <ChecklistResult key={entry.id} entry={entry} number={i + 1} />
            ),
          )}
        </ol>
      )}
    </Panel>
  );
}
