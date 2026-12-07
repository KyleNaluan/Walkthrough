import type {ReactNode} from 'react';
import {CHECKLIST_ANSWER_LABEL, SEVERITY_LABEL} from '../../status';
import type {ChecklistAnswer, Severity} from '../../types';
import classes from './Tag.module.css';

export type TagTone =
  | Severity
  | 'pass'
  | 'fail'
  | 'neutral'
  /** Navy, for a state that needs attention but is not a problem. */
  | 'info';

/** A small square label, such as a severity or an answer. */
export function Tag({tone, children}: {tone: TagTone; children: ReactNode}) {
  return (
    <span className={classes.tag} data-tone={tone}>
      {children}
    </span>
  );
}

/** A finding's severity: High, Medium or Low. */
export function SeverityLabel({severity}: {severity: Severity}) {
  return <Tag tone={severity}>{SEVERITY_LABEL[severity]}</Tag>;
}

const ANSWER_TONE: Record<ChecklistAnswer, TagTone> = {
  pass: 'pass',
  fail: 'fail',
  na: 'neutral',
};

/** A checklist answer: Pass, Fail, N/A, or Not answered. */
export function AnswerLabel({answer}: {answer: ChecklistAnswer | null}) {
  if (!answer) return <Tag tone="neutral">Not answered</Tag>;
  return <Tag tone={ANSWER_TONE[answer]}>{CHECKLIST_ANSWER_LABEL[answer]}</Tag>;
}
