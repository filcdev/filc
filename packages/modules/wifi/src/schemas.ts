import z from 'zod';

// Stored MACs are canonical (12 hex digits, no separators — see the module's
// `canonicalizeMac`), while a caller may send either form. Both must validate:
// the same schema types the create/update input and the list output.
const macRegex =
  /^(?:[0-9a-fA-F]{12}|(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2})$/;
const macAddressSchema = z.string().regex(macRegex, 'Invalid MAC address');

export const wifiIdParamSchema = z.object({ id: z.uuid() });
export const wifiStringIdParamSchema = z.object({ id: z.string().min(1) });
export const wifiListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(10_000).default(10_000),
  offset: z.coerce.number().int().min(0).default(0),
  search: z.string().optional(),
});

export const wifiDeviceListQuerySchema = wifiListQuerySchema.extend({
  // The typed client passes `uuid | null | undefined`; an OpenAPI caller can
  // only send a string. The empty string and `'null'` both mean "no filter",
  // and `.optional()` comes last so an absent field stays distinguishable from
  // an explicit `null` (which means "unowned devices").
  wifiUserId: z
    .union([z.uuid(), z.literal(''), z.literal('null'), z.null()])
    .transform((v) => (v == null || v === '' || v === 'null' ? null : v))
    .optional(),
});

export const wifiUserSchema = z.object({
  allowedMacAddresses: z.array(macAddressSchema).nullable(),
  banned: z.boolean(),
  comment: z.string().nullable(),
  createdAt: z.date(),
  createdBy: z.uuid().nullable(),
  creatorName: z.string().nullable(),
  id: z.uuid(),
  lastActiveAt: z.date().nullable(),
  speedProfileId: z.string().nullable(),
  updatedAt: z.date(),
  userId: z.uuid().nullable(),
  username: z.string(),
});

export const wifiDeviceSchema = z.object({
  adminNotes: z.string().nullable(),
  banned: z.boolean(),
  createdAt: z.date(),
  id: z.uuid(),
  lastActiveAt: z.date().nullable(),
  macAddress: macAddressSchema,
  nickname: z.string().nullable(),
  reportedHostname: z.string().nullable(),
  updatedAt: z.date(),
  wifiUserId: z.uuid().nullable(),
});

export const wifiNasSchema = z.object({
  comment: z.string().nullable(),
  createdAt: z.date(),
  id: z.uuid(),
  ipAddress: z.string(),
  macAddress: macAddressSchema,
  updatedAt: z.date(),
});

export const wifiSpeedProfileSchema = z.object({
  downloadSpeedMbps: z.number().int().nullable(),
  id: z.string(),
  isWlanDefault: z.boolean(),
  name: z.string(),
  uploadSpeedMbps: z.number().int().nullable(),
});

/**
 * A role mapping stores the reference only: the limits live on the referenced
 * `wifi_speed_profile`, which the UI reads through `speedProfileId`.
 */
export const wifiRoleSpeedProfileSchema = z.object({
  priority: z.number().int(),
  roleName: z.string(),
  speedProfileId: z.string(),
});

export const wifiUserCreateSchema = z.object({
  allowedMacAddresses: z.array(macAddressSchema).optional(),
  comment: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  password: z.string().min(8).max(256),
  speedProfileId: z.string().nullable().optional(),
  userId: z.uuid().nullable().optional(),
  username: z.string().min(1),
});

export const wifiUserUpdateSchema = wifiUserCreateSchema.partial().extend({
  banned: z.boolean().optional(),
  password: z
    .union([z.string().min(8).max(256), z.literal('')])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
});

export const wifiDeviceCreateSchema = z.object({
  adminNotes: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  banned: z.boolean().optional(),
  macAddress: macAddressSchema,
  nickname: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  wifiUserId: z.uuid().nullable().optional(),
});

export const wifiDeviceUpdateSchema = wifiDeviceCreateSchema.partial();

export const wifiNasCreateSchema = z.object({
  comment: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  ipAddress: z.string(),
  macAddress: macAddressSchema,
});

export const wifiNasUpdateSchema = wifiNasCreateSchema.partial();

export const wifiSpeedProfileCreateSchema = z.object({
  downloadSpeedMbps: z.number().int().min(-1).default(-1),
  name: z.string().min(1),
  uploadSpeedMbps: z.number().int().min(-1).default(-1),
});

export const wifiSpeedProfileUpdateSchema =
  wifiSpeedProfileCreateSchema.partial();

export const wifiRoleSpeedProfileCreateSchema = z.object({
  priority: z.number().int().default(0),
  roleName: z.string().min(1),
  speedProfileId: z.string().min(1),
});

export const wifiRoleSpeedProfileUpdateSchema =
  wifiRoleSpeedProfileCreateSchema.partial();

