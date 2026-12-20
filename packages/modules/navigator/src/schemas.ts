import { listResponse } from '@filcdev/kernel/contracts/list';
import z from 'zod';

/**
 * A building row as the API returns it: the columns, deliberately unconstrained
 * beyond their types. The campus import writes rows (an empty name is possible)
 * that the API must still be able to read back, so the read shape cannot carry
 * the write-time `min(1)`.
 *
 * This is the base definition; the write shape narrows it (see below). Deriving
 * one from the other is what keeps them from drifting — a column added here
 * reaches both.
 */
export const buildingRowSchema = z.object({
  description: z.string(),
  id: z.string(),
  mapped: z.boolean(),
  name: z.string(),
  x: z.number(),
  y: z.number(),
});

export type BuildingRow = z.infer<typeof buildingRowSchema>;

/** A campus building. `x`/`y` are its origin in the shared world frame the
 * pathfinder works in, so building and classroom coordinates are comparable. */
export const buildingSchema = buildingRowSchema.extend({
  name: z.string().min(1),
});

export const createBuildingSchema = buildingSchema.omit({
  id: true,
  mapped: true,
});

export const updateBuildingSchema = createBuildingSchema.partial();

export type Building = z.infer<typeof buildingSchema>;
export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;

/**
 * A classroom row as the API returns it: the columns, deliberately
 * unconstrained beyond their types. `capacity` and `type_id` are null for the
 * rooms the timetable imported before anyone placed them on the map, and the
 * campus import can write an empty name — the API has to be able to read those
 * rows back, so the read shape cannot carry the write-time constraints.
 *
 * This is the base definition; the write shape narrows it.
 */
export const classroomRowSchema = z.object({
  building_id: z.string(),
  capacity: z.number().int().nullable(),
  description: z.string(),
  id: z.string(),
  mapped: z.boolean(),
  name: z.string(),
  rotation: z.number(),
  short: z.string(),
  size_x: z.number(),
  size_y: z.number(),
  size_z: z.number(),
  storey: z.number().int(),
  type_id: z.string().nullable(),
  x: z.number(),
  y: z.number(),
});

export type ClassroomRow = z.infer<typeof classroomRowSchema>;

/**
 * A room on a storey of a building. Sizes and rotation are real numbers: the
 * 3D editor allows free rotation, so rotation is not constrained to quarters.
 */
export const classroomSchema = classroomRowSchema.extend({
  building_id: z.string().min(1),
  capacity: z.number().int(),
  name: z.string().min(1),
  type_id: z.string().min(1),
});

export const createClassroomSchema = classroomSchema.omit({
  id: true,
  mapped: true,
});

export const updateClassroomSchema = createClassroomSchema.partial();

export type Classroom = z.infer<typeof classroomSchema>;
export type CreateClassroomInput = z.infer<typeof createClassroomSchema>;
export type UpdateClassroomInput = z.infer<typeof updateClassroomSchema>;

/**
 * The colour a classroom type fills with in the 3D views.
 *
 * `#RRGGBBAA` is accepted alongside `#RRGGBB`: the upstream campus capture (and
 * so the imported rows) carries an alpha pair, and the 3D palette reads the
 * leading six digits (`packages/modules/navigator/src/ui/viewer/kiosk/palette.ts`), so both
 * forms describe the same colour. The read shape leaves it unconstrained, since
 * whatever the capture wrote has to come back out.
 */
const colorhexPattern = /^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/;

/**
 * A classroom-type row as the API returns it: the columns, unconstrained beyond
 * their types (see `buildingRowSchema` for why). The base definition; the write
 * shape narrows it.
 */
export const classroomTypeRowSchema = z.object({
  colorhex: z.string(),
  createdAt: z.date(),
  id: z.string(),
  name: z.string(),
  updatedAt: z.date(),
});

export type ClassroomTypeRow = z.infer<typeof classroomTypeRowSchema>;

/** A classroom category; `colorhex` is the fill colour used in the 3D views. */
export const classroomTypeSchema = classroomTypeRowSchema
  .omit({ createdAt: true, updatedAt: true })
  .extend({
    colorhex: z
      .string()
      .regex(
        colorhexPattern,
        'Colour must be a hex value like #1a2b3c or #1a2b3cff'
      ),
    name: z.string().min(1),
  });

export const createClassroomTypeSchema = classroomTypeSchema.omit({ id: true });

