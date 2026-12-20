import { and, eq, inArray } from 'drizzle-orm';

import { db } from './db';
import {
  applyModulePreferencePatch,
  applyPreferencePatch,
  completeModulePreferences,
  completeUserPreferences,
  CORE_PREFERENCE_DEFAULTS,
  getPreferenceModule,
  listPreferenceModules,
  userModulePreferences,
  type UserModulePreferencesRow,
  userPreferences,
  type UserPreferencesRow,
  type UserPreferencesWithModules,
} from './preferences';

const assembleUserPreferences = (
  core: UserPreferencesRow,
  moduleRows: UserModulePreferencesRow[]
): UserPreferencesWithModules => {
  const storedByModule = new Map(
    moduleRows.map((row) => [row.moduleId, row.preferences])
  );
  const flat: Record<string, unknown> = { ...core };
  for (const definition of listPreferenceModules()) {
    const payload = completeModulePreferences(
      definition.moduleId,
      storedByModule.get(definition.moduleId)
    );
    Object.assign(flat, payload);
  }
  return completeUserPreferences(flat) as UserPreferencesWithModules;
};

const requirePreferenceModule = (moduleId: string) => {
  const definition = getPreferenceModule(moduleId);
  if (!definition) {
    throw new Error(`Preference module "${moduleId}" is not registered`);
  }
  return definition;
};

const writeUserModulePreferences = async (
  userId: string,
  moduleId: string,
  preferences: Record<string, unknown>
): Promise<void> => {
  await db
    .insert(userModulePreferences)
    .values({ moduleId, preferences, userId })
    .onConflictDoUpdate({
      set: { preferences, updatedAt: new Date() },
      target: [userModulePreferences.userId, userModulePreferences.moduleId],
    });
};

/** Every user owns one core preferences row created from the start. */
export async function ensureUserPreferences(userId: string): Promise<void> {
  await db
    .insert(userPreferences)
    .values({ userId })
    .onConflictDoNothing({ target: userPreferences.userId });
}

/**
 * Read the stored payload of one module for a user, exactly as written, or
 * `undefined` when the user has no row for it yet.
 */
export async function getStoredUserModulePreferences(
  userId: string,
  moduleId: string
): Promise<Record<string, unknown> | undefined> {
  const [row] = await db
    .select()
    .from(userModulePreferences)
    .where(
      and(
        eq(userModulePreferences.userId, userId),
        eq(userModulePreferences.moduleId, moduleId)
      )
    )
    .limit(1);
  return row?.preferences;
}

/** Bulk form of {@link getStoredUserModulePreferences} for delivery audiences. */
export async function getStoredUserModulePreferencesForUsers(
  userIds: string[],
  moduleId: string
): Promise<Map<string, Record<string, unknown>>> {
  if (userIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select()
    .from(userModulePreferences)
    .where(
      and(
        inArray(userModulePreferences.userId, userIds),
        eq(userModulePreferences.moduleId, moduleId)
      )
    );
  return new Map(rows.map((row) => [row.userId, row.preferences]));
}

/** Completed core language for one user, or `undefined` without a row. */
export async function getUserLanguage(
  userId: string
): Promise<string | undefined> {
  const [row] = await db
    .select({ language: userPreferences.language })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);
  return row?.language;
}

/** Update only the core language preference, creating the core row if needed. */
export async function updateUserLanguage(
  userId: string,
  language: string
): Promise<string> {
  await db
    .insert(userPreferences)
    .values({ language, userId })
    .onConflictDoUpdate({
      set: { language },
      target: userPreferences.userId,
    });
  return language;
}

