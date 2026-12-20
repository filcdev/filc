import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { ORPCError } from '@orpc/server';
import { asc, eq } from 'drizzle-orm';

import { navigatorBase } from '../base';
import { navigatorStair } from '../server/schema';

export const listStairsRoute = navigatorBase.stairs.list.handler(async () => {
  const stairs = await db
    .select()
    .from(navigatorStair)
    .orderBy(asc(navigatorStair.name));

  return { items: stairs, total: stairs.length };
});

export const createStairRoute = navigatorBase.stairs.create
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const [stair] = await db
      .insert(navigatorStair)
      .values({ id: crypto.randomUUID(), ...input })
      .returning();

    if (!stair) {
      throw new ORPCError('INTERNAL', { message: 'Failed to create stair' });
    }

    return stair;
  });

export const updateStairRoute = navigatorBase.stairs.update
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id, ...payload } = input;

    // An empty patch is a legal (if pointless) request, and Drizzle refuses to
    // build an `update … set` with no values.
    const [stair] =
      Object.keys(payload).length > 0
        ? await db
            .update(navigatorStair)
            .set(payload)
            .where(eq(navigatorStair.id, id))
            .returning()
        : await db
            .select()
            .from(navigatorStair)
            .where(eq(navigatorStair.id, id));

    if (!stair) {
      throw notFound('Staircase not found');
    }

    return stair;
  });

export const deleteStairRoute = navigatorBase.stairs.delete
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id } = input;

    const [stair] = await db
      .delete(navigatorStair)
      .where(eq(navigatorStair.id, id))
      .returning();

    if (!stair) {
      throw notFound('Staircase not found');
    }

    return { id };
  });
