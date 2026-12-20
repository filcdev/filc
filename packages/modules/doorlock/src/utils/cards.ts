import { user } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { getLogger } from '@logtape/logtape';
import dayjs from 'dayjs';
import type { SQL } from 'drizzle-orm';
import { count, desc, eq, lt } from 'drizzle-orm';

import {
  auditLog,
  card,
  cardDevice,
  device,
  deviceHealth,
} from '../server/schema';

const logger = getLogger(['chronos', 'doorlock', 'cards']);

type CardRecord = typeof card.$inferSelect;
type DeviceSummary = Pick<typeof device.$inferSelect, 'id' | 'name'>;
type OwnerSummary = Pick<
  typeof user.$inferSelect,
  'id' | 'name' | 'email' | 'nickname'
>;

export type DoorlockCardWithRelations = CardRecord & {
  authorizedDevices: DeviceSummary[];
  owner: OwnerSummary | null;
};

export type CardRow = {
  cardCreatedAt: Date;
  cardData: string;
  cardEnabled: boolean;
  cardFrozen: boolean;
  cardId: string;
  cardName: string;
  cardUpdatedAt: Date;
  cardUserId: string | null;
  deviceId: string | null;
  deviceName: string | null;
  ownerEmail: string | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerNickname: string | null;
};

const sanitizeDeviceIds = (ids: string[]) => Array.from(new Set(ids));

export const cardRowSelection = {
  cardCreatedAt: card.createdAt,
  cardData: card.cardData,
  cardEnabled: card.enabled,
  cardFrozen: card.frozen,
  cardId: card.id,
  cardName: card.name,
  cardUpdatedAt: card.updatedAt,
  cardUserId: card.userId,
  deviceId: device.id,
  deviceName: device.name,
  ownerEmail: user.email,
  ownerId: user.id,
  ownerName: user.name,
  ownerNickname: user.nickname,
};

const buildCardRecord = (row: CardRow): DoorlockCardWithRelations => ({
  authorizedDevices: [],
  cardData: row.cardData,
  createdAt: row.cardCreatedAt,
  enabled: row.cardEnabled,
  frozen: row.cardFrozen,
  id: row.cardId,
  name: row.cardName,
  owner: row.ownerId
    ? {
        email: row.ownerEmail ?? 'Unknown email',
        id: row.ownerId,
        name: row.ownerName ?? 'Unknown user',
        nickname: row.ownerNickname,
      }
    : null,
  updatedAt: row.cardUpdatedAt,
  userId: row.cardUserId,
});

const appendDeviceToCard = (
  cardRecord: DoorlockCardWithRelations,
  row: CardRow
) => {
  if (!row.deviceId) {
    return;
  }
  const alreadyAdded = cardRecord.authorizedDevices.some(
    (authorizedDevice) => authorizedDevice.id === row.deviceId
  );
  if (!alreadyAdded) {
    cardRecord.authorizedDevices.push({
      id: row.deviceId,
      name: row.deviceName ?? 'Unknown device',
    });
  }
};

export function mapRowsToCards(rows: CardRow[]): DoorlockCardWithRelations[] {
  const map = new Map<string, DoorlockCardWithRelations>();

  for (const row of rows) {
    if (!map.has(row.cardId)) {
      map.set(row.cardId, buildCardRecord(row));
    }

    const existing = map.get(row.cardId);
    if (!existing) {
      continue;
    }
    appendDeviceToCard(existing, row);
  }

  return Array.from(map.values());
}

export async function fetchCards(
  whereClause?: SQL<unknown>
): Promise<DoorlockCardWithRelations[]> {
  const rows = await db
    .select(cardRowSelection)
    .from(card)
    .leftJoin(cardDevice, eq(cardDevice.cardId, card.id))
    .leftJoin(device, eq(cardDevice.deviceId, device.id))
    .leftJoin(user, eq(card.userId, user.id))
    .where(whereClause)
    .orderBy(desc(card.updatedAt));

  return mapRowsToCards(rows);
}

export async function fetchCardById(
  cardId: string
): Promise<DoorlockCardWithRelations | undefined> {
  const [single] = await fetchCards(eq(card.id, cardId));
  return single;
}

type CardDbExecutor = Pick<typeof db, 'delete' | 'insert' | 'update'>;

export async function replaceCardDevices(
  tx: CardDbExecutor,
  cardId: string,
  deviceIds: string[]
) {
  await tx.delete(cardDevice).where(eq(cardDevice.cardId, cardId));

  const sanitized = sanitizeDeviceIds(deviceIds);
  if (!sanitized.length) {
    return;
  }

  await tx.insert(cardDevice).values(
    sanitized.map((deviceId) => ({
      cardId,
      deviceId,
    }))
  );
}

export async function migrateAuditLogsForNewCard(
  tx: CardDbExecutor,
  newCardId: string,
  userId: string,
  cardData: string
) {
  await tx
    .update(auditLog)
    .set({ cardId: newCardId, userId })
    .where(eq(auditLog.cardData, cardData));
}

export async function cleanUpOldDeviceAuditLogs() {
  logger.info('Starting cleanup of old device health and audit logs');
  const sixtyDaysAgo = dayjs().subtract(60, 'day').toDate();
  const oneEightyDaysAgo = dayjs().subtract(180, 'day').toDate();

  // delete deviceHealth logs older than 60 days
  const [deviceHealthDeleted] = await db
    .delete(deviceHealth)
    .where(lt(deviceHealth.timestamp, sixtyDaysAgo))
    .returning({
      count: count(),
    });

  logger.debug(
    `Deleted ${deviceHealthDeleted?.count} old deviceHealth entries`,
    {
      deletedCount: deviceHealthDeleted?.count ?? 0,
    }
  );

  // delete auditLog entries older than 180 days
  const [auditLogDeleted] = await db
    .delete(auditLog)
    .where(lt(auditLog.timestamp, oneEightyDaysAgo))
    .returning({
      count: count(),
    });

  logger.debug(`Deleted ${auditLogDeleted?.count} old auditLog entries`, {
    deletedCount: auditLogDeleted?.count ?? 0,
  });
}
