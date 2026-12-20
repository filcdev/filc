import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';
import z from 'zod';

import {
  createKioskSchema,
  kioskDeparturesRequestSchema,
  kioskDeparturesResponseSchema,
  kioskHeartbeatRequestSchema,
  kioskHeartbeatResponseSchema,
  kioskIdParamsSchema,
  kioskListResponseSchema,
  kioskRowSchema,
  kioskWeatherResponseSchema,
  updateKioskSchema,
} from './schemas';

/**
 * The kiosk feature: the admin registry (`list`/`create`/`update`/`delete`,
 * permission-gated) plus the public endpoints the boxes themselves call
 * (`heartbeat`, `weather`, `departures`), plus the admin registry. The TV
 * announcement feed lives under the news route key (`news.kioskFeed`), and
 * the navigator-only petrik.hu feed lives in the navigator contract.
 */
export const kioskContract = oc.errors(apiErrors).router({
  create: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Register a kiosk',
        method: 'POST',
        operationId: 'postKiosk',
        path: '/kiosk',
        successStatus: 201,
        tags: ['Kiosk'],
      })
    )
    .input(createKioskSchema)
    .output(kioskRowSchema),
  delete: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Delete a kiosk',
        method: 'DELETE',
        operationId: 'deleteKioskById',
        path: '/kiosk/{id}',
        tags: ['Kiosk'],
      })
    )
    .input(kioskIdParamsSchema)
    .output(z.object({ id: z.uuid() })),
  departures: oc
    .route(
      filcRoute({
        description:
          'Next departure per configured group, trying each stop in order',
        method: 'POST',
        operationId: 'postKioskDepartures',
        path: '/kiosk/departures',
        tags: ['Kiosk'],
      })
    )
    .input(kioskDeparturesRequestSchema)
    .output(kioskDeparturesResponseSchema),
  heartbeat: oc
    .route(
      filcRoute({
        description:
          'Record a kiosk heartbeat and report whether the box is registered and enabled',
        method: 'POST',
        operationId: 'postKioskHeartbeat',
        path: '/kiosk/heartbeat',
        tags: ['Kiosk'],
      })
    )
    .input(kioskHeartbeatRequestSchema)
    .output(kioskHeartbeatResponseSchema),
  list: oc
    .route(
      filcRoute({
        auth: true,
        description: 'List all kiosks',
        method: 'GET',
        operationId: 'getKiosk',
        path: '/kiosk',
        tags: ['Kiosk'],
      })
    )
    .output(kioskListResponseSchema),
  update: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Update a kiosk',
        method: 'PUT',
        operationId: 'putKioskById',
        path: '/kiosk/{id}',
        tags: ['Kiosk'],
      })
    )
    .input(kioskIdParamsSchema.extend(updateKioskSchema.shape))
    .output(kioskRowSchema),
  weather: oc
    .route(
      filcRoute({
        description: 'Current weather for the TV kiosk, cached for ten minutes',
        method: 'GET',
        operationId: 'getKioskWeather',
        path: '/kiosk/weather',
        tags: ['Kiosk'],
      })
    )
    .output(kioskWeatherResponseSchema),
});
