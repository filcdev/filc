import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { doorlockContract } from './contract';

export const doorlockBase =
  implement(doorlockContract).$context<ChronosContext>();
