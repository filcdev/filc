import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';
import z from 'zod';

/** Response payload for the DB-backed readiness probe in `router.ts`. */
export const healthResponseSchema = z.object({
  database: z.literal('up'),
  status: z.literal('ok'),
});

export const pingResponseSchema = z.object({
  message: z.string(),
});

export const uptimeResponseSchema = z.object({
  pretty: z.string(),
  uptime_ms: z.number(),
});

export const serverTimeResponseSchema = z.object({
  /** Calendar date in the school timezone, `YYYY-MM-DD`. */
  date: z.string(),
  /** Absolute instant, UTC ISO-8601. */
  iso: z.string(),
  /** UTC offset of the configured zone at that instant, in minutes. */
  offsetMinutes: z.number(),
  /** IANA name of the school timezone the API is configured with. */
  timeZone: z.string(),
  /** Same instant as Unix epoch milliseconds. */
  unixMs: z.number(),
});
export type ServerTimeResponse = z.infer<typeof serverTimeResponseSchema>;

export const healthContract = oc.errors(apiErrors).router({
  health: oc
    .route(
      filcRoute({
        description:
          'Readiness probe: answers 200 only when PostgreSQL is reachable.',
        method: 'GET',
        operationId: 'getHealth',
        path: '/health',
        tags: ['Health'],
      })
    )
    .output(healthResponseSchema),
});

export const pingContract = oc.errors(apiErrors).router({
  ping: oc
    .route(
      filcRoute({
        description: 'Health check endpoint that returns a pong response.',
        method: 'GET',
        operationId: 'getPing',
        path: '/ping',
        tags: ['Ping'],
      })
    )
    .output(pingResponseSchema),
  time: oc
    .route(
      filcRoute({
        description:
          "Returns the current server time in the school's configured timezone (Europe/Budapest by default), so a client can render the authoritative local date and UTC offset without trusting its own clock.",
        method: 'GET',
        operationId: 'getPingTime',
        path: '/ping/time',
        tags: ['Ping'],
      })
    )
    .output(serverTimeResponseSchema),
  uptime: oc
    .route(
      filcRoute({
        description: 'Get the uptime.',
        method: 'GET',
        operationId: 'getPingUptime',
        path: '/ping/uptime',
        tags: ['Ping'],
      })
    )
    .output(uptimeResponseSchema),
});
