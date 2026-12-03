export type WeekMask = '10' | '01' | '11';

/** The three canonical masks: week A, week B, every week. */
export const WEEK_MASKS = [
  '10',
  '01',
  '11',
] as const satisfies readonly WeekMask[];

/** Do the two masks share at least one week? */
export function masksOverlap(a: WeekMask, b: WeekMask): boolean {
  return (a[0] === '1' && b[0] === '1') || (a[1] === '1' && b[1] === '1');
}

/** The weeks a mask occupies, with every-week split into A and B. */
export function maskWeeks(mask: WeekMask): readonly WeekMask[] {
  return mask === '11' ? ['10', '01'] : [mask];
}
