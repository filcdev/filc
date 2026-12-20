import { getLogger } from '@logtape/logtape';
import { SQL } from 'bun';
import { drizzle } from 'drizzle-orm/bun-sql';
import { migrate } from 'drizzle-orm/bun-sql/migrator';

import { apiKeySchema } from './database/schema/api-keys';
import { authenticationSchema } from './database/schema/authentication';
import { authorizationSchema } from './database/schema/authorization';
import { moduleStateSchema } from './database/schema/module-state';
import { preferencesSchema } from './database/schema/preferences';
import { env } from './env';

const logger = getLogger(['chronos', 'drizzle']);

let client: SQL;

const createClient = () =>
  new SQL({
    adapter: 'postgres',
    prepare: false,
    url: env.databaseUrl,
  });

if (env.mode === 'production') {
  client = createClient();
} else {
  const globalConn = global as typeof globalThis & {
    connection: null | SQL;
  };

  if (!globalConn.connection) {
    globalConn.connection = createClient();
  }

  client = globalConn.connection;
}

export const coreSchema = {
  ...apiKeySchema,
  ...authenticationSchema,
  ...authorizationSchema,
  ...moduleStateSchema,
  ...preferencesSchema,
};

export const db = drizzle({
  client,
  logger: {
    logQuery: (query) => {
      if (env.drizzleDebug) {
        logger.trace(
          env.mode === 'production'
            ? `Executing query: ${query}`
            : 'Executing query',
          { query }
        );
      }
    },
  },
  schema: coreSchema,
});

export const prepareDb = async (
  migrationsFolder = 'src/database/migrations'
) => {
  try {
    logger.debug('Starting database migration');
    await migrate(db, { migrationsFolder });
    logger.info('Database migration completed successfully');
  } catch (error) {
    logger.fatal('Database migration failed', { error });
    throw error;
  }
};
