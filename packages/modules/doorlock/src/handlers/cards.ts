import { recordActivity, withAuditCommit } from '@filcdev/kernel/audit';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { diffActivity } from '@filcdev/kernel/values';
import { ORPCError } from '@orpc/server';
import { eq, sql } from 'drizzle-orm';

import { doorlockBase as base } from '../base';
import { card } from '../server/schema';
import {
  type DoorlockCardWithRelations,
  fetchCardById,
  fetchCards,
  migrateAuditLogsForNewCard,
  replaceCardDevices,
} from '../utils/cards';
import { syncDevicesByIds } from '../utils/device-sync';

const assertCardExists = (cardRecord?: DoorlockCardWithRelations | null) => {
  if (!cardRecord) {
    throw notFound('Card not found');
  }
  return cardRecord;
};

export const listCards = base.cards.list
  .use(requireAuthorization(permissions.doorlockCardsRead))
  .handler(async () => {
    const cards = await fetchCards();

    return { items: cards, total: cards.length };
  });

export const listDoorlockUsers = base.cards.users
  .use(requireAuthorization(permissions.doorlockCardsWrite))
  .handler(async () => {
    const usersList = await db
      .select({
        email: user.email,
        id: user.id,
        name: user.name,
        nickname: user.nickname,
      })
      .from(user)
      .orderBy(sql`coalesce(${user.nickname}, ${user.name})`);

    return { items: usersList, total: usersList.length };
  });

export const createCard = base.cards.create
  .use(requireAuthorization(permissions.doorlockCardsWrite))
  .handler(async ({ context, input: payload }) => {
    const cardId = await withAuditCommit(() =>
      db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(card)
          .values({
            cardData: payload.cardData,
            enabled: payload.enabled,
            frozen: payload.frozen,
            name: payload.name,
            userId: payload.userId ?? null,
          })
          .returning({ id: card.id });

        if (!inserted) {
          throw new ORPCError('INTERNAL', {
            message: 'Failed to create card',
          });
        }

        await replaceCardDevices(tx, inserted.id, payload.authorizedDeviceIds);
        if (payload.userId) {
          await migrateAuditLogsForNewCard(
            tx,
            inserted.id,
            payload.userId,
            payload.cardData
          );
        }

        // Never record cardData — it is the card secret.
        await recordActivity(
          context,
          {
            action: 'create',
            entityId: inserted.id,
            entityType: 'card',
            metadata: {
              enabled: payload.enabled,
              frozen: payload.frozen,
              name: payload.name,
              userId: payload.userId ?? null,
            },
          },
          tx
        );

        return inserted.id;
      })
    );

    const createdCard = assertCardExists(await fetchCardById(cardId));

    await syncDevicesByIds(
      createdCard.authorizedDevices.map(
        (authorizedDevice) => authorizedDevice.id
      )
    );

    return createdCard;
  });

export const updateCard = base.cards.update
  .use(requireAuthorization(permissions.doorlockCardsWrite))
  .handler(async ({ context, input }) => {
    const { id: cardId, ...payload } = input;

    const existing = assertCardExists(await fetchCardById(cardId));

    await withAuditCommit(() =>
      db.transaction(async (tx) => {
        const [updated] = await tx
          .update(card)
          .set({
            enabled: payload.enabled,
            frozen: payload.frozen,
            name: payload.name,
            userId: payload.userId ?? null,
          })
          .where(eq(card.id, cardId))
          .returning({ id: card.id });

        if (!updated) {
          throw notFound('Card not found');
        }

        await replaceCardDevices(tx, cardId, payload.authorizedDeviceIds);

        // Never record cardData/card_uid — the card secret. Only diff the
        // non-secret fields this call touched.
        const before = {
          authorizedDeviceIds: existing.authorizedDevices.map(
            (authorizedDevice) => authorizedDevice.id
          ),
          enabled: existing.enabled,
          frozen: existing.frozen,
          name: existing.name,
          userId: existing.userId,
        };
        const diff = diffActivity(
          before,
          { ...before, ...payload },
          Object.keys(before)
        );
        if (diff) {
          await recordActivity(
            context,
            {
              action: 'update',
              entityId: cardId,
              entityType: 'card',
              metadata: diff,
            },
            tx
          );
        }
      })
    );

    const updatedCard = assertCardExists(await fetchCardById(cardId));

    await syncDevicesByIds(
      updatedCard.authorizedDevices.map(
        (authorizedDevice) => authorizedDevice.id
      )
    );

    return updatedCard;
  });

export const deleteCard = base.cards.delete
  .use(requireAuthorization(permissions.doorlockCardsWrite))
  .handler(async ({ context, input }) => {
    const cardId = input.id;

    const existingCard = await fetchCardById(cardId);
    if (!existingCard) {
      throw notFound('Card not found');
    }
    const [deleted] = await db
      .delete(card)
      .where(eq(card.id, cardId))
      .returning({ id: card.id });

    if (!deleted) {
      throw notFound('Card not found');
    }

    await recordActivity(context, {
      action: 'delete',
      entityId: cardId,
      entityType: 'card',
    });

    await syncDevicesByIds(
      existingCard.authorizedDevices.map(
        (authorizedDevice) => authorizedDevice.id
      )
    );

    return deleted;
  });
