import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { ORPCError } from '@orpc/server';
import { asc, eq } from 'drizzle-orm';

import { navigatorBase } from '../base';
import { navigatorCorridor } from '../server/schema';

export const listCorridorsRoute = navigatorBase.corridors.list.handler(
  async () => {
    const corridors = await db
      .select()
      .from(navigatorCorridor)
      .orderBy(asc(navigatorCorridor.name));

    return { items: corridors, total: corridors.length };
  }
);

export const createCorridorRoute = navigatorBase.corridors.create
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const [corridor] = await db
      .insert(navigatorCorridor)
      .values({ id: crypto.randomUUID(), ...input })
      .returning();

    if (!corridor) {
      throw new ORPCError('INTERNAL', {
        message: 'Failed to create corridor',
      });
    }

    return corridor;
  });

export const updateCorridorRoute = navigatorBase.corridors.update
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id, ...payload } = input;

    // An empty patch is a legal (if pointless) request, and Drizzle refuses to
    // build an `update … set` with no values.
    const [corridor] =
      Object.keys(payload).length > 0
        ? await db
            .update(navigatorCorridor)
            .set(payload)
            .where(eq(navigatorCorridor.id, id))
            .returning()
        : await db
            .select()
            .from(navigatorCorridor)
            .where(eq(navigatorCorridor.id, id));

    if (!corridor) {
      throw notFound('Corridor not found');
    }

    return corridor;
  });

export const deleteCorridorRoute = navigatorBase.corridors.delete
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id } = input;

    const [corridor] = await db
      .delete(navigatorCorridor)
      .where(eq(navigatorCorridor.id, id))
      .returning();

    if (!corridor) {
      throw notFound('Corridor not found');
    }

    return { id };
  });
