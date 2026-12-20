import type { ChronosContext } from '@filcdev/kernel/context';
import { db } from '@filcdev/kernel/db';
import { env } from '@filcdev/kernel/env';
import { serviceUnavailable } from '@filcdev/kernel/http';
import {
  formatDateInTimeZone,
  offsetMinutesAt,
} from '@filcdev/kernel/time-zone';
import { getLogger } from '@logtape/logtape';
import { implement } from '@orpc/server';
import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration';
import relativeTime from 'dayjs/plugin/relativeTime';
import { sql } from 'drizzle-orm';

import { healthContract, pingContract } from './contract';

const logger = getLogger(['chronos', 'ping']);
const healthBase = implement(healthContract).$context<ChronosContext>();
const pingBase = implement(pingContract).$context<ChronosContext>();

dayjs.extend(relativeTime);
dayjs.extend(duration);

export const healthRouter = {
  health: healthBase.health.handler(async () => {
    try {
      await db.execute(sql`SELECT 1`);
    } catch (error) {
      throw serviceUnavailable('Database unavailable', error);
    }

    return { database: 'up' as const, status: 'ok' as const };
  }),
};

export const pingRouter = {
  ping: pingBase.ping.handler(() => ({ message: 'pong' as const })),
  time: pingBase.time.handler(({ context }) => {
    const now = new Date();
    const date = formatDateInTimeZone(now, env.timeZone);
    const offset = offsetMinutesAt(now, env.timeZone);

    logger.debug('server time read', {
      date,
      offsetMinutes: offset,
      requestId: context.requestId,
    });

    return {
      date,
      iso: now.toISOString(),
      offsetMinutes: offset,
      timeZone: env.timeZone,
      unixMs: now.getTime(),
    };
  }),
  uptime: pingBase.uptime.handler(() => {
    const NANOSECONDS_IN_MILLISECOND = 1_000_000;
    const uptime_ms = Bun.nanoseconds() / NANOSECONDS_IN_MILLISECOND;

    return {
      pretty: dayjs.duration(uptime_ms, 'millisecond').humanize(),
      uptime_ms,
    };
  }),
};
