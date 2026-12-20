import type { AuditActorType, AuditOutcome } from '@filcdev/kernel/audit';
import type { ChronosContext } from '@filcdev/kernel/context';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { andAll } from '@filcdev/kernel/database/and-all';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { implement } from '@orpc/server';
import { count, desc, eq, gte, ilike, lte, or, type SQL } from 'drizzle-orm';

import { activityLogContract } from './contract';
import { activityLog } from './server/schema';

const base = implement(activityLogContract).$context<ChronosContext>();

export type ActivityLogEntry = Omit<
  typeof activityLog.$inferSelect,
  'actorType' | 'outcome'
> & {
  actor: {
    email: string | null;
    id: string;
    name: string | null;
    nickname: string | null;
  } | null;
  actorType: AuditActorType;
  outcome: AuditOutcome;
};

export const listActivityLog = base.list
  .use(requireAuthorization(permissions.activityLogRead))
  .handler(async ({ input: query }) => {
    const filters: SQL<unknown>[] = [];

    if (query.actorId) {
      filters.push(eq(activityLog.actorId, query.actorId));
    }
    if (query.actorType) {
      filters.push(eq(activityLog.actorType, query.actorType));
    }
    if (query.action) {
      filters.push(eq(activityLog.action, query.action));
    }
    if (query.entityType) {
      filters.push(eq(activityLog.entityType, query.entityType));
    }
    if (query.outcome) {
      filters.push(eq(activityLog.outcome, query.outcome));
    }
    if (query.requestId) {
      filters.push(eq(activityLog.requestId, query.requestId));
    }
    if (query.source) {
      filters.push(eq(activityLog.source, query.source));
    }
    if (query.from) {
      filters.push(gte(activityLog.createdAt, query.from));
    }
    if (query.to) {
      filters.push(lte(activityLog.createdAt, query.to));
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      const search = or(
        ilike(activityLog.action, pattern),
        ilike(activityLog.entityType, pattern),
        ilike(activityLog.entityId, pattern),
        ilike(activityLog.source, pattern),
        ilike(user.name, pattern),
        ilike(user.nickname, pattern),
        ilike(user.email, pattern)
      );
      if (search) {
        filters.push(search);
      }
    }
    const where = andAll(filters);

    // `total` is the unpaged count, like every other list endpoint.
    const [rows, total] = await Promise.all([
      db
        .select({
          action: activityLog.action,
          actorEmail: user.email,
          actorId: activityLog.actorId,
          actorName: user.name,
          actorNickname: user.nickname,
          actorType: activityLog.actorType,
          createdAt: activityLog.createdAt,
          entityId: activityLog.entityId,
          entityType: activityLog.entityType,
          id: activityLog.id,
          ipAddress: activityLog.ipAddress,
          metadata: activityLog.metadata,
          outcome: activityLog.outcome,
          requestId: activityLog.requestId,
          source: activityLog.source,
          userAgent: activityLog.userAgent,
        })
        .from(activityLog)
        .leftJoin(user, eq(activityLog.actorId, user.id))
        .where(where)
        .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
        .limit(query.limit)
        .offset(query.offset),
      db
        .select({ count: count() })
        .from(activityLog)
        .leftJoin(user, eq(activityLog.actorId, user.id))
        .where(where),
    ]);

    const items: ActivityLogEntry[] = rows.map((row) => ({
      action: row.action,
      actor: row.actorId
        ? {
            email: row.actorEmail ?? null,
            id: row.actorId,
            name: row.actorName ?? null,
            nickname: row.actorNickname ?? null,
          }
        : null,
      actorId: row.actorId,
      actorType: row.actorType as ActivityLogEntry['actorType'],
      createdAt: row.createdAt,
      entityId: row.entityId,
      entityType: row.entityType,
      id: row.id,
      ipAddress: row.ipAddress,
      metadata: row.metadata,
      outcome: row.outcome as ActivityLogEntry['outcome'],
      requestId: row.requestId,
      source: row.source,
      userAgent: row.userAgent,
    }));

    return { items, total: total[0]?.count ?? 0 };
  });

export const activityLogRouter = {
  list: listActivityLog,
};
