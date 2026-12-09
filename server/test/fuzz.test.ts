import fc from 'fast-check';
import {describe, it} from 'vitest';
import {gradeInspection} from '../src/lib/grade.js';
import {idParam, nonBlank} from '../src/lib/validate.js';

const RUNS = 10_000; // inputs per component

describe('fuzzing gradeInspection', () => {
  // Rule: whatever valid counts come in, the result is A, B, C, F or no grade.
  it('never throws and always gives A, B, C, F or no grade', () => {
    fc.assert(
      fc.property(
        fc.boolean(), // completed
        fc.integer({min: 0, max: 1000}), // pass
        fc.integer({min: 0, max: 1000}), // fail
        fc.integer({min: 0, max: 1000}), // N/A
        fc.array(fc.constantFrom('low', 'medium', 'high')), // findings
        (completed, pass, fail, na, severities) => {
          const g = gradeInspection({
            completed,
            summary: {pass, fail, na},
            findings: severities.map((severity) => ({severity})),
          });
          return g === null || ['A', 'B', 'C', 'F'].includes(g.letter);
        },
      ),
      {numRuns: RUNS},
    );
  });

  // Rule: a negative count makes no sense, so there should be no grade.
  // Known bug, found by fuzzing, see Sprint 3 report section VII.
  it.fails('refuses negative counts', () => {
    fc.assert(
      fc.property(
        fc.integer({min: -1000, max: -1}),
        fc.integer({min: 0, max: 1000}),
        (fail, pass) => {
          const g = gradeInspection({
            completed: true,
            summary: {pass, fail, na: 0},
            findings: [],
          });
          return g === null;
        },
      ),
      {numRuns: RUNS},
    );
  });
});

describe('fuzzing the request validators', () => {
  // Rule (AC 29.2 / 30.5): a reason with nothing visible in it is refused.
  // Known bug, found by fuzzing, see Sprint 3 report section VII.
  it.fails('nonBlank refuses text with nothing visible in it', () => {
    fc.assert(
      fc.property(fc.string({unit: 'binary'}), (text) => {
        // any Unicode text
        const accepted = nonBlank('Reason').safeParse(text).success;
        const visible = /[^\p{White_Space}\p{Cc}\p{Cf}]/u.test(text);
        return !accepted || visible;
      }),
      {numRuns: RUNS},
    );
  });

  // Rule: an ID in the URL is plain digits like "12", nothing else.
  // Known bug, found by fuzzing, see Sprint 3 report section VII.
  it.fails('idParam only accepts plain digits', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const accepted = idParam.safeParse(text).success;
        return !accepted || /^[1-9][0-9]*$/.test(text);
      }),
      {numRuns: RUNS},
    );
  });
});