export const updateClassroomTypeSchema = createClassroomTypeSchema.partial();

export type ClassroomType = z.infer<typeof classroomTypeSchema>;
export type CreateClassroomTypeInput = z.infer<
  typeof createClassroomTypeSchema
>;
export type UpdateClassroomTypeInput = z.infer<
  typeof updateClassroomTypeSchema
>;

/**
 * A corridor row as the API returns it: the columns, unconstrained beyond their
 * types (see `buildingRowSchema` for why). The base definition; the write shape
 * narrows it.
 */
export const corridorRowSchema = z.object({
  barrier_free: z.boolean(),
  building_id: z.string(),
  createdAt: z.date(),
  id: z.string(),
  is_outdoor: z.boolean(),
  name: z.string(),
  storey: z.number().int(),
  updatedAt: z.date(),
  width: z.number(),
  x1: z.number(),
  x2: z.number(),
  y1: z.number(),
  y2: z.number(),
});

export type CorridorRow = z.infer<typeof corridorRowSchema>;

/** A corridor on a storey of a building. */
export const corridorSchema = corridorRowSchema
  .omit({ createdAt: true, updatedAt: true })
  .extend({
    building_id: z.string().min(1),
    name: z.string().min(1),
  });

export const createCorridorSchema = corridorSchema.omit({ id: true });

export const updateCorridorSchema = createCorridorSchema.partial();

export type Corridor = z.infer<typeof corridorSchema>;
export type CreateCorridorInput = z.infer<typeof createCorridorSchema>;
export type UpdateCorridorInput = z.infer<typeof updateCorridorSchema>;

/**
 * A lift row as the API returns it: the columns, unconstrained beyond their
 * types (see `buildingRowSchema` for why). The base definition; the write shape
 * narrows it.
 */
export const liftRowSchema = z.object({
  building_id: z.string(),
  createdAt: z.date(),
  id: z.string(),
  max_storey: z.number().int(),
  min_storey: z.number().int(),
  name: z.string(),
  updatedAt: z.date(),
  x: z.number(),
  y: z.number(),
});

export type LiftRow = z.infer<typeof liftRowSchema>;

/** A lift in a building. */
export const liftSchema = liftRowSchema
  .omit({ createdAt: true, updatedAt: true })
  .extend({
    building_id: z.string().min(1),
    name: z.string().min(1),
  });

export const createLiftSchema = liftSchema.omit({ id: true });

export const updateLiftSchema = createLiftSchema.partial();

export type Lift = z.infer<typeof liftSchema>;
export type CreateLiftInput = z.infer<typeof createLiftSchema>;
export type UpdateLiftInput = z.infer<typeof updateLiftSchema>;

/**
 * A "you are here" position. `x`/`y` use the same un-centered world frame as
 * the campus graph (`building.x + entity.x`), and `storey` picks the floor.
 */
export const myLocationSchema = z.object({
  buildingId: z.string().min(1),
  storey: z.number().int(),
  x: z.number(),
  y: z.number(),
});

export type MyLocation = z.infer<typeof myLocationSchema>;

/**
 * Path parameter for navigator entities. Their ids are text (upstream's ids
 * survive the import verbatim), so this is not a uuid.
 */
export const navigatorIdParamsSchema = z.object({ id: z.string().min(1) });

export type NavigatorIdParamsInput = z.infer<typeof navigatorIdParamsSchema>;

/**
 * A stair row as the API returns it: the columns, unconstrained beyond their
 * types (see `buildingRowSchema` for why). The base definition; the write shape
 * narrows it.
 *
 * The field set is a lift's plus `rotation`, but declared here rather than
 * derived from `liftSchema`: the two are separate tables, and deriving one
 * domain entity's write shape from another's would couple a change to a lift to
 * every stair.
 */
export const stairRowSchema = z.object({
  building_id: z.string(),
  createdAt: z.date(),
  id: z.string(),
  max_storey: z.number().int(),
  min_storey: z.number().int(),
  name: z.string(),
  rotation: z.number(),
  updatedAt: z.date(),
  x: z.number(),
  y: z.number(),
});

export type StairRow = z.infer<typeof stairRowSchema>;

/** A stairwell in a building. */
export const stairSchema = stairRowSchema
  .omit({ createdAt: true, updatedAt: true })
  .extend({
    building_id: z.string().min(1),
    name: z.string().min(1),
  });

