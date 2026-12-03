export type WeekMask = '10' | '01' | '11';

/** The three canonical masks: week A, week B, every week. */
export const WEEK_MASKS = [
  '10',
  '01',
  '11',
] as const satisfies readonly WeekMask[];
