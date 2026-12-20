import { recordActivity, withAuditCommit } from '@filcdev/kernel/audit';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { badRequest, notFound } from '@filcdev/kernel/http';
import { diffActivity } from '@filcdev/kernel/values';
import {
  cancelPendingNotification,
  dispatchPendingNotification,
} from '@filcdev/module-notifications/public';
import { ORPCError } from '@orpc/server';
import { and, count, eq, gte, lte, type SQL, sql } from 'drizzle-orm';

import { newsBase } from '../base';
import type { DateRangeUpdateBodyInput } from '../schemas';
import { systemMessage, systemMessageCohortMtm } from '../server/schema';
import { cohortVisibilityCondition, validateCohortIds } from '../utils/cohort';
import { authorSelect } from '../utils/shared';

export const listSystemMessages = newsBase.systemMessages.list.handler(
  async ({ context, input }) => {
    const { limit, offset, includeExpired } = input;
    const userCohortId = context.user?.cohortId;

    const now = new Date();
    const conditions: SQL[] = [];

    if (!includeExpired) {
      conditions.push(lte(systemMessage.validFrom, now));
      conditions.push(gte(systemMessage.validUntil, now));
    }

    // A message with no cohort rows is global; a targeted one is only visible
    // to its cohorts, so a viewer without a cohort sees global ones only.
    conditions.push(
      cohortVisibilityCondition(
        systemMessageCohortMtm,
        systemMessageCohortMtm.systemMessageId,
        systemMessage.id,
        systemMessageCohortMtm.cohortId,
        userCohortId
      )
    );

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, totalResult] = await Promise.all([
      db
        .select({
          author: authorSelect,
          authorId: systemMessage.authorId,
          content: systemMessage.content,
          createdAt: systemMessage.createdAt,
          id: systemMessage.id,
          title: systemMessage.title,
          updatedAt: systemMessage.updatedAt,
          validFrom: systemMessage.validFrom,
          validUntil: systemMessage.validUntil,
        })
        .from(systemMessage)
        .leftJoin(user, eq(systemMessage.authorId, user.id))
        .where(where)
        .orderBy(sql`${systemMessage.validFrom} DESC`)
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(systemMessage).where(where),
    ]);

    const itemIds = items.map((i) => i.id);
    const cohortMappings =
      itemIds.length > 0
        ? await db
            .select()
            .from(systemMessageCohortMtm)
            .where(sql`${systemMessageCohortMtm.systemMessageId} IN ${itemIds}`)
        : [];

    const data = items.map((item) => ({
      ...item,
      cohortIds: cohortMappings
        .filter((m) => m.systemMessageId === item.id)
        .map((m) => m.cohortId),
    }));

    return { items: data, total: totalResult[0]?.count ?? 0 };
  }
);

export const getSystemMessage = newsBase.systemMessages.get.handler(
  async ({ input }) => {
    const { id } = input;

    const [item] = await db
      .select({
        author: authorSelect,
        authorId: systemMessage.authorId,
        content: systemMessage.content,
        createdAt: systemMessage.createdAt,
        id: systemMessage.id,
        title: systemMessage.title,
        updatedAt: systemMessage.updatedAt,
        validFrom: systemMessage.validFrom,
        validUntil: systemMessage.validUntil,
      })
      .from(systemMessage)
      .leftJoin(user, eq(systemMessage.authorId, user.id))
      .where(eq(systemMessage.id, id));

    if (!item) {
      throw notFound('System message not found');
    }

    const cohortIds = (
      await db
        .select()
        .from(systemMessageCohortMtm)
        .where(eq(systemMessageCohortMtm.systemMessageId, id))
    ).map((m) => m.cohortId);

    return { ...item, cohortIds };
  }
);

export const createSystemMessage = newsBase.systemMessages.create
  .use(requireAuthorization(permissions.systemMessagesManage))
  .handler(async ({ context, input }) => {
    const body = input;
    const authorId = context.session.userId;

    if (body.cohortIds && body.cohortIds.length > 0) {
      await validateCohortIds(body.cohortIds);
    }

    // Row and cohort links are one unit: a failure between them leaves a
    // message with no targeting, i.e. visible to every cohort.
    const created = await withAuditCommit(() =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .insert(systemMessage)
          .values({
            authorId,
            content: body.content,
            title: body.title,
            validFrom: body.validFrom,
            validUntil: body.validUntil,
          })
          .returning();

        if (!row) {
          throw new ORPCError('INTERNAL', {
            message: 'Failed to create system message',
          });
        }

        if (body.cohortIds && body.cohortIds.length > 0) {
          await tx.insert(systemMessageCohortMtm).values(
            body.cohortIds.map((cohortId) => ({
              cohortId,
              systemMessageId: row.id,
            }))
          );
        }

        await recordActivity(
          context,
          {
            action: 'create',
            entityId: row.id,
            entityType: 'systemMessage',
            metadata: { title: row.title },
          },
          tx
        );

        return row;
      })
    );

    await dispatchPendingNotification(created.id, 'system_message', {
      cohortIds: body.cohortIds ?? [],
      title: body.title,
    });

    return { ...created, cohortIds: body.cohortIds ?? [] };
  });

