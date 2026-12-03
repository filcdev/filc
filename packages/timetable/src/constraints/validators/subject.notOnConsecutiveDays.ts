import type { Validator } from '../types';
import { validateSpread } from './subject.spreadOverWeek';

/** Reads better in the relations list than spreadOverWeek { minDayGap: 2 }. */
export const validate: Validator = (ctx, row) => validateSpread(ctx, row, 2);
