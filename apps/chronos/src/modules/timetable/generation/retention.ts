import { getLogger } from '@logtape/logtape';
import { sql } from 'drizzle-orm';

import { db } from '@/database';

import { recoverInterruptedRuns } from './state';

const logger = getLogger(['chronos', 'timetable', 'generation', 'retention']);

/**
 * Keep the table bounded: a finished run may be applied for 30 days, and only
 * the newest done run per timetable survives. Failed and cancelled rows are
 * useless quickly, so they go after a week.
 */
export async function cleanUpOldGenerationRuns(): Promise<void> {
  await recoverInterruptedRuns();

  const done = await db.execute<{ count: number }>(sql`
    WITH deleted AS (
      DELETE FROM generation_run
      WHERE status = 'done'
        AND created_at < now() - interval '30 days'
        AND id NOT IN (
          SELECT DISTINCT ON (timetable_id) id
          FROM generation_run
          WHERE status = 'done'
          ORDER BY timetable_id, created_at DESC
        )
      RETURNING 1
    )
    SELECT count(*)::int AS count FROM deleted
  `);

  const dropped = await db.execute<{ count: number }>(sql`
    WITH deleted AS (
      DELETE FROM generation_run
      WHERE status IN ('failed', 'cancelled')
        AND created_at < now() - interval '7 days'
      RETURNING 1
    )
    SELECT count(*)::int AS count FROM deleted
  `);

  logger.info('generation run retention finished', {
    doneDeleted: done[0]?.count ?? 0,
    failedDeleted: dropped[0]?.count ?? 0,
  });
}