export const updateSystemMessage = newsBase.systemMessages.update
  .use(requireAuthorization(permissions.systemMessagesManage))
  .handler(async ({ context, input }) => {
    const { id } = input;
    const body: DateRangeUpdateBodyInput = input;

    const [existing] = await db
      .select()
      .from(systemMessage)
      .where(eq(systemMessage.id, id));

    if (!existing) {
      throw notFound('System message not found');
    }

    const validFrom = body.validFrom ?? existing.validFrom;
    const validUntil = body.validUntil ?? existing.validUntil;
    if (validUntil <= validFrom) {
      throw badRequest('validUntil must be after validFrom');
    }

    if (body.cohortIds && body.cohortIds.length > 0) {
      await validateCohortIds(body.cohortIds);
    }

    cancelPendingNotification(id, 'system_message');

    const updateData: Record<string, unknown> = {};
    if (body.title !== undefined) {
      updateData.title = body.title;
    }
    if (body.content !== undefined) {
      updateData.content = body.content;
    }
    if (body.validFrom !== undefined) {
      updateData.validFrom = body.validFrom;
    }
    if (body.validUntil !== undefined) {
      updateData.validUntil = body.validUntil;
    }

    const [updated] = await db
      .update(systemMessage)
      .set(updateData)
      .where(eq(systemMessage.id, id))
      .returning();
    if (!updated) {
      throw notFound('System message not found');
    }

    // Only the fields this PATCH touched, judged against the pre-update row.
    const diff = diffActivity(
      existing,
      body,
      ['content', 'title', 'validFrom', 'validUntil'],
      body.cohortIds === undefined
        ? undefined
        : {
            after: { cohortIds: body.cohortIds },
            before: {
              cohortIds: (
                await db
                  .select({ cohortId: systemMessageCohortMtm.cohortId })
                  .from(systemMessageCohortMtm)
                  .where(eq(systemMessageCohortMtm.systemMessageId, id))
              ).map((m) => m.cohortId),
            },
          }
    );
    if (diff) {
      await recordActivity(context, {
        action: 'update',
        entityId: id,
        entityType: 'systemMessage',
        metadata: diff,
      });
    }

    if (body.cohortIds !== undefined) {
      // Clear-then-reinsert must not be observable half-done: a failure between
      // the two leaves the message with no targeting, i.e. visible to everyone.
      await db.transaction(async (tx) => {
        await tx
          .delete(systemMessageCohortMtm)
          .where(eq(systemMessageCohortMtm.systemMessageId, id));

        if (body.cohortIds && body.cohortIds.length > 0) {
          await tx.insert(systemMessageCohortMtm).values(
            body.cohortIds.map((cohortId) => ({
              cohortId,
              systemMessageId: id,
            }))
          );
        }
      });
    }

    const cohortIds =
      body.cohortIds ??
      (
        await db
          .select()
          .from(systemMessageCohortMtm)
          .where(eq(systemMessageCohortMtm.systemMessageId, id))
      ).map((m) => m.cohortId);

    await dispatchPendingNotification(id, 'system_message', {
      cohortIds,
      title: updated.title,
    });

    return { ...updated, cohortIds };
  });

export const deleteSystemMessage = newsBase.systemMessages.delete
  .use(requireAuthorization(permissions.systemMessagesManage))
  .handler(async ({ context, input }) => {
    const { id } = input;

    const [deleted] = await db
      .delete(systemMessage)
      .where(eq(systemMessage.id, id))
      .returning();

    if (!deleted) {
      throw notFound('System message not found');
    }

    cancelPendingNotification(id, 'system_message');

    await recordActivity(context, {
      action: 'delete',
      entityId: id,
      entityType: 'systemMessage',
    });

    return { id };
  });
