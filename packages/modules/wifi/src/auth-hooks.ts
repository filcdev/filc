import { registerAuthHook } from '@filcdev/kernel/auth-hooks';
import { user as userTable } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { isModuleEnabledFresh } from '@filcdev/kernel/module';
import { getLogger } from '@logtape/logtape';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { wifiUser } from './server/schema';

const logger = getLogger(['chronos', 'auth', 'wifi']);

/**
 * Claim an unlinked legacy WiFi account only on an exact, case-insensitive
 * full-email match. Matching the email's local part instead would let any
 * user whose local part collides with an unclaimed wifi username take over
 * that account, password included.
 */
async function linkWifiAccountForSession(session: { userId: string }) {
  if (!(await isModuleEnabledFresh('wifi'))) {
    return;
  }

  const [linkedUser] = await db
    .select({ email: userTable.email })
    .from(userTable)
    .where(eq(userTable.id, session.userId))
    .limit(1);
  const userEmail = linkedUser?.email?.toLowerCase();
  if (!userEmail) {
    return;
  }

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

export function registerWifiAuthHooks(): () => void {
  return registerAuthHook('session.create.after', linkWifiAccountForSession);
}
