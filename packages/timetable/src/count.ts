/**
 * Count-per-week syntax (aSc §12.3).
 *
 * `3` → three singles, `2*` → one double, `221` → 2, 2, 1, `=21` → twenty-one
 * singles (any digit string with a 0 or 9, value 1–30, is also a single count).
 */

const MAX_BLOCK = 8;
const MAX_ENTRIES = 12;
const MAX_SUM = 50;

const invalid = (input: string): never => {
  throw new Error(`Invalid count: "${input}"`);
};

function singles(count: number, input: string): number[] {
  if (count < 1 || count > MAX_SUM) {
    invalid(input);
  }
  return Array.from({ length: count }, () => 1);
}

function validate(blocks: readonly number[], input: string): number[] {
  if (blocks.length === 0 || blocks.length > MAX_ENTRIES) {
    invalid(input);
  }
  let sum = 0;
  for (const block of blocks) {
    if (!Number.isInteger(block) || block < 1 || block > MAX_BLOCK) {
      invalid(input);
    }
    sum += block;
  }
  if (sum > MAX_SUM) {
    invalid(input);
  }
  return [...blocks];
}

export function parseCount(input: string): number[] {
  const value = input.trim();
  if (!value) {
    invalid(input);
  }

  const explicit = /^=(\d+)$/.exec(value);
  if (explicit) {
    const amount = explicit[1];
    if (amount === undefined) {
      return invalid(input);
    }
    return singles(Number.parseInt(amount, 10), input);
  }

  if (/^\d+$/.test(value)) {
    const isSinglesNumber = /[09]/.test(value);
    if (isSinglesNumber) {
      const count = Number.parseInt(value, 10);
      if (count < 1 || count > 30) {
        invalid(input);
      }
      return singles(count, input);
    }
    if (value.length === 1) {
      const digit = Number.parseInt(value, 10);
      if (digit < 1 || digit > 8) {
        invalid(input);
      }
      return singles(digit, input);
    }
    const blocks = [...value].map((digit) => Number.parseInt(digit, 10));
    return validate(blocks, input);
  }

  const singleBlock = /^([2-8])\*$/.exec(value);
  if (singleBlock) {
    const amount = singleBlock[1];
    if (amount === undefined) {
      return invalid(input);
    }
    return validate([Number.parseInt(amount, 10)], input);
  }

  return invalid(input);
}

export function formatCount(blocks: readonly number[]): string {
  if (blocks.length === 0) {
    throw new Error('Cannot format an empty count');
  }
  if (blocks.every((block) => block === 1)) {
    const count = blocks.length;
    return count <= MAX_BLOCK ? String(count) : `=${count}`;
  }
  if (blocks.length === 1) {
    return `${blocks[0]}*`;
  }
  return blocks.join('');
}
