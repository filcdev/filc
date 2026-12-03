import { describe, expect, test } from 'bun:test';

import { formatCount, parseCount } from '../src/count';

const cases: [string, number[]][] = [
  ['=21', Array(21).fill(1)],
  ['20', Array(20).fill(1)],
  ['3', [1, 1, 1]],
  ['8', Array(8).fill(1)],
  ['2*', [2]],
  ['8*', [8]],
  ['22', [2, 2]],
  ['221', [2, 2, 1]],
  ['322', [3, 2, 2]],
  ['111111111111', Array(12).fill(1)],
  ['222222222222', Array(12).fill(2)],
];

describe('parseCount', () => {
  for (const [input, expected] of cases) {
    test(`${input} parses`, () => {
      expect(parseCount(input)).toEqual(expected);
    });
  }

  test('trims whitespace', () => {
    expect(parseCount(' 221 ')).toEqual([2, 2, 1]);
  });

  for (const input of [
    '',
    ' ',
    '0',
    '=0',
    '1*',
    '9*',
    '12345678901',
    'abc',
    '2x',
    '=',
    '1111111111111',
    '555555555555',
  ]) {
    test(`"${input}" throws`, () => {
      expect(() => parseCount(input)).toThrow();
    });
  }
});

describe('formatCount', () => {
  for (const [input, blocks] of cases) {
    test(`${input} round-trips`, () => {
      expect(parseCount(formatCount(parseCount(input)))).toEqual(blocks);
    });
  }

  test('formats singles and blocks', () => {
    expect(formatCount([1, 1, 1])).toBe('3');
    expect(formatCount(Array(21).fill(1))).toBe('=21');
    expect(formatCount([2])).toBe('2*');
    expect(formatCount([2, 2, 1])).toBe('221');
  });

  test('formats singles as n up to 8, otherwise =n, for 1..30', () => {
    for (let count = 1; count <= 30; count += 1) {
      const blocks = Array<number>(count).fill(1);
      const formatted = count <= 8 ? String(count) : `=${count}`;
      expect(formatCount(blocks)).toBe(formatted);
      expect(parseCount(formatted)).toEqual(blocks);
    }
  });

  test('round-trips every valid all-singles length', () => {
    for (let count = 1; count <= 50; count += 1) {
      const blocks = Array<number>(count).fill(1);
      expect(parseCount(formatCount(blocks))).toEqual(blocks);
    }
  });

  test('rejects an empty count', () => {
    expect(() => formatCount([])).toThrow();
  });
});
