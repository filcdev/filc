import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { timetableContract } from './contract';

export const timetableBase =
  implement(timetableContract).$context<ChronosContext>();
