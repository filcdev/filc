import { randomInt } from 'node:crypto';

import { permissions } from '@filcdev/api/permissions';
import type { GenerationMode, GenerationSubset } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, desc, eq, inArray } from 'drizzle-orm';

import type { ChronosContext } from '@/_types/globals';
import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import { isEditLockStale } from '@/modules/timetable/edit-lock';
import { generationRun, timetable } from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { conflict, notFound } from '@/utils/http';

import { toWireResult, toWireRun } from './projection';
import { executeGeneration } from './runner';
import {
  abortActiveRun,
  beginActiveRun,
  endActiveRun,
  identifyActiveRun,
  recoverInterruptedRuns,
} from './state';

const logger = getLogger(['chronos', 'timetable', 'generation']);

const PRESETS = {
  large: { maxGenerations: 1_500, timeLimitMs: 300_000 },
  max: { maxGenerations: 5_000, timeLimitMs: 1_200_000 },
  normal: { maxGenerations: 300, timeLimitMs: 60_000 },
} as const;

const TEST_PRESET = { maxGenerations: 300, timeLimitMs: 25_000 } as const;

type StartInput = {
  complexity: 'normal' | 'large' | 'max';
  mode: 'normal' | 'draft';
  seed?: number;
  subset?: GenerationSubset;
  timetableId: string;
};

async function startRun(
  context: ChronosContext,
  input: StartInput,
  mode: GenerationMode,
  preset: { maxGenerations: number; timeLimitMs: number }
) {
  const controller = beginActiveRun();
  if (!controller) {
    throw conflict('A generation run is already in progress');
  }

  try {
    await recoverInterruptedRuns();

    const userId = context.user?.id;
    if (!userId) {
      throw conflict('The edit lock is not held by you');
    }

    const [row] = await db
      .select()
      .from(timetable)
      .where(eq(timetable.id, input.timetableId))
      .limit(1);

    if (!row) {
      throw notFound('Timetable not found');
    }
    if (row.status !== 'draft') {
      throw conflict('Only a draft timetable can be generated');
    }
    if (row.editLockUserId !== userId || isEditLockStale(row)) {
      throw conflict('The edit lock is not held by you');
    }

    const seed = input.seed ?? randomInt(0, 2_147_483_647);
    const subset = input.subset ?? {};
    const [run] = await db
      .insert(generationRun)
      .values({
        baseVersion: row.version,
        complexity: input.complexity,
        mode,
        seed,
        status: 'queued',
        subset,
        timetableId: input.timetableId,
        userId,
      })
      .returning();

    if (!run) {
      throw new Error('Failed to insert generation run');
    }

    identifyActiveRun(controller, run.id);

    void executeGeneration({
      baseVersion: run.baseVersion,
      complexity: run.complexity,
      controller,
      maxGenerations: preset.maxGenerations,
      mode,
      runId: run.id,
      seed,
      subset,
      timeLimitMs: preset.timeLimitMs,
      timetableId: run.timetableId,
      userId,
    }).catch((error: unknown) => {
      logger.error('generation runner escaped its error boundary', {
        error,
        requestId: context.requestId,
        runId: run.id,
      });
      endActiveRun(controller);
    });

    await recordActivity(context, {
      action: 'generation.start',
      entityId: run.timetableId,
      entityType: 'timetable',
      metadata: { complexity: run.complexity, mode: run.mode, runId: run.id },
    });

    logger.info('generation run queued', {
      complexity: run.complexity,
      mode: run.mode,
      requestId: context.requestId,
      runId: run.id,
      seed,
      timetableId: run.timetableId,
      userId,
    });

    return toWireRun(run);
  } catch (error) {
    endActiveRun(controller);
    throw error;
  }
}

export const start = base.timetable.generation.start
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ context, input }) =>
    startRun(context, input, input.mode, PRESETS[input.complexity])
  );

export const test = base.timetable.generation.test
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ context, input }) =>
    startRun(context, { ...input, complexity: 'normal' }, 'test', TEST_PRESET)
  );

export const list = base.timetable.generation.list
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ input }) => {
    await recoverInterruptedRuns();

    const rows = await db
      .select()
      .from(generationRun)
      .where(eq(generationRun.timetableId, input.timetableId))
      .orderBy(desc(generationRun.createdAt));

    return { items: rows.map(toWireRun), total: rows.length };
  });

export const get = base.timetable.generation.get
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ input }) => {
    await recoverInterruptedRuns();

    const [run] = await db
      .select()
      .from(generationRun)
      .where(eq(generationRun.id, input.id))
      .limit(1);

    if (!run) {
      throw notFound('Generation run not found');
    }
    return toWireRun(run);
  });

export const result = base.timetable.generation.result
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ input }) => {
    await recoverInterruptedRuns();

    const [run] = await db
      .select()
      .from(generationRun)
      .where(eq(generationRun.id, input.id))
      .limit(1);

    if (!run) {
      throw notFound('Generation run not found');
    }
    return toWireResult(run);
  });

export const cancel = base.timetable.generation.cancel
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ context, input }) => {
    await recoverInterruptedRuns();

    const userId = context.user?.id;
    const [run] = await db
      .select()
      .from(generationRun)
      .where(eq(generationRun.id, input.id))
      .limit(1);

    if (!run) {
      throw notFound('Generation run not found');
    }
    if (run.userId !== userId) {
      throw conflict('Only the run owner may cancel it');
    }

    if (run.status === 'queued' || run.status === 'running') {
      const [cancelled] = await db
        .update(generationRun)
        .set({ finishedAt: new Date(), status: 'cancelled' })
        .where(
          and(
            eq(generationRun.id, run.id),
            inArray(generationRun.status, ['queued', 'running'])
          )
        )
        .returning();

      // Mark the row first: a worker that finishes in between can then only
      // store its result on the already-cancelled row.
      if (cancelled) {
        abortActiveRun(run.id);
      }

      logger.info('generation run cancelled', {
        requestId: context.requestId,
        runId: run.id,
        timetableId: run.timetableId,
        userId,
      });

      if (cancelled) {
        return toWireRun(cancelled);
      }
    }

    const [fresh] = await db
      .select()
      .from(generationRun)
      .where(eq(generationRun.id, run.id))
      .limit(1);

    return toWireRun(fresh ?? run);
  });
