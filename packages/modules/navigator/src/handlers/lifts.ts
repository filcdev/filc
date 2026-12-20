import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { ORPCError } from '@orpc/server';
import { asc, eq } from 'drizzle-orm';

import { navigatorBase } from '../base';
import { navigatorLift } from '../server/schema';

export const listLiftsRoute = navigatorBase.lifts.list.handler(async () => {
  const lifts = await db
    .select()
    .from(navigatorLift)
    .orderBy(asc(navigatorLift.name));

  return { items: lifts, total: lifts.length };
});

export const createLiftRoute = navigatorBase.lifts.create
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const [lift] = await db
      .insert(navigatorLift)
      .values({ id: crypto.randomUUID(), ...input })
      .returning();

    if (!lift) {
      throw new ORPCError('INTERNAL', { message: 'Failed to create lift' });
    }

    return lift;
  });

export const updateLiftRoute = navigatorBase.lifts.update
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id, ...payload } = input;

    // An empty patch is a legal (if pointless) request, and Drizzle refuses to
    // build an `update … set` with no values.
    const [lift] =
      Object.keys(payload).length > 0
        ? await db
            .update(navigatorLift)
            .set(payload)
            .where(eq(navigatorLift.id, id))
            .returning()
        : await db.select().from(navigatorLift).where(eq(navigatorLift.id, id));

    if (!lift) {
      throw notFound('Lift not found');
    }

    return lift;
  });

export const deleteLiftRoute = navigatorBase.lifts.delete
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id } = input;

    const [lift] = await db
      .delete(navigatorLift)
      .where(eq(navigatorLift.id, id))
      .returning();

    if (!lift) {
      throw notFound('Lift not found');
    }

    return { id };
  });
