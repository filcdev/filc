import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { newsContract } from './contract';

export const newsBase = implement(newsContract).$context<ChronosContext>();
