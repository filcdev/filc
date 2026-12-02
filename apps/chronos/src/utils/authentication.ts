import { apiKey } from '@better-auth/api-key';
import { userAdditionalFields } from '@filcdev/auth';
import { getLogger } from '@logtape/logtape';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { customSession, oAuthProxy } from 'better-auth/plugins';
import { and, eq, isNull, or, sql } from 'drizzle-orm';

import { db } from '@/database';
import { apiKeySchema } from '@/database/schema/api-keys';
import {
  authenticationSchema,
  user as userTable,
} from '@/database/schema/authentication';
import { userPreferences } from '@/modules/notifications/schema';
import { teacher } from '@/modules/timetable/schema';
import { wifiUser } from '@/modules/wifi/schema';
import { getUserPermissions } from '@/utils/authorization';
import {
  isInlineImage,
  storeInlineImage,
  withStoredImage,
} from '@/utils/avatars';
import { createEntraIdTokenVerifier } from '@/utils/entra-id-token';
import { env } from '@/utils/environment';
import { getUserEmail } from '@/utils/teacher-email';

const logger = getLogger(['chronos', 'auth']);

/**
 * The `Authorization: Bearer <token>` form the aegis door-lock firmware sends.
 * The api-key plugin only reads `x-api-key` by default, so `customAPIKeyGetter`
 * below also accepts this shape.
 */
const BEARER_TOKEN_REGEX = /^Bearer\s+(.+)$/i;

/**
 * The teacher-row write that seeds the email column from the signed-in
 * account. `coalesce` makes the seeded address a fallback: an email already on
 * the teacher row is never overwritten.
 */
function seedTeacherEmail(email: string) {
  return { email: sql`coalesce(${teacher.email}, ${email})` };
}

/**
 * Preview deployments sign in through the production origin: Entra rejects
 * wildcard redirect URIs, and registering one URI per pull request does not
 * scale. Production terminates the real OAuth flow, then hands an encrypted
 * profile back to the preview, which creates the session in its own database.
 *
 * `currentURL` is set explicitly because behind a reverse proxy the request URL
 * is plain HTTP, and this value is what the encrypted profile is redirected to.
 * On production the two origins match, so the plugin stands down and the
 * ordinary callback runs. Without both variables the plugin is not registered.
 */
const oauthProxyPlugin =
  env.oauthProxyUrl && env.oauthProxySecret
    ? [
        oAuthProxy({
          currentURL: env.baseUrl,
          productionURL: env.oauthProxyUrl,
          secret: env.oauthProxySecret,
        }),
      ]
    : [];

