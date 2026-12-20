import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { kioskContract } from './contract';

export const kioskBase = implement(kioskContract).$context<ChronosContext>();
