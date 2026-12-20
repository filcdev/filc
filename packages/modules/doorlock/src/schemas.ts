import { listResponse } from '@filcdev/kernel/contracts/list';
import z from 'zod';

const baseCardPayloadSchema = z.object({
  authorizedDeviceIds: z.array(z.uuid()).default([]),
  enabled: z.boolean().default(true),
  frozen: z.boolean().default(false),
  name: z.string().min(1, 'Card name is required'),
});

/** Payload for creating an access card. */
export const createCardSchema = baseCardPayloadSchema.extend({
  cardData: z.string().min(1, 'Card UID is required'),
  userId: z.uuid().nullable(),
});

/** Payload for updating an access card. */
export const updateCardSchema = baseCardPayloadSchema.extend({
  userId: z.uuid().nullable(),
});

export type CreateCardInput = z.infer<typeof createCardSchema>;
export type UpdateCardInput = z.infer<typeof updateCardSchema>;

/** A user eligible to own an access card. */
export const doorlockUserSummarySchema = z.object({
  email: z.string(),
  id: z.uuid(),
  name: z.string(),
  nickname: z.string().nullable(),
});

/** A doorlock device an access card is authorized on. */
export const doorlockDeviceSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
});

/** An access card with its owner and the devices it opens. */
export const doorlockCardSchema = z.object({
  authorizedDevices: z.array(doorlockDeviceSummarySchema),
  cardData: z.string(),
  createdAt: z.date(),
  enabled: z.boolean(),
  frozen: z.boolean(),
  id: z.uuid(),
  name: z.string(),
  owner: doorlockUserSummarySchema.nullable().optional(),
  updatedAt: z.date(),
  userId: z.uuid().nullable(),
});

export type DoorlockCard = z.infer<typeof doorlockCardSchema>;

/** Payload of `GET /doorlock/cards` and `GET /doorlock/self/cards`. */
export const cardListResponseSchema = listResponse(doorlockCardSchema);

/** Payload of `GET /doorlock/cards/users`. */
export const doorlockUserListResponseSchema = listResponse(
  doorlockUserSummarySchema
);

/** Path parameter for routes addressing a single doorlock device or card by id. */
export const idParamSchema = z.object({ id: z.uuid() });

export type IdParamInput = z.infer<typeof idParamSchema>;

/** Payload for creating or updating a doorlock device. */
export const devicePayloadSchema = z.object({
  // The token is the device's only credential and grants its card database, so
  // a guessable one is a door. The admin UI generates a UUID; this keeps a
  // hand-typed token in the same strength class.
  apiToken: z
    .string()
    .min(32, 'API token must be at least 32 characters')
    .max(128),
  lastResetReason: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  name: z.string().min(1, 'Device name is required'),
});

export type DevicePayloadInput = z.infer<typeof devicePayloadSchema>;

/** A doorlock device row. */
export const doorlockDeviceSchema = z.object({
  apiToken: z.string(),
  createdAt: z.date(),
  id: z.uuid(),
  lastResetReason: z.string().nullable(),
  location: z.string().nullable(),
  name: z.string(),
  updatedAt: z.date(),
});

export type DoorlockDevice = z.infer<typeof doorlockDeviceSchema>;

/** Payload of `GET /doorlock/devices`. */
export const deviceListResponseSchema = listResponse(doorlockDeviceSchema);

/** Payload of the delete endpoints: the id that was removed. */
export const idResponseSchema = z.object({ id: z.uuid() });

/** Query parameters for exporting doorlock audit log entries as CSV. */
export const exportQuerySchema = z.object({
  cardId: z.uuid().optional(),
  deviceId: z.uuid().optional(),
  from: z.iso.datetime().optional(),
  granted: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
  search: z.string().optional(),
  to: z.iso.datetime().optional(),
  userId: z.uuid().optional(),
});

export type ExportQueryInput = z.infer<typeof exportQuerySchema>;

