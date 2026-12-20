import { expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

const rowsByTable: Record<string, { id: string }[]> = {};

await mock.module('@filcdev/kernel/db', () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        where: () =>
          Promise.resolve(
            rowsByTable[
              getTableName(table as Parameters<typeof getTableName>[0])
            ] ?? []
          ),
      }),
    }),
  },
}));
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: () => undefined,
    error: () => undefined,
    info: () => undefined,
    trace: () => undefined,
    warn: () => undefined,
    warning: () => undefined,
  }),
}));

const kioskPublic = await import('./public');

test('public exports the owned kiosk table and rejects unknown kiosk ids', async () => {
  expect(getTableName(kioskPublic.kiosk)).toBe('kiosk');
  rowsByTable.kiosk = [{ id: 'k1' }];

  expect(await kioskPublic.validateKioskIds(['k1'])).toBeUndefined();
  await expect(kioskPublic.validateKioskIds(['k1', 'k2'])).rejects.toThrow(
    /Invalid kiosk IDs: k2/
  );
});
