import { describe, expect, test } from 'bun:test';

import { bulkState, nextState } from './time-off-grid';

describe('timetable time-off grid', () => {
  test('a cell cycles allowed → maybe → forbidden → allowed', () => {
    expect(nextState('allowed')).toBe('maybe');
    expect(nextState('maybe')).toBe('forbidden');
    expect(nextState('forbidden')).toBe('allowed');
  });

  test('a header bulk click promotes the row or column consistently', () => {
    // A mostly-allowed row goes to maybe, a full-maybe row to forbidden and a
    // full-forbidden row back to allowed.
    expect(bulkState(['allowed', 'allowed', 'maybe'])).toBe('maybe');
    expect(bulkState(['maybe', 'maybe', 'maybe'])).toBe('forbidden');
    expect(bulkState(['forbidden', 'forbidden'])).toBe('allowed');
    expect(bulkState([])).toBe('allowed');
  });
});
