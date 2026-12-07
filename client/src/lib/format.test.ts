import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {formatShortDate} from './format';

describe('formatShortDate', () => {
  beforeEach(() => {
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2026-12-05T12:00:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('leaves out the year for a date this year', () => {
    expect(formatShortDate('2026-10-14T15:00:00')).toBe('Oct 14');
  });

  it('keeps the year for a date in another year', () => {
    expect(formatShortDate('2025-10-14T15:00:00')).toBe('Oct 14, 2025');
  });
});
