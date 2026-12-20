import process from 'node:process';

import '@/database';

import '@filcdev/module-activity-log/public';

import { db } from '@filcdev/kernel/db';
import { configureLogger } from '@filcdev/kernel/logger';
import { confirm } from '@inquirer/prompts';
import { getLogger } from '@logtape/logtape';
import { getTableName, sql } from 'drizzle-orm';

import { recordCliAudit } from './cli-audit';
import { buildResetSchema } from './reset-schema';

await configureLogger('chronos');

const logger = getLogger(['chronos', 'drizzle']);

const reset = async (): Promise<boolean> => {
  logger.warn(
    'If this errors without completing, the database may be left in an inconsistent state.'
  );

  const nukeAuth = await confirm({
    message: 'Do you want to delete auth tables as well?',
  });

  const proceed = await confirm({
    message:
      'This will DELETE ALL DATA in the Chronos database. Are you sure you want to continue?',
  });

  if (!proceed) {
    logger.info('Aborting reset operation.');
    process.exit(1);
  }

  const schema = buildResetSchema(nukeAuth);

  // disable foreign key checks
  logger.info('Disabling foreign key checks');
  await db.execute(sql.raw('SET session_replication_role = replica;'));

  for (const table of Object.values(schema)) {
    logger.info(`Deleting all records from table: ${getTableName(table)}`);
    await db.delete(table);
  }

  logger.info('Re-enabling foreign key checks');
  await db.execute(sql.raw('SET session_replication_role = DEFAULT;'));
  return nukeAuth;
};

try {
  const nukeAuth = await reset();
  await recordCliAudit({
    action: 'reset',
    entityType: 'database',
    metadata: { nukeAuth },
    outcome: 'success',
    source: 'cli.reset',
  });
} catch (error) {
  await recordCliAudit({
    action: 'reset',
    entityType: 'database',
    metadata: {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    },
    outcome: 'failure',
    source: 'cli.reset',
  });
  throw error;
}
