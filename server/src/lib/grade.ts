import type {ChecklistSummary, Severity} from '../db/types.js';

/** A completed inspection's letter and how many counted items passed. */
export interface Grade {
  letter: 'A' | 'B' | 'C' | 'F';
  passed: number;
  /** Passed and failed items; N/A is not counted (AC 24.3). */
  counted: number;
}

/**
 * Grades an inspection (story 24): A from 90%, B from 80%, C from 70%, F
 * below, and a High finding caps it at C (AC 24.4). Null while in progress
 * or when every item is N/A (AC 24.5).
 */
export function gradeInspection({
  completed,
  summary,
  findings,
}: {
  completed: boolean;
  summary: ChecklistSummary;
  findings: {severity: Severity}[];
}): Grade | null {
  const passed = summary.pass;
  const counted = summary.pass + summary.fail;
  if (!completed || counted === 0) return null;
  // Whole numbers, so exactly 90% is A and 89.9% is B (AC 24.2).
  let letter: Grade['letter'] =
    passed * 10 >= counted * 9
      ? 'A'
      : passed * 10 >= counted * 8
        ? 'B'
        : passed * 10 >= counted * 7
          ? 'C'
          : 'F';
  const high = findings.some((finding) => finding.severity === 'high');
  if (high && (letter === 'A' || letter === 'B')) letter = 'C';
  return {letter, passed, counted};
}
