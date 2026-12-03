import { describe, expect, test } from 'bun:test';

import { masksOverlap, maskWeeks } from '../src/weeks';

describe('masksOverlap', () => {
  test('matches the overlap table', () => {
    expect(masksOverlap('10', '10')).toBe(true);
    expect(masksOverlap('10', '01')).toBe(false);
    expect(masksOverlap('10', '11')).toBe(true);
    expect(masksOverlap('01', '01')).toBe(true);
    expect(masksOverlap('01', '11')).toBe(true);
    expect(masksOverlap('11', '11')).toBe(true);
  });
});

describe('maskWeeks', () => {
  test('splits every-week into A and B', () => {
    expect(maskWeeks('11')).toEqual(['10', '01']);
    expect(maskWeeks('10')).toEqual(['10']);
    expect(maskWeeks('01')).toEqual(['01']);
  });
});
