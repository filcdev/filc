import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { navigatorContract } from './contract';

export const navigatorBase =
  implement(navigatorContract).$context<ChronosContext>();
