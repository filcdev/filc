import { getLogger } from '@logtape/logtape';
import { and, inArray, ne } from 'drizzle-orm';

import { db } from '@/database';
import { generationRun } from '@/modules/timetable/schema';

const logger = getLogger(['chronos', 'timetable', 'generation', 'state']);

type ActiveRun = {
  controller: AbortController;
  /** Null between reserving the slot and inserting the queued row. */
  id: string | null;
};

let active: ActiveRun | null = null;

/** Reserve the process-wide run slot before any await, so two starts cannot race. */
export function beginActiveRun(): AbortController | null {
  if (active) {
    return null;
  }
  const controller = new AbortController();
  active = { controller, id: null };
  return controller;
}

export function identifyActiveRun(controller: AbortController, id: string) {
  if (active?.controller === controller) {
    active.id = id;
  }
}

export function endActiveRun(controller: AbortController) {
  if (active?.controller === controller) {
    active = null;
  }
}

export function activeRunId(): string | null {
  return active?.id ?? null;
}

export function abortActiveRun(id: string): void {
  if (active?.id === id) {
    active.controller.abort();
  }
}

/**
 * A `running` row that this process is not executing belongs to a previous
 * boot: mark it failed so the UI stops polling a run that can never finish.
 * The active run is skipped because the progress endpoints call this too.
 */
export async function recoverInterruptedRuns(): Promise<number> {
  const notFinished = inArray(generationRun.status, ['queued', 'running']);
  const current = activeRunId();

  const rows = await db
    .update(generationRun)
    .set({ error: 'restarted', finishedAt: new Date(), status: 'failed' })
    .where(
      current ? and(notFinished, ne(generationRun.id, current)) : notFinished
    )
    .returning({ id: generationRun.id });

  if (rows.length > 0) {
    logger.warn('marked interrupted generation runs failed', {
      runIds: rows.map((row) => row.id),
    });
  }

  return rows.length;
}
