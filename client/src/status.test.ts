import {describe, expect, it} from 'vitest';
import {
  CHECKLIST_ANSWER_LABEL,
  itemsPassed,
  recordNumber,
  SEVERITY_LABEL,
  TICKET_STATUS_LABEL,
} from './status';

describe('recordNumber', () => {
  it('pads the ID to four digits', () => {
    expect(recordNumber('T', 7)).toBe('T-0007');
    expect(recordNumber('INS', 12345)).toBe('INS-12345');
  });
});

describe('itemsPassed', () => {
  it('counts passed items out of those counted (AC 24.3)', () => {
    expect(itemsPassed({letter: 'A', passed: 9, counted: 10})).toBe(
      '9 of 10 items passed',
    );
  });
});

describe('labels', () => {
  it('names every ticket status as the AC write them', () => {
    expect(TICKET_STATUS_LABEL).toEqual({
      open: 'Open',
      pending_review: 'Pending review',
      changes_requested: 'Changes requested',
      reinspection_scheduled: 'Re-inspection scheduled',
      resolved: 'Resolved',
      withdrawn: 'Withdrawn',
    });
  });

  it('names every severity and checklist answer', () => {
    expect(SEVERITY_LABEL).toEqual({
      low: 'Low',
      medium: 'Medium',
      high: 'High',
    });
    expect(CHECKLIST_ANSWER_LABEL).toEqual({
      pass: 'Pass',
      fail: 'Fail',
      na: 'N/A',
    });
  });
});
