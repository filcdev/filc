import { recordActivity } from '@filcdev/kernel/audit';
import { getUserPermissionsBulk } from '@filcdev/kernel/authorization';
import type { ChronosContext } from '@filcdev/kernel/context';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { diffActivity } from '@filcdev/kernel/values';
import { implement } from '@orpc/server';
import { arrayContains, count, desc, eq, ilike, or } from 'drizzle-orm';

import { usersContract } from './contract';

const base = implement(usersContract).$context<ChronosContext>();

export const listUsers = base.list
  .use(requireAuthorization(permissions.usersRead))
  .handler(async ({ input }) => {
    const { limit, offset, role, search } = input;

    const whereClause = or(
      search
        ? or(
            ilike(user.name, `%${search}%`),
            ilike(user.email, `%${search}%`),
            ilike(user.nickname, `%${search}%`)
          )
        : undefined,
      role ? arrayContains(user.roles, [role]) : undefined
    );

    const usersQuery = await db
      .select()
      .from(user)
      .where(whereClause)
      .limit(limit)
      .offset(offset)
      .orderBy(desc(user.createdAt));

    const permissionsByUser = await getUserPermissionsBulk(
      usersQuery.map((u) => u.id)
    );

    const users = usersQuery.map((u) => ({
      ...u,
      displayName: u.nickname ? u.nickname : u.name || 'Unknown user',
      permissions: permissionsByUser.get(u.id) ?? [],
    }));

    const [countResult] = await db
      .select({ count: count() })
      .from(user)
      .where(whereClause);

    return { items: users, total: countResult?.count ?? 0 };
  });

export const updateUser = base.update
  .use(requireAuthorization(permissions.usersManage))
  .handler(async ({ context, input }) => {
    const { id: userId, cohortId, nickname, roles } = input;

    const [before] = await db
      .select({
        cohortId: user.cohortId,
        nickname: user.nickname,
        roles: user.roles,
      })
      .from(user)
      .where(eq(user.id, userId));

    const [updatedUser] = await db
      .update(user)
      .set({
        ...(cohortId === undefined ? {} : { cohortId }),
        ...(nickname === undefined ? {} : { nickname }),
        ...(roles === undefined ? {} : { roles }),
      })
      .where(eq(user.id, userId))
      .returning();

    if (!updatedUser) {
      throw notFound('User not found');
    }

    if (before) {
      const diff = diffActivity(before, { cohortId, nickname, roles }, [
        'cohortId',
        'nickname',
        'roles',
      ]);
      if (diff) {
        await recordActivity(context, {
          action: 'update',
          entityId: userId,
          entityType: 'user',
          metadata: diff,
        });
      }
    }

    const permissionsByUser = await getUserPermissionsBulk([updatedUser.id]);

    return {
      ...updatedUser,
      displayName: updatedUser.nickname
        ? updatedUser.nickname
        : updatedUser.name || 'Unknown user',
      permissions: permissionsByUser.get(updatedUser.id) ?? [],
    };
  });
