import {describe, expect, it} from 'vitest';
import type {Severity} from '../src/db/types.js';
import {gradeInspection} from '../src/lib/grade.js';

/** A completed inspection with these counts and findings of these severities. */
function grade(
  pass: number,
  fail: number,
  na = 0,
  severities: Severity[] = [],
) {
  return gradeInspection({
    completed: true,
    summary: {pass, fail, na},
    findings: severities.map((severity) => ({severity})),
  });
}

describe('gradeInspection (story 24)', () => {
  it('grades 9 Pass and 1 Fail as A with 9 of 10 passed (AC 24.1)', () => {
    expect(grade(9, 1)).toEqual({letter: 'A', passed: 9, counted: 10});
  });

  it.each([
    [90, 100, 'A'],
    [89, 100, 'B'],
    [899, 1000, 'B'],
    [80, 100, 'B'],
    [79, 100, 'C'],
    [799, 1000, 'C'],
    [70, 100, 'C'],
    [69, 100, 'F'],
    [699, 1000, 'F'],
    [0, 10, 'F'],
  ] as const)(
    'grades %i of %i passed as %s (AC 24.2)',
    (pass, counted, letter) => {
      expect(grade(pass, counted - pass)?.letter).toBe(letter);
    },
  );

  it('leaves N/A out of the count (AC 24.3)', () => {
    expect(grade(8, 0, 2)).toEqual({letter: 'A', passed: 8, counted: 8});
  });

  it.each([
    ['A', 10, 'C'],
    ['B', 8, 'C'],
    ['C', 7, 'C'],
    ['F', 6, 'F'],
  ] as const)(
    'caps %s at C when there is a High finding (AC 24.4)',
    (_uncapped, pass, letter) => {
      expect(grade(pass, 10 - pass, 0, ['high'])?.letter).toBe(letter);
    },
  );

  it('does not cap for Low or Medium findings (AC 24.4)', () => {
    expect(grade(10, 0, 0, ['low', 'medium'])?.letter).toBe('A');
  });

  it('is not graded while in progress (AC 24.5)', () => {
    expect(
      gradeInspection({
        completed: false,
        summary: {pass: 10, fail: 0, na: 0},
        findings: [],
      }),
    ).toBeNull();
  });

  it('is not graded when every item is N/A (AC 24.5)', () => {
    expect(grade(0, 0, 10)).toBeNull();
  });
});
