import type { AuditOutcome } from '@filcdev/kernel/audit';
import { recordAuditEvent } from '@filcdev/kernel/audit';

export type CliAuditSource = 'cli.import-navigator' | 'cli.reset' | 'cli.seed';

/**
 * Persist a CLI script run as a system-actor audit row through the kernel
 * port. The activity-log module must be imported for its Drizzle sink first.
 */
export const recordCliAudit = async (input: {
  action: string;
  entityType: string;
  metadata?: unknown;
  outcome?: AuditOutcome;
  source: CliAuditSource;
}): Promise<void> => {
  await recordAuditEvent({
    action: input.action,
    actorType: 'system',
    entityType: input.entityType,
    metadata: input.metadata,
    outcome: input.outcome ?? 'success',
    source: input.source,
  });
};
