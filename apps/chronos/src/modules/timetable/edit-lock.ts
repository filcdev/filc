import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import { eq } from 'drizzle-orm';

import type { db as Db } from '@/database';
import { db } from '@/database';
import { user } from '@/database/schema/authentication';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import { timetable } from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { conflict, notFound } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'edit-lock']);

const STALE_MS = 2 * 60 * 1000;

type TxOrDb =
  typeof db | Parameters<Parameters<(typeof Db)['transaction']>[0]>[0];

type LockRow = {
  editLockAcquiredAt: Date | null;
  editLockHeartbeatAt: Date | null;
  editLockUserId: string | null;
};

/** A lock with no heartbeat for two minutes may be taken by the next editor. */
export function isEditLockStale(row: LockRow, now = new Date()): boolean {
  return (
    row.editLockUserId !== null &&
    (row.editLockHeartbeatAt === null ||
      now.getTime() - row.editLockHeartbeatAt.getTime() > STALE_MS)
  );
}

async function loadLockState(executor: TxOrDb, timetableId: string) {
  const [row] = await executor
    .select({
      acquiredAt: timetable.editLockAcquiredAt,
      heartbeatAt: timetable.editLockHeartbeatAt,
      userId: timetable.editLockUserId,
      userName: user.name,
    })
    .from(timetable)
    .leftJoin(user, eq(user.id, timetable.editLockUserId))
    .where(eq(timetable.id, timetableId))
    .limit(1);

  if (!row) {
    throw notFound('Timetable not found');
  }

  return {
    acquiredAt: row.userId ? row.acquiredAt : null,
    locked: row.userId !== null,
    stale:
      row.userId !== null &&
      (row.heartbeatAt === null ||
        Date.now() - row.heartbeatAt.getTime() > STALE_MS),
    userId: row.userId,
    userName: row.userName,
  };
}

async function lockRow(
  executor: TxOrDb,
  timetableId: string
): Promise<typeof timetable.$inferSelect> {
  const [row] = await executor
    .select()
    .from(timetable)
    .where(eq(timetable.id, timetableId))
    .for('update');

  if (!row) {
    throw notFound('Timetable not found');
  }
  return row;
}

export const lock = base.timetable.timetables.lock
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, errors, input }) => {
    const userId = context.user?.id;
    if (!userId) {
      throw conflict('The edit lock is not held by you');
    }

    return db.transaction(async (tx) => {
      const row = await lockRow(tx, input.id);
      if (row.status !== 'draft') {
        throw conflict('Only a draft timetable can be edited');
      }

      const now = new Date();
      if (row.editLockUserId === userId) {
        await tx
          .update(timetable)
          .set({ editLockHeartbeatAt: now })
          .where(eq(timetable.id, input.id));
        return loadLockState(tx, input.id);
      }

      if (row.editLockUserId !== null && !isEditLockStale(row, now)) {
        const state = await loadLockState(tx, input.id);
        throw errors.CONFLICT({
          data: { acquiredAt: state.acquiredAt, userName: state.userName },
          message: 'The timetable is locked by another user',
        });
      }

      await tx
        .update(timetable)
        .set({
          editLockAcquiredAt: now,
          editLockHeartbeatAt: now,
          editLockUserId: userId,
        })
        .where(eq(timetable.id, input.id));

      await recordActivity(
        context,
        {
          action: 'lock',
          entityId: input.id,
          entityType: 'timetable',
          metadata: { previousUserId: row.editLockUserId },
        },
        tx
      );

      logger.info('edit lock acquired', {
        previousUserId: row.editLockUserId,
        requestId: context.requestId,
        timetableId: input.id,
        userId,
      });

      return loadLockState(tx, input.id);
    });
  });

export const heartbeat = base.timetable.timetables.heartbeat
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const userId = context.user?.id;
    if (!userId) {
      throw conflict('The edit lock is not held by you');
    }

    return db.transaction(async (tx) => {
      const row = await lockRow(tx, input.id);
      if (row.status !== 'draft') {
        throw conflict('Only a draft timetable can be edited');
      }
      if (row.editLockUserId !== userId) {
        throw conflict('The edit lock is not held by you');
      }

      await tx
        .update(timetable)
        .set({ editLockHeartbeatAt: new Date() })
        .where(eq(timetable.id, input.id));

      logger.debug('edit lock heartbeat', {
        requestId: context.requestId,
        timetableId: input.id,
        userId,
      });

      return loadLockState(tx, input.id);
    });
  });

export const unlock = base.timetable.timetables.unlock
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) =>
    db.transaction(async (tx) => {
      const userId = context.user?.id;
      const row = await lockRow(tx, input.id);

      if (userId && row.editLockUserId === userId) {
        await tx
          .update(timetable)
          .set({
            editLockAcquiredAt: null,
            editLockHeartbeatAt: null,
            editLockUserId: null,
          })
          .where(eq(timetable.id, input.id));

        await recordActivity(
          context,
          {
            action: 'unlock',
            entityId: input.id,
            entityType: 'timetable',
            metadata: { userId },
          },
          tx
        );

        logger.info('edit lock released', {
          requestId: context.requestId,
          timetableId: input.id,
          userId,
        });
      }

      return loadLockState(tx, input.id);
    })
  );

export const forceUnlock = base.timetable.timetables.forceUnlock
  .use(requireAuthorization(permissions.timetablePublish))
  .handler(async ({ context, input }) =>
    db.transaction(async (tx) => {
      const row = await lockRow(tx, input.id);

      if (row.editLockUserId !== null) {
        const previousUserId = row.editLockUserId;
        await tx
          .update(timetable)
          .set({
            editLockAcquiredAt: null,
            editLockHeartbeatAt: null,
            editLockUserId: null,
          })
          .where(eq(timetable.id, input.id));

        await recordActivity(
          context,
          {
            action: 'force-unlock',
            entityId: input.id,
            entityType: 'timetable',
            metadata: { previousUserId, userId: context.user?.id ?? null },
          },
          tx
        );

        logger.warn('edit lock force-unlocked', {
          previousUserId,
          requestId: context.requestId,
          timetableId: input.id,
          userId: context.user?.id ?? null,
        });
      }

      return loadLockState(tx, input.id);
    })
  );