export const createStairSchema = stairSchema.omit({ id: true });

export const updateStairSchema = createStairSchema.partial();

export type Stair = z.infer<typeof stairSchema>;
export type CreateStairInput = z.infer<typeof createStairSchema>;
export type UpdateStairInput = z.infer<typeof updateStairSchema>;

/** The multipart body an admin uploads to restore a navigator export. */
export const navigatorImportUploadSchema = z.object({ file: z.file() });

export type NavigatorImportUploadInput = z.infer<
  typeof navigatorImportUploadSchema
>;

/**
 * Row counts of one navigator import, per collection: what the payload
 * carried, not what the transaction changed (rows absent from the payload are
 * never deleted).
 */
export const navigatorImportResultSchema = z.object({
  buildings: z.number().int(),
  classrooms: z.number().int(),
  classroomTypes: z.number().int(),
  corridors: z.number().int(),
  lifts: z.number().int(),
  stairs: z.number().int(),
  translations: z.number().int(),
});

export type NavigatorImportResult = z.infer<typeof navigatorImportResultSchema>;

/** One translated string: a codename (`text_key`) in one language. */
export const translationSchema = z.object({
  lang_key: z.string(),
  text: z.string(),
  text_key: z.string(),
});

/** One language code (`en`, `hu`, …), the element of the available-languages list. */
export const languageSchema = z.string();

/** A flat `text_key -> text` bundle for one language. */
export const translationMapSchema = z.record(z.string(), z.string());

/** Payload creating or replacing one codename across several languages. */
export const createTranslationSchema = z.object({
  text_key: z.string().min(1),
  translations: z.record(z.string().min(2).max(10), z.string()),
});

/** Payload updating the text of one codename in one language. */
export const updateTranslationSchema = z.object({ text: z.string() });

export const langQuerySchema = z.object({ lang: z.string().min(2).max(10) });

export const translationParamsSchema = z.object({
  key: z.string().min(1),
  lang: z.string().min(2).max(10),
});

export type Translation = z.infer<typeof translationSchema>;
export type CreateTranslationInput = z.infer<typeof createTranslationSchema>;
export type UpdateTranslationInput = z.infer<typeof updateTranslationSchema>;

/** Idle time before the navigator's petrik.hu news slideshow takes over. */
export const DEFAULT_PETRIK_NEWS_IDLE_SECONDS = 120;
/** How long one petrik.hu news item stays on screen. */
export const DEFAULT_PETRIK_NEWS_DWELL_SECONDS = 20;
/** Default petrik.hu RSS feed for the navigator news slideshow. */
export const DEFAULT_PETRIK_NEWS_FEED_URL =
  'https://petrik.hu/kategoria/hirek/feed/';
/** Default number of posts the petrik.hu news slideshow shows. */
export const DEFAULT_PETRIK_NEWS_MAX_ITEMS = 10;
/** Idle time before the navigator resets to the default view, in seconds. */
export const DEFAULT_IDLE_RESET_SECONDS = 60;
/** Whether the petrik.hu news slideshow is enabled by default. */
export const DEFAULT_PETRIK_NEWS_ENABLED = false;

/** Only https feed URLs are allowed for the petrik.hu news slideshow. */
const HTTPS_URL_RE = /^https:\/\//i;

/**
 * Query for the petrik.hu news feed: the machine id whose stored feed URL,
 * item cap and enable flag are used. An unknown machine falls back to the
 * default feed.
 */
export const kioskPetrikNewsQuerySchema = z.object({
  machine: z.string().min(1).optional(),
});

/** One navigator slideshow item. */
export const kioskPetrikNewsItemSchema = z.object({
  body: z.string(),
  imageUrl: z.string().nullable(),
  publishedAt: z.string(),
  title: z.string(),
  url: z.string(),
});

/** Payload of `GET /kiosk/petrik-news`: the navigator slideshow items. */
export const kioskPetrikNewsResponseSchema = listResponse(
  kioskPetrikNewsItemSchema
);

/** The keys the legacy migration reads and rewrites on a stored config blob. */
type LegacyNavigatorConfig = {
  idleResetMs?: unknown;
  idleResetSeconds?: unknown;
  petrikNewsEnabled?: unknown;
};