/** Completed core languages for a batch of users, keyed by user id. */
export async function getUserLanguages(
  userIds: string[]
): Promise<Map<string, string>> {
  if (userIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({
      language: userPreferences.language,
      userId: userPreferences.userId,
    })
    .from(userPreferences)
    .where(inArray(userPreferences.userId, userIds));
  return new Map(rows.map((row) => [row.userId, row.language]));
}

/** Read one module's completed payload for a user (defaults applied). */
export async function getUserModulePreferences(
  userId: string,
  moduleId: string
): Promise<Record<string, unknown>> {
  requirePreferenceModule(moduleId);
  const stored = await getStoredUserModulePreferences(userId, moduleId);
  return completeModulePreferences(moduleId, stored);
}

/**
 * Create the module row with its default payload if missing, then return the
 * completed payload. Reads stay lazy; writes and explicit ensures create rows.
 */
export async function ensureUserModulePreferences(
  userId: string,
  moduleId: string
): Promise<Record<string, unknown>> {
  const definition = requirePreferenceModule(moduleId);
  await db
    .insert(userModulePreferences)
    .values({
      moduleId,
      preferences: { ...definition.defaults },
      userId,
    })
    .onConflictDoNothing({
      target: [userModulePreferences.userId, userModulePreferences.moduleId],
    });
  return getUserModulePreferences(userId, moduleId);
}

/** Validate, merge and persist a patch to one module's preference payload. */
export async function updateUserModulePreferences(
  userId: string,
  moduleId: string,
  patch: Record<string, unknown>
): Promise<Record<string, unknown>> {
  requirePreferenceModule(moduleId);
  const stored = await getStoredUserModulePreferences(userId, moduleId);
  const next = applyModulePreferencePatch(moduleId, stored, patch);
  await writeUserModulePreferences(userId, moduleId, next);
  return completeModulePreferences(moduleId, next);
}

/** Flat completed preferences (core + every registered module), or undefined. */
export async function getUserPreferences(
  userId: string
): Promise<UserPreferencesWithModules | undefined> {
  const [core] = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);
  if (!core) {
    return undefined;
  }
  const moduleRows = await db
    .select()
    .from(userModulePreferences)
    .where(eq(userModulePreferences.userId, userId));
  return assembleUserPreferences(core, moduleRows);
}

export async function getOrCreateUserPreferences(
  userId: string
): Promise<UserPreferencesWithModules> {
  const existing = await getUserPreferences(userId);
  if (existing) {
    return existing;
  }
  const [created] = await db
    .insert(userPreferences)
    .values({ userId })
    .returning();
  if (!created) {
    throw new Error('Failed to create user preferences');
  }
  return assembleUserPreferences(created, []);
}

/**
 * Apply a flat preference patch through the registered module definitions:
 * core language updates the core row, module-owned keys update (upsert) each
 * module's payload row.
 */
export async function updateUserPreferences(
  userId: string,
  patch: Record<string, unknown>
): Promise<UserPreferencesWithModules> {
  const existing = await getUserPreferences(userId);
  const values = applyPreferencePatch(existing, patch);

  let core: UserPreferencesRow | undefined = existing;
  if (!existing) {
    const language =
      typeof values.language === 'string' ? values.language : undefined;
    const [created] = await db
      .insert(userPreferences)
      .values({ ...(language ? { language } : {}), userId })
      .returning();
    if (!created) {
      throw new Error('Failed to create user preferences');
    }
    core = created;
  } else if (
    typeof values.language === 'string' &&
    values.language !== existing.language
  ) {
    const [updated] = await db
      .update(userPreferences)
      .set({ language: values.language })
      .where(eq(userPreferences.userId, userId))
      .returning();
    core = updated ?? { ...existing, language: values.language };
  }

  const touchedModules = new Set<string>();
  for (const [key, incoming] of Object.entries(patch)) {
    if (incoming === undefined || key in CORE_PREFERENCE_DEFAULTS) {
      continue;
    }
    for (const definition of listPreferenceModules()) {
      if (Object.hasOwn(definition.defaults, key)) {
        touchedModules.add(definition.moduleId);
        break;
      }
    }
  }

  if (touchedModules.size > 0) {
    if (!core) {
      throw new Error('Failed to create user preferences');
    }
    for (const moduleId of touchedModules) {
      const definition = requirePreferenceModule(moduleId);
      const payload: Record<string, unknown> = {};
      for (const key of Object.keys(definition.defaults)) {
        if (key in values) {
          payload[key] = values[key];
        }
      }
      await writeUserModulePreferences(userId, moduleId, payload);
    }
  }

  return getOrCreateUserPreferences(userId);
}