export type WifiListQuery = z.infer<typeof wifiListQuerySchema>;
export type WifiDeviceListQuery = z.infer<typeof wifiDeviceListQuerySchema>;

export type WifiUser = z.infer<typeof wifiUserSchema>;
export type WifiDevice = z.infer<typeof wifiDeviceSchema>;
export type WifiNas = z.infer<typeof wifiNasSchema>;
export type WifiSpeedProfile = z.infer<typeof wifiSpeedProfileSchema>;
export type WifiRoleSpeedProfile = z.infer<typeof wifiRoleSpeedProfileSchema>;

export const wifiAuthLogSchema = z.object({
  deviceNickname: z.string().nullable(),
  deviceReportedHostname: z.string().nullable(),
  failureReason: z.string().nullable(),
  id: z.number(),
  macAddress: z.string(),
  nasComment: z.string().nullable(),
  nasIpAddress: z.string().nullable(),
  nasMacAddress: z.string().nullable(),
  result: z.boolean(),
  timestamp: z.date(),
  userComment: z.string().nullable(),
  username: z.string(),
  wifiUserId: z.uuid().nullable(),
});

export const wifiAuthLogListQuerySchema = wifiListQuerySchema.extend({
  failureReason: z.string().optional(),
  result: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
});

export type WifiAuthLogListQuery = z.infer<typeof wifiAuthLogListQuerySchema>;
export type WifiAuthLog = z.infer<typeof wifiAuthLogSchema>;

/** Payload sent by FreeRADIUS to authorize a WiFi client. */
export const radiusAuthorizeRequestSchema = z.object({
  destination: z.string().optional(),
  IP: z.string().optional(),
  NAS: z.string().optional(),
  password: z.string().optional(),
  sharedSecret: z.string().optional(),
  source: z.string(),
  username: z.string(),
});

/** RADIUS control attributes returned for an accepted client. */
export const radiusAuthorizeResponseSchema = z.object({
  'Cleartext-Password': z.string(),
  'control:Cleartext-Password': z.string(),
  'Session-Timeout': z.number().int(),
});

export type RadiusAuthorizeRequest = z.infer<
  typeof radiusAuthorizeRequestSchema
>;
export type RadiusAuthorizeResponse = z.infer<
  typeof radiusAuthorizeResponseSchema
>;

export const wifiSelfDeviceSchema = z.object({
  banned: z.boolean(),
  id: z.uuid(),
  lastActiveAt: z.date().nullable(),
  macAddress: z.string(),
  nickname: z.string().nullable(),
  reportedHostname: z.string().nullable(),
});

export const wifiSpeedLimitInfoSchema = z.object({
  downloadSpeedMbps: z.number().int().nullable(),
  roleName: z.string().nullable(),
  source: z.enum(['override', 'role', 'wlan_default']),
  speedProfileId: z.string().nullable(),
  uploadSpeedMbps: z.number().int().nullable(),
});

export const wifiSelfSchema = z.object({
  banned: z.boolean(),
  devices: z.array(wifiSelfDeviceSchema),
  speedLimit: wifiSpeedLimitInfoSchema,
  username: z.string(),
});

export const wifiSelfDeviceUpdateSchema = z.object({
  nickname: z
    .string()
    .max(100)
    .nullable()
    .transform((v) => (v === '' ? null : v)),
});

export const wifiSelfPasswordChangeSchema = z.object({
  newPassword: z.string().min(8).max(256),
});

export const wifiSelfPasswordChangeResponseSchema = z.object({
  success: z.boolean(),
});

export const wifiSelfCreateSchema = z.object({
  password: z.string().min(8).max(256),
});

export type WifiSelf = z.infer<typeof wifiSelfSchema>;
export type WifiSelfDevice = z.infer<typeof wifiSelfDeviceSchema>;
export type WifiSpeedLimitInfo = z.infer<typeof wifiSpeedLimitInfoSchema>;
export type WifiSelfPasswordChange = z.infer<
  typeof wifiSelfPasswordChangeSchema
>;
export type WifiSelfPasswordChangeResponse = z.infer<
  typeof wifiSelfPasswordChangeResponseSchema
>;
export type WifiSelfCreate = z.infer<typeof wifiSelfCreateSchema>;

export const wifiAuthSeriesPointSchema = z.object({
  accepted: z.number().int(),
  date: z.string(),
  rejected: z.number().int(),
});

export const wifiStatsOverviewSchema = z.object({
  activeDevices: z.number().int(),
  authSeries: z.array(wifiAuthSeriesPointSchema),
  totalDevices: z.number().int(),
  totalUsers: z.number().int(),
});

export type WifiStatsOverview = z.infer<typeof wifiStatsOverviewSchema>;

export const wifiStatusResponseSchema = z.object({
  enabled: z.boolean(),
  ssid: z.string().nullable(),
});

export type WifiStatusResponse = z.infer<typeof wifiStatusResponseSchema>;
