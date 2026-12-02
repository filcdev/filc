import type { ExportQueryInput } from '@filcdev/api/domains/doorlock/export';
import { permissions } from '@filcdev/api/permissions';
import type { SQL } from 'drizzle-orm';
import { desc, eq, gte, ilike, lte, or } from 'drizzle-orm';

import { db } from '@/database';
import { user } from '@/database/schema/authentication';
import { requireAuthorization } from '@/middleware/auth';
import { auditLog, card, device } from '@/modules/doorlock/schema';
import { base } from '@/orpc';
import { csvFile } from '@/utils/csv';
import { andAll } from '@/utils/drizzle';

const appendBaseFilters = (
  filters: SQL<unknown>[],
  query: ExportQueryInput
) => {
  if (query.cardId) {
    filters.push(eq(auditLog.cardId, query.cardId));
  }
  if (query.deviceId) {
    filters.push(eq(auditLog.deviceId, query.deviceId));
  }
  if (query.userId) {
    filters.push(eq(auditLog.userId, query.userId));
  }
  if (typeof query.granted === 'boolean') {
    filters.push(eq(auditLog.result, query.granted));
  }
  if (query.from) {
    filters.push(gte(auditLog.timestamp, new Date(query.from)));
  }
  if (query.to) {
    filters.push(lte(auditLog.timestamp, new Date(query.to)));
  }
};

const appendSearchFilters = (query: ExportQueryInput) => {
  const { search: searchTerm } = query;
  if (!searchTerm) {
    return;
  }

  const pattern = `%${searchTerm}%`;

  return or(
    ilike(device.name, pattern),
    ilike(card.name, pattern),
    ilike(user.name, pattern),
    ilike(user.nickname, pattern),
    ilike(auditLog.cardData, pattern)
  );
};

const buildWhereClause = (
  query: ExportQueryInput
): SQL<unknown> | undefined => {
  const filters: SQL<unknown>[] = [];

  appendBaseFilters(filters, query);
  const filter = appendSearchFilters(query);
  if (filter) {
    filters.push(filter);
  }

  return andAll(filters);
};

const getTriggeredBy = (row: {
  buttonPressed: boolean;
  cardId: string | null;
}): string => {
  if (row.buttonPressed) {
    return row.cardId ? 'Virtual card' : 'Physical button';
  }
  return 'Card swipe';
};

export const exportLogs = base.doorlock.logs.export
  .use(requireAuthorization(permissions.doorlockLogsRead))
  .handler(async ({ input: query }) => {
    const rows = await db
      .select({
        buttonPressed: auditLog.buttonPressed,
        cardData: auditLog.cardData,
        cardId: auditLog.cardId,
        cardName: card.name,
        deviceName: device.name,
        ownerEmail: user.email,
        ownerName: user.name,
        ownerNickname: user.nickname,
        result: auditLog.result,
        timestamp: auditLog.timestamp,
      })
      .from(auditLog)
      .leftJoin(device, eq(auditLog.deviceId, device.id))
      .leftJoin(card, eq(auditLog.cardId, card.id))
      .leftJoin(user, eq(auditLog.userId, user.id))
      .where(buildWhereClause(query))
      .orderBy(desc(auditLog.timestamp));

    const csv = csvFile(
      'doorlock',
      [
        'timestamp',
        'device',
        'user',
        'card',
        'card_uid',
        'triggered_by',
        'result',
      ],
      rows.map((row) => ({
        card: row.cardId ? (row.cardName ?? 'Unknown card') : null,
        card_uid: row.cardData,
        device: row.deviceName ?? 'Unknown device',
        result: row.result ? 'granted' : 'denied',
        timestamp: row.timestamp.toISOString(),
        triggered_by: getTriggeredBy(row),
        user: row.ownerNickname || row.ownerName || 'Unknown user',
      }))
    );

    return csv;
  });