const authOptions = {
  account: {
    accountLinking: {
      allowUnlinkingAll: true,
      enabled: true,
      trustedProviders: ['microsoft'],
      updateUserInfoOnLink: true,
    },
  },
  advanced: {
    cookiePrefix: 'filc',
    database: {
      generateId: 'uuid',
    },
  },
  baseURL: env.baseUrl,
  database: drizzleAdapter(db, {
    provider: 'pg',
    // The plugin's `apikey` table must be in the adapter's schema or
    // better-auth's own schema check rejects every api-key call. The rest of
    // the auth tables stay in `authenticationSchema`.
    schema: { ...authenticationSchema, ...apiKeySchema },
  }),
  databaseHooks: {
    session: {
      create: {
        // Link the user account to any teacher row whose email or full name
        // matches. This runs on both registration and login (a session is
        // created either way), so an import carrying teacher emails/names gets
        // reconciled with user accounts over time.
        after: async (session) => {
          try {
            const [linkedUser] = await db
              .select({ email: userTable.email, name: userTable.name })
              .from(userTable)
              .where(eq(userTable.id, session.userId))
              .limit(1);
            if (!linkedUser) {
              return;
            }

            const userEmail = linkedUser.email?.toLowerCase();
            if (userEmail) {
              await db
                .update(teacher)
                .set({
                  ...seedTeacherEmail(userEmail),
                  userId: session.userId,
                })
                .where(
                  and(
                    eq(sql`lower(${teacher.email})`, userEmail),
                    // Never clobber a manual assignment made in the teacher UI.
                    or(
                      isNull(teacher.userId),
                      eq(teacher.userId, session.userId)
                    )
                  )
                );

              // Claim an unlinked legacy WiFi account only on an exact,
              // case-insensitive full-email match. Matching the email's local
              // part instead would let any user whose local part collides with
              // an unclaimed wifi username take over that account, password
              // included.
              const [wifiAccount] = await db
                .update(wifiUser)
                .set({ createdBy: session.userId, userId: session.userId })
                .where(
                  and(
                    eq(sql`lower(${wifiUser.username})`, userEmail),
                    isNull(wifiUser.userId)
                  )
                )
                .returning({ id: wifiUser.id });
              if (wifiAccount) {
                logger.info('Linked user {userId} to wifi account {wifiId}', {
                  userId: session.userId,
                  wifiId: wifiAccount.id,
                });
              }
            }

            const fullName = linkedUser.name?.trim().toLowerCase();
            if (fullName) {
              // Select candidates first and link only when the name resolves
              // to exactly one unlinked/owned teacher row. A name collision
              // (e.g. a student sharing a teacher's name) must not attach the
              // account to the wrong person, so ambiguous matches are skipped.
              const candidates = await db
                .select({ id: teacher.id })
                .from(teacher)
                .where(
                  and(
                    eq(
                      sql`lower(trim(concat(${teacher.firstName}, ' ', ${teacher.lastName})))`,
                      fullName
                    ),
                    or(
                      isNull(teacher.userId),
                      eq(teacher.userId, session.userId)
                    )
                  )
                );
              const [candidate] = candidates;
              if (candidates.length === 1 && candidate) {
                const email = await getUserEmail(session.userId);
                await db
                  .update(teacher)
                  .set({
                    ...(email ? seedTeacherEmail(email) : {}),
                    userId: session.userId,
                  })
                  .where(
                    and(
                      eq(teacher.id, candidate.id),
                      or(
                        isNull(teacher.userId),
                        eq(teacher.userId, session.userId)
                      )
                    )
                  );
              }
            }
          } catch (err) {
            logger.error('Failed to link user to teacher or wifi user', {
              err,
              userId: session.userId,
            });
          }
        },
      },
    },
    user: {
      create: {
        after: async (user) => {
          // Every user owns a preferences row from the start. Creating it
          // lazily leaves a new user with none, and the notification engine
          // could not then tell "no row" from "all toggles on".
          await db
            .insert(userPreferences)
            .values({ userId: user.id })
            .onConflictDoNothing({ target: userPreferences.userId });
        },
        before: async (user, _ctx) => ({
          data: {
            ...(await withStoredImage(user, 'user.create')),
            roles: user.email === env.adminEmail ? ['user', 'admin'] : ['user'],
          },
        }),
      },
      update: {
        // A sign-in can refresh the user row from the provider profile, which
        // carries the same inline image; import that write too so an existing
        // account is repaired instead of re-poisoned.
        before: async (user) =>
          isInlineImage(user.image)
            ? { data: await withStoredImage(user, 'user.update') }
            : undefined,
      },
    },
  },
  emailAndPassword: {
    enabled: false,
  },
  logger: {
    level: env.mode === 'development' ? 'debug' : 'info',
    log: (level, message, ...args) => {
      logger[level]({ message, ...args });
    },
  },
  plugins: [...oauthProxyPlugin],
  secret: env.authSecret,
  socialProviders: {
    microsoft: {
      clientId: env.entraClientId,
      // A proxied environment (a preview) never exchanges a code itself — the
      // proxy origin does — so it runs without an Entra client secret. The
      // provider type still requires a string.
      clientSecret: env.entraClientSecret ?? '',
      enabled: true,
      // `getUserInfo` copies `profile.picture` into `userInfo.image` *after*
      // this hook runs, and `oauthProxy` encrypts the whole raw profile into
      // its redirect URL, so the claim itself has to go: the picture is stored
      // here and only its URL travels, in `image`. Dropping `image` alone would
      // leave the base64 in `profile` and the redirect would outgrow the
      // proxy's header buffer.
      mapProfileToUser: async (profile) => {
        if (!isInlineImage(profile.picture)) {
          return {};
        }

        const image = await storeInlineImage(profile.picture);
        // `picture` is declared required on the profile type, but the claim is
        // what better-auth reads back, so it has to be removed rather than
        // overwritten.
        Reflect.deleteProperty(profile, 'picture');
        return image === null ? {} : { image };
      },
      prompt: env.mode === 'development' ? 'consent' : undefined,
      tenantId: env.entraTenantId,
      // Clients that sign in natively (Mergen) submit an Entra ID token to
      // `/api/auth/sign-in/social`; Better Auth's built-in Microsoft verifier rejects all of
      // them, so the token is verified against the tenant's JWKS here instead.
      verifyIdToken: createEntraIdTokenVerifier({
        clientId: env.entraClientId,
        tenantId: env.entraTenantId,
      }),
    },
  },
  telemetry: {
    enabled: false,
  },
  trustedOrigins: env.trustedOrigins ?? [env.baseUrl],
  user: {
    additionalFields: userAdditionalFields,
  },
} satisfies BetterAuthOptions;

export const auth = betterAuth({
  ...authOptions,
  plugins: [
    ...(authOptions.plugins ?? []),
    // API keys come from better-auth's official plugin, which owns the
    // `apikey` table, hashing (SHA-256), expiry, enable/disable and per-key
    // rate limiting. `enableSessionForAPIKeys` lets a valid key stand in for a
    // session, which is what lets the oRPC middleware treat a key holder like
    // any other caller.
    //
    // `x-api-key` is the plugin's default header; the `Authorization: Bearer`
    // form is added here because the aegis door-lock firmware sends a bearer
    // token, and the plugin has no built-in support for it.
    apiKey({
      customAPIKeyGetter: (ctx) => {
        const headers = ctx.headers;
        if (!headers) {
          return null;
        }
        const bearer = headers.get('authorization');
        if (bearer) {
          const match = BEARER_TOKEN_REGEX.exec(bearer.trim());
          if (match?.[1]) {
            return match[1].trim();
          }
        }
        return headers.get('x-api-key');
      },
      enableSessionForAPIKeys: true,
      // The public timetable and door-lock surfaces are the point of these
      // keys, so a key must not be able to reach the whole API by default.
      // `getUserPermissions` is resolved per owner when a key is created, and
      // the middleware still enforces the route's own permission.
      rateLimit: {
        enabled: true,
        maxRequests: env.apiKeyRateLimitMax,
        timeWindow: env.apiKeyRateLimitWindowMs,
      },
      requireName: true,
    }),
    customSession(async ({ user, session }) => {
      const permissions = await getUserPermissions(user.id);
      const displayName = user.nickname
        ? user.nickname
        : user.name || 'Unknown user';
      return {
        session,
        user: {
          ...user,
          displayName,
          permissions,
        },
      };
    }, authOptions),
  ],
});

export type Session = typeof auth.$Infer.Session;
export type User = (typeof auth.$Infer.Session)['user'];
