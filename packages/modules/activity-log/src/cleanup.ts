import { db } from '@filcdev/kernel/db';
import { getLogger } from '@logtape/logtape';
import { captureException } from '@sentry/bun';
import { lt } from 'drizzle-orm';

import { activityLogEnv } from './env';
import { activityLog } from './server/schema';

const logger = getLogger(['chronos', 'activity-log', 'cleanup']);

export async function cleanUpActivityLogs(
  retentionDays: number = activityLogEnv.activityLogRetentionDays
): Promise<void> {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - retentionDays);

  try {
    const deleted = await db
      .delete(activityLog)
      .where(lt(activityLog.createdAt, cutoff))
      .returning({ id: activityLog.id });

    logger.info('Cleaned up old activity logs', {
      count: deleted.length,
      retentionDays,
    });
  } catch (error) {
    logger.error('Failed to clean up activity logs', { error, retentionDays });
    captureException(error);
  }
}
