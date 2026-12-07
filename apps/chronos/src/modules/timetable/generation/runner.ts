import type {
  GenerationMode,
  GenerationProgress,
  GenerationSubset,
} from '@filcdev/timetable';
import { buildModel } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, eq, ne } from 'drizzle-orm';

import { db } from '@/database';
import { loadEditorPayload } from '@/modules/timetable/editor-payload';
import { runGenerator } from '@/modules/timetable/generation/generator-runner';
import { generationRun } from '@/modules/timetable/schema';

import { endActiveRun } from './state';

const logger = getLogger(['chronos', 'timetable', 'generation', 'runner']);

export type RunInput = {
  baseVersion: number;
  complexity: 'normal' | 'large' | 'max';
  controller: AbortController;
  maxGenerations: number;
  mode: GenerationMode;
  runId: string;
  seed: number;
  subset: GenerationSubset;
  timeLimitMs: number;
  timetableId: string;
  userId: string;
};

/**
 * Execute one run in the background. The caller has already reserved the
 * process-wide slot and inserted the queued row before launching this.
 */
export async function executeGeneration(input: RunInput): Promise<void> {
  const startedAt = new Date();
  const progressTrace: { generation: number; fitness: number }[] = [];

  try {
    const [started] = await db
      .update(generationRun)
      .set({ progress: 1, startedAt, status: 'running' })
      .where(
        and(
          eq(generationRun.id, input.runId),
          eq(generationRun.status, 'queued')
        )
      )
      .returning({ id: generationRun.id });

    if (!started) {
      logger.info('generation run was cancelled before it started', {
        runId: input.runId,
        timetableId: input.timetableId,
        userId: input.userId,
      });
      return;
    }

    const payload = await loadEditorPayload(input.timetableId);
    const model = buildModel(payload);
    const fixedPlacements = payload.placements.filter(
      (placement) => placement.locked
    );

    const result = await runGenerator(
      model,
      {
        fixedPlacements,
        maxGenerations: input.maxGenerations,
        mode: input.mode,
        seed: input.seed,
        subset: input.subset,
        timeLimitMs: input.timeLimitMs,
      },
      input.controller.signal,
      (progress: GenerationProgress) => {
        progressTrace.push({
          fitness: progress.bestFitness,
          generation: progress.generation,
        });
        void db
          .update(generationRun)
          .set({
            bestFitness: progress.bestFitness,
            progress: progress.progressPercent,
            trace: [...progressTrace],
          })
          .where(
            and(
              eq(generationRun.id, input.runId),
              eq(generationRun.status, 'running')
            )
          )
          .catch((error: unknown) => {
            logger.warn('generation progress write failed', {
              error,
              runId: input.runId,
              timetableId: input.timetableId,
            });
          });
      }
    );

    if (result === null) {
      logger.info('generation run cancelled while generating', {
        runId: input.runId,
        timetableId: input.timetableId,
        userId: input.userId,
      });
      return;
    }

    const values = {
      bestFitness: result.fitness.fitness,
      error: null,
      finishedAt: new Date(),
      hardViolations: result.violations.filter(
        (violation) => violation.severity === 'hard'
      ).length,
      placed: result.placed,
      progress: 100,
      relaxedConstraintIds: result.relaxedConstraintIds,
      result: result.placements,
      total: result.total,
      trace: result.trace,
      unplacedReasons: result.unplacedReasons,
      violations: result.violations,
    };

    const [finished] = await db
      .update(generationRun)
      .set({ ...values, status: 'done' })
      .where(
        and(
          eq(generationRun.id, input.runId),
          ne(generationRun.status, 'cancelled')
        )
      )
      .returning({ id: generationRun.id });

    if (!finished) {
      // Cancelled while the generator was running: keep the status and the
      // progress it reached, but store the best result so the row still
      // explains what the run reached.
      const { progress: _progress, ...cancelledValues } = values;
      await db
        .update(generationRun)
        .set(cancelledValues)
        .where(eq(generationRun.id, input.runId));
    }

    logger.info('generation run finished', {
      cancelled: !finished,
      elapsedMs: result.elapsedMs,
      generations: result.generations,
      placed: result.placed,
      runId: input.runId,
      stoppedBy: result.stoppedBy,
      timetableId: input.timetableId,
      total: result.total,
      userId: input.userId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    const [cancelled] = await db
      .select({ status: generationRun.status })
      .from(generationRun)
      .where(eq(generationRun.id, input.runId))
      .limit(1);

    if (cancelled?.status === 'cancelled') {
      await db
        .update(generationRun)
        .set({ finishedAt: new Date() })
        .where(eq(generationRun.id, input.runId));
    } else {
      await db
        .update(generationRun)
        .set({ error: message, finishedAt: new Date(), status: 'failed' })
        .where(eq(generationRun.id, input.runId));

      logger.error('generation run failed', {
        error,
        message,
        runId: input.runId,
        timetableId: input.timetableId,
        userId: input.userId,
      });
    }
  } finally {
    endActiveRun(input.controller);
  }
}
