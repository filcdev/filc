import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { wifiContract } from './contract';

export const wifiBase = implement(wifiContract).$context<ChronosContext>();
