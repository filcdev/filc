import z from 'zod';

/** The seasonal skins an admin can apply site-wide. `default` is the off
 *  state: every visitor keeps their own per-user light/dark setting. */
export const siteThemeIds = [
  'default',
  'newYear',
  'valentines',
  'march15',
  'easter',
  'summer',
  'halloween',
  'christmas',
] as const;

export const siteThemeSchema = z.enum(siteThemeIds);

export type SiteTheme = z.infer<typeof siteThemeSchema>;

/**
 * The colour palettes a visitor can pick for their own account. They sit
 * between the everyday light/dark tokens and the seasonal skins in precedence:
 * a scheme recolours the whole app in the visitor's taste, and an active
 * seasonal skin paints over it (see `siteThemeEnabled` on the user
 * preferences).
 *
 * The ids are also the `data-color-scheme` attribute values the design system's
 * `schemes.css` is keyed on, so adding one here means adding its palette there
 * — and a `colorScheme.*` label to both locale trees.
 */
export const colorSchemeIds = [
  'default',
  'catppuccin',
  'dracula',
  'gruvbox',
  'nord',
  'rosePine',
  'solarized',
  'tokyoNight',
] as const;

export const colorSchemeSchema = z.enum(colorSchemeIds);

export type ColorScheme = z.infer<typeof colorSchemeSchema>;

/**
 * The site-wide seasonal skin, applied on top of each visitor's per-user
 * light/dark setting (which lives in the theme module's preference payload). This is a
 * single value for the whole site, set by an admin — not a per-user
 * preference — so `get` is public (signed-out visitors read it too) while
 * `update` is admin-only.
 *
 * `theme` is what the visitor sees today; `manualTheme` is the admin's pinned
 * pick, which the admin page needs so it can show and edit the fallback while a
 * schedule or Easter is in season. `seasonYear` is the year the active period
 * started in, so the seasonal notice can ask once per occurrence rather than
 * once per skin.
 */
export const siteThemeSourceSchema = z.enum(['easter', 'schedule', 'manual']);

export const siteThemeResponseSchema = z.object({
  manualTheme: siteThemeSchema.describe(
    'The admin-picked skin, used when no Easter week or scheduled window is active.'
  ),
  seasonYear: z
    .number()
    .int()
    .describe(
      'The calendar year the active period started in; a window that wraps New Year keeps the previous year in January.'
    ),
  source: siteThemeSourceSchema.describe(
    'Which rule selected `theme` today: Easter, a scheduled window, or the manual pick.'
  ),
  theme: siteThemeSchema,
});

/** Payload for an admin setting the site-wide theme. */
export const updateSiteThemeSchema = z.object({ theme: siteThemeSchema });

export const updateSiteThemeResponseSchema = z.object({
  theme: siteThemeSchema,
});

/** An annual schedule window is a month/day pair without a year, so 1–12 and
 *  1–31 are the wire bounds. The pair is validated server-side: impossible days
 *  (31 April) and 29 February are rejected with `VALIDATION`. */
export const monthSchema = z.number().int().min(1).max(12);
export const daySchema = z
  .number()
  .int()
  .min(1)
  .max(31)
  .describe(
    'Day of the month. Each month/day pair is validated server-side: impossible days (such as 31 April) and 29 February are rejected with VALIDATION, because an annual window cannot express a leap day.'
  );

/**
 * A row of the admin-editable annual schedule: while the window is in season,
 * its theme overrides the manually pinned `site_theme.theme`. `active` is
 * computed server-side against today's wall clock (`env.timeZone`) on every
 * read — it is not stored and never editable.
 */
export const themeScheduleItemSchema = z.object({
  active: z
    .boolean()
    .describe(
      "True when today (in the school's time zone) falls inside this row's annual window. Computed per request, not stored."
    ),
  endDay: daySchema,
  endMonth: monthSchema,
  id: z.uuid(),
  startDay: daySchema,
  startMonth: monthSchema,
  theme: siteThemeSchema,
});

/** Payload for adding a schedule window. Windows must not overlap. */
export const createThemeScheduleSchema = z.object({
  endDay: daySchema,
  endMonth: monthSchema,
  startDay: daySchema,
  startMonth: monthSchema,
  theme: siteThemeSchema,
});

/** Partial edit of one schedule window; `id` rides in the path. */
export const updateThemeScheduleSchema = createThemeScheduleSchema
  .partial()
  .extend({ id: z.uuid() });

/** Path/query input of the endpoints that address one schedule row. */
export const themeScheduleIdSchema = z.object({ id: z.uuid() });

/** Per-user theme and seasonal-skin preferences (the theme module payload). */
export const themeSettingsSchema = z.object({
  colorScheme: colorSchemeSchema,
  siteThemeAcknowledged: z.string().nullable(),
  siteThemeEnabled: z.boolean(),
  theme: z.string(),
});

export type ThemeSettings = z.infer<typeof themeSettingsSchema>;

export const updateThemeSettingsSchema = z.object({
  colorScheme: colorSchemeSchema.optional(),
  siteThemeAcknowledged: z.string().nullable().optional(),
  siteThemeEnabled: z.boolean().optional(),
  theme: z.string().optional(),
});

export type UpdateThemeSettingsInput = z.infer<
  typeof updateThemeSettingsSchema
>;
