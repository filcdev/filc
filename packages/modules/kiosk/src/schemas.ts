import { listResponse } from '@filcdev/kernel/contracts/list';
import z from 'zod';

/** The two kiosk page kinds a box can be enrolled as. */
export const kioskKindSchema = z.enum(['tv', 'navigator']);

/** One stop a departure card queries, with an optional route filter. */
export const departureStopSchema = z.object({
  routeFilter: z.string().min(1).nullable().default(null),
  stopId: z.string().min(1),
});

/** One departure card: a label plus the stops it tries in order. */
export const departureGroupSchema = z.object({
  label: z.string().min(1),
  stops: z.array(departureStopSchema).min(1),
});

/** Departure lookup request: the cards the box is currently configured with. */
export const kioskDeparturesRequestSchema = z.object({
  groups: z.array(departureGroupSchema),
});

/**
 * `kind: 'tv'` configuration: the departure cards under the timetable plus the
 * full-screen news takeover. Strict, so a payload carrying another kind's
 * keys is a loud 400, not a silent reset of the stored config. The news keys
 * carry defaults so configs stored before they existed stay valid.
 */
export const tvKioskConfigSchema = z.strictObject({
  departures: z.array(departureGroupSchema),
  /** Show highlighted announcements as a full-screen takeover. */
  highlightedNews: z.boolean().default(true),
  /** Show announcement images as a full-screen takeover. */
  newsImages: z.boolean().default(true),
  /**
   * Seconds each takeover item stays on screen. A takeover round shows every
   * featured item once, then hands the screen back to the ticker.
   */
  newsSlideSeconds: z.number().int().min(5).max(120).default(20),
  /** Seconds the ordinary ticker shows between takeover rounds. */
  newsTickerSeconds: z.number().int().min(5).max(600).default(60),
});

/**
 * A stored kiosk config blob. The kind-specific schemas above are applied by
 * the handler, which is the only place that knows the kiosk's `kind`, and the
 * column is a plain `jsonb` defaulting to `{}` — validating it against one
 * branch of the kind union here would reject a kiosk whose config has not
 * been written yet, turning a read into a 500.
 */
export const kioskConfigBlobSchema = z.json();

export type TvKioskConfig = z.infer<typeof tvKioskConfigSchema>;
export type KioskKind = z.infer<typeof kioskKindSchema>;
export type DepartureGroup = z.infer<typeof departureGroupSchema>;
export type KioskDeparturesRequest = z.infer<
  typeof kioskDeparturesRequestSchema
>;

/**
 * Payload for enrolling a box. `config` is validated against `kind` in the
 * handler: the discriminator and the blob arrive as separate fields, so a
 * single zod object could not discriminate them.
 */
export const createKioskSchema = z.object({
  config: kioskConfigBlobSchema.optional(),
  enabled: z.boolean().optional(),
  kind: kioskKindSchema,
  machineId: z.string().min(1).max(64),
  name: z.string().min(1),
});

export const updateKioskSchema = z.object({
  config: kioskConfigBlobSchema.optional(),
  enabled: z.boolean().optional(),
  kind: kioskKindSchema.optional(),
  name: z.string().min(1).optional(),
});

/** Path parameter for kiosk rows, whose ids are server-generated uuids. */
export const kioskIdParamsSchema = z.object({ id: z.uuid() });

export type CreateKioskInput = z.infer<typeof createKioskSchema>;
export type UpdateKioskInput = z.infer<typeof updateKioskSchema>;

/**
 * What a box sends on every heartbeat. `machineId` is the box's identity (DMI
 * product UUID, or a MAC fallback) and is the only thing that links it to a
 * kiosk row.
 */
export const kioskHeartbeatRequestSchema = z.object({
  appVersion: z.string().min(1).max(64),
  machineId: z.string().min(1).max(64),
});

export type KioskHeartbeatRequest = z.infer<typeof kioskHeartbeatRequestSchema>;

/**
 * What the box gets back, in three mutually exclusive shapes: an unregistered
 * box learns only that it is unknown, a disabled box also gets its name and
 * kind so it can show why it is idle, and an enabled box additionally gets its
 * stored config. `config` is deliberately absent for unknown and disabled
 * boxes.
 *
 * A plain union, not a discriminated one: `registered` cannot pick a branch on
 * its own, because two of the three shapes are `registered: true` and differ
 * only in `enabled`. The declared order does the discriminating.
 */
/** The identifying fields a box needs to learn about itself on a heartbeat. */
export const kioskSummarySchema = z.object({
  id: z.uuid(),
  kind: kioskKindSchema,
  name: z.string(),
});

export const kioskHeartbeatResponseSchema = z.union([
  z.object({ registered: z.literal(false) }),
  z.object({
    enabled: z.literal(false),
    kiosk: kioskSummarySchema,
    registered: z.literal(true),
  }),
  z.object({
    enabled: z.literal(true),
    kiosk: kioskSummarySchema.extend({ config: kioskConfigBlobSchema }),
    registered: z.literal(true),
  }),
]);

/**
 * One kiosk registry row as stored. `kind` is text validated in application
 * code (its values are the `kioskKindSchema` enum, but the column is plain
 * text), and `config` is the kind-specific blob the handler validates against
 * that kind — never by this schema.
 */
export const kioskRowSchema = z.object({
  appVersion: z.string().nullable(),
  config: kioskConfigBlobSchema,
  createdAt: z.date(),
  enabled: z.boolean(),
  id: z.uuid(),
  kind: z.string(),
  lastSeenAt: z.date().nullable(),
  lastSeenIp: z.string().nullable(),
  machineId: z.string(),
  name: z.string(),
  updatedAt: z.date(),
});

/** Payload of `GET /kiosk`: every registered box, in name order. */
export const kioskListResponseSchema = listResponse(kioskRowSchema);

/** Payload of `GET /kiosk/weather`: the current conditions shown on the TV. */
export const kioskWeatherResponseSchema = z.object({
  icon: z.string(),
  precipMm: z.number(),
  tempC: z.number(),
  windKph: z.number(),
});

/** One departure card: `null` when no stop of the group answered. */
export const kioskDepartureSchema = z
  .object({
    label: z.string(),
    predictedDepartureTime: z.number(),
    routeShortDesc: z.string(),
  })
  .nullable();

/** Payload of `POST /kiosk/departures`: one entry per configured card. */
export const kioskDeparturesResponseSchema = listResponse(kioskDepartureSchema);
