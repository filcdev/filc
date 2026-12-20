import { registerAuthHook } from '@filcdev/kernel/auth-hooks';
import { user as userTable } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { isModuleEnabledFresh } from '@filcdev/kernel/module';
import { getLogger } from '@logtape/logtape';
import { and, eq, isNull, or, sql } from 'drizzle-orm';

import { teacher } from './server/schema';

const logger = getLogger(['chronos', 'auth', 'school']);

/**
 * The teacher-row write that seeds the email column from the signed-in
 * account. `coalesce` makes the seeded address a fallback: an email already on
 * the teacher row is never overwritten.
 */
function seedTeacherEmail(email: string) {
  return { email: sql`coalesce(${teacher.email}, ${email})` };
}

async function getUserEmail(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ email: userTable.email })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  return row?.email?.toLowerCase() ?? null;
}

/**
 * Link the user account to any teacher row whose email or full name matches.
 * Runs on both registration and login (a session is created either way), so an
 * import carrying teacher emails/names gets reconciled over time.
 */
async function linkTeacherForSession(session: { userId: string }) {
  if (!(await isModuleEnabledFresh('school'))) {
    return;
  }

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
          or(isNull(teacher.userId), eq(teacher.userId, session.userId))
        )
      );
  }

  const fullName = linkedUser.name?.trim().toLowerCase();
  if (!fullName) {
    return;
  }

  // Select candidates first and link only when the name resolves to exactly
  // one unlinked/owned teacher row. A name collision (e.g. a student sharing a
  // teacher's name) must not attach the account to the wrong person.
  const candidates = await db
    .select({ id: teacher.id })
    .from(teacher)
    .where(
      and(
        eq(
          sql`lower(trim(concat(${teacher.firstName}, ' ', ${teacher.lastName})))`,
          fullName
        ),
        or(isNull(teacher.userId), eq(teacher.userId, session.userId))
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
          or(isNull(teacher.userId), eq(teacher.userId, session.userId))
        )
      );
  }

  logger.debug('Checked teacher link for session user', {
    userId: session.userId,
  });
}

export function registerSchoolAuthHooks(): () => void {
  return registerAuthHook('session.create.after', linkTeacherForSession);
}