/** Query parameters for listing doorlock audit log entries. */
export const logsQuerySchema = z.object({
  cardId: z.uuid().optional(),
  deviceId: z.uuid().optional(),
  from: z.iso.datetime().optional(),
  granted: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
  search: z.string().optional(),
  to: z.iso.datetime().optional(),
  userId: z.uuid().optional(),
});

export type LogsQueryInput = z.infer<typeof logsQuerySchema>;

/** An audit log row. */
export const doorlockAuditLogSchema = z.object({
  buttonPressed: z.boolean(),
  cardData: z.string().nullable(),
  cardId: z.uuid().nullable(),
  deviceId: z.uuid(),
  id: z.number().int(),
  result: z.boolean(),
  timestamp: z.date(),
  userId: z.uuid().nullable(),
});

/** An audit log row with its resolved device, card and owner. */
export const doorlockLogEntrySchema = doorlockAuditLogSchema.extend({
  card: z.object({ id: z.uuid(), name: z.string() }).nullable().optional(),
  device: z.object({ id: z.uuid(), name: z.string() }).nullable().optional(),
  owner: doorlockUserSummarySchema.nullable().optional(),
});

/** Payload of `GET /doorlock/logs`. */
export const doorlockLogListResponseSchema = listResponse(
  doorlockLogEntrySchema
);

/** Payload for triggering a firmware OTA update. */
export const otaPayloadSchema = z.object({
  url: z
    .url('A valid firmware URL is required')
    .regex(/^https:\/\//i, 'The firmware URL must use https'),
});

export type OtaPayloadInput = z.infer<typeof otaPayloadSchema>;

/** Payload for updating the frozen state of a user-owned card. */
export const updateFrozenSchema = z.object({
  frozen: z.boolean(),
});

/** Payload for activating a device with a virtual card. */
export const activateVirtualCardSchema = z.object({
  deviceId: z.uuid().optional(),
});

export type UpdateFrozenInput = z.infer<typeof updateFrozenSchema>;
export type ActivateVirtualCardInput = z.infer<
  typeof activateVirtualCardSchema
>;

/** One health report a doorlock device sent over its socket. */
export const deviceHealthStatSchema = z.object({
  deviceMeta: z.object({
    debug: z.object({
      deviceState: z.enum(['booting', 'error', 'idle', 'updating']),
      errors: z.object({
        db: z.boolean(),
        nfc: z.boolean(),
        ota: z.boolean(),
        sd: z.boolean(),
        wifi: z.boolean(),
      }),
      lastResetReason: z.string(),
    }),
    fwVersion: z.string(),
    ramFree: z.number(),
    storage: z.object({
      total: z.number(),
      used: z.number(),
    }),
    uptime: z.number(),
  }),
  id: z.number().int(),
  timestamp: z.date(),
});

export type DeviceHealthStat = z.infer<typeof deviceHealthStatSchema>;

/**
 * Payload of `GET /doorlock/devices/{id}/stats`: the latest 100 reports, newest
 * first, wrapped in `stats` like `doorlockStatsResponseSchema` below.
 */
export const deviceStatsResponseSchema = z.object({
  stats: z.array(deviceHealthStatSchema),
});

/** Aggregated doorlock statistics. */
export const doorlockStatsSchema = z.object({
  doorOpenSeries: z.array(
    z.object({
      count: z.number().int(),
      date: z.string(),
    })
  ),
  topUsers: z.array(
    z.object({
      count: z.number().int(),
      id: z.uuid(),
      name: z.string().nullable(),
      nickname: z.string().nullable(),
    })
  ),
  totalCards: z.number().int(),
  totalDevices: z.number().int(),
  totalSuccessfulOpens: z.number().int(),
});

/** Payload of `GET /doorlock/stats/overview`. */
export const doorlockStatsResponseSchema = z.object({
  stats: doorlockStatsSchema,
});

export type DoorlockStatsOverview = z.infer<typeof doorlockStatsSchema>;
