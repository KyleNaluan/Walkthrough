import {itemsPassed, recordNumber} from '../status';
import type {ChecklistSummary, Grade, Ticket} from '../types';
import classes from './CompletionSummary.module.css';
import {Facts} from './ui/Facts';
import {Panel} from './ui/Panel';
import {SeverityLabel} from './ui/Tag';

const COUNTS = [
  {answer: 'pass', label: 'Passed'},
  {answer: 'fail', label: 'Failed'},
  {answer: 'na', label: 'N/A'},
] as const;

/**
 * A completed inspection's grade (AC 24.1), its passed, failed and N/A items
 * and its findings (AC 16.1).
 */
export function CompletionSummary({
  summary,
  grade,
  tickets,
}: {
  summary: ChecklistSummary;
  grade: Grade | null;
  tickets: Ticket[];
}) {
  return (
    <Panel title="Summary">
      <div className={classes.grade}>
        <Facts
          items={[
            <b>{grade ? `Grade ${grade.letter}` : 'Not graded'}</b>,
            grade && itemsPassed(grade),
          ]}
        />
      </div>
      <div className={classes.counts}>
        {COUNTS.map(({answer, label}) => (
          <div key={answer} className={classes.count} data-answer={answer}>
            <span className={classes.number}>{summary[answer]}</span>
            <span className={classes.label}>{label}</span>
          </div>
        ))}
      </div>
      {tickets.length === 0 ? (
        <p className={classes.none}>No findings</p>
      ) : (
        <ul className={classes.findings} aria-label="Findings in this summary">
          {tickets.map((ticket) => (
            <li key={ticket.id} className={classes.finding}>
              <SeverityLabel severity={ticket.severity} />
              <span className={classes.description}>{ticket.description}</span>
              <span className={classes.record}>
                {recordNumber('T', ticket.id)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