/**
 * Migrates a `navigator` config blob persisted before the petrik.hu news
 * takeover existed. The earliest boxes stored the idle reset as `idleResetMs`
 * (milliseconds); it is now `idleResetSeconds` (seconds), so the legacy key is
 * rounded, clamped to the field's 10–600 range, and removed before the strict
 * schema runs. A pre-existing box must opt in to the news takeover explicitly,
 * so a migrated config defaults `petrikNewsEnabled` to `false` rather than
 * switching the feature on silently. Non-finite legacy values are ignored and
 * fall through to the schema's own defaults.
 */
function migrateLegacyNavigatorConfig(input: unknown): unknown {
  if (input === null || typeof input !== 'object') {
    return input;
  }
  const source = input as LegacyNavigatorConfig;
  if (!('idleResetMs' in source) || 'idleResetSeconds' in source) {
    return input;
  }
  // Destructure the legacy millisecond key out rather than mutating the input:
  // the rest object is fresh, so a failed validation never leaves the caller's
  // object touched, and the strict schema never sees the old key.
  const { idleResetMs: rawMs, ...value } = source;
  if (typeof rawMs === 'number' && Number.isFinite(rawMs)) {
    const seconds = Math.round(rawMs / 1000);
    value.idleResetSeconds = Math.min(600, Math.max(10, seconds));
  }
  if (!('petrikNewsEnabled' in value)) {
    value.petrikNewsEnabled = false;
  }
  return value;
}

/**
 * `kind: 'navigator'` configuration: idle reset (in seconds), the petrik.hu
 * news takeover (on/off switch, idle timeout, per-item dwell, feed URL, max
 * item count), and the initial marker. The news keys carry defaults so configs
 * stored before they existed stay valid; the preprocess also migrates the even
 * older `idleResetMs` millisecond key. Strict, so unknown keys still fail
 * loudly.
 */
export const navigatorKioskConfigSchema = z.preprocess(
  migrateLegacyNavigatorConfig,
  z.strictObject({
    idleResetSeconds: z
      .number()
      .int()
      .min(10)
      .max(600)
      .default(DEFAULT_IDLE_RESET_SECONDS),
    /** How long one news item stays on screen, in seconds. */
    petrikNewsDwellSeconds: z
      .number()
      .int()
      .min(5)
      .max(120)
      .default(DEFAULT_PETRIK_NEWS_DWELL_SECONDS),
    /** Whether the petrik.hu news slideshow is enabled at all. */
    petrikNewsEnabled: z.boolean().default(DEFAULT_PETRIK_NEWS_ENABLED),
    /** RSS feed URL for the petrik.hu news slideshow. */
    petrikNewsFeedUrl: z
      .url()
      .refine((value) => HTTPS_URL_RE.test(value), {
        message: 'Only https feed URLs are supported',
      })
      .default(DEFAULT_PETRIK_NEWS_FEED_URL),
    /** Idle time before the petrik.hu news slideshow takes over, in seconds. */
    petrikNewsIdleSeconds: z
      .number()
      .int()
      .min(10)
      .max(600)
      .default(DEFAULT_PETRIK_NEWS_IDLE_SECONDS),
    /** How many posts the petrik.hu news slideshow shows. */
    petrikNewsMaxItems: z
      .number()
      .int()
      .min(1)
      .max(30)
      .default(DEFAULT_PETRIK_NEWS_MAX_ITEMS),
    startLocation: myLocationSchema.nullable().default(null),
  })
);

export type NavigatorKioskConfig = z.infer<typeof navigatorKioskConfigSchema>;

export type KioskPetrikNewsItem = z.infer<typeof kioskPetrikNewsItemSchema>;

/**
 * The whole campus in one payload: what the kiosk canvas and the admin editor
 * both build their scene from.
 *
 * Built from the `*Row` shapes, not the write shapes: a room the timetable
 * imported has a null `type_id`/`capacity` and a building can carry an empty
 * name, and the graph has to be readable in exactly the state the import left
 * it. oRPC validates this at runtime, so a stricter shape here turns those
 * rows into a 500 for every consumer.
 */
export const fullGraphSchema = z.object({
  buildings: z.array(buildingRowSchema),
  classroom_types: z.array(classroomTypeRowSchema),
  classrooms: z.array(classroomRowSchema),
  corridors: z.array(corridorRowSchema),
  lifts: z.array(liftRowSchema),
  stairs: z.array(stairRowSchema),
});

export type FullGraph = z.infer<typeof fullGraphSchema>;
