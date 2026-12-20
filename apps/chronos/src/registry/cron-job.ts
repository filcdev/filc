import { recordAuditEvent, withAuditContext } from '@filcdev/kernel/audit';
import { isModuleEnabled, refreshModuleState } from '@filcdev/kernel/module';
import type { ModuleJob } from '@filcdev/kernel/module';
import { getLogger } from '@logtape/logtape';

const logger = getLogger(['chronos', 'cron']);

/**
 * Wrap a module's scheduled job with module-enable gating and system-actor
 * audit. The enabled check runs on every tick, so an admin toggle takes effect
 * without re-registering or restarting jobs.
 */
export const createAuditedJob = (
  moduleId: string,
  job: ModuleJob
): ModuleJob => ({
  cron: job.cron,
  name: job.name,
  callback: async () => {
    await refreshModuleState();
    if (!isModuleEnabled(moduleId)) {
      logger.debug('Skipping cron job for disabled module', {
        job: job.name,
        moduleId,
      });
      return;
    }

    const source = `cron:${job.name}`;
    return withAuditContext(
      {
        actorId: null,
        actorType: 'system',
        ipAddress: null,
        requestId: null,
        source,
        userAgent: null,
      },
      async () => {
        const startedAt = Date.now();
        try {
          await job.callback();
          await recordAuditEvent({
            action: 'run',
            entityId: job.name,
            entityType: 'cron_job',
            metadata: { cron: job.cron, durationMs: Date.now() - startedAt },
            outcome: 'success',
            source,
          });
        } catch (error) {
          await recordAuditEvent({
            action: 'run',
            entityId: job.name,
            entityType: 'cron_job',
            metadata: {
              cron: job.cron,
              durationMs: Date.now() - startedAt,
              errorName: error instanceof Error ? error.name : 'UnknownError',
            },
            outcome: 'failure',
            source,
          });
          throw error;
        }
      }
    );
  },
});
