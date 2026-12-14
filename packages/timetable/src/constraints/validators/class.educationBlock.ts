import type { WeekMask } from '../../weeks';
import {
  cardsInWeek,
  draft,
  holesOf,
  maxGapsAllowed,
  periodNumbersOf,
  WEEK_TOKENS,
  weekTokensFor,
} from '../helpers';
import type { ConstraintContext, Validator, ViolationDraft } from '../types';

export type BlockValues = {
  earliest: number;
  latest: number;
  minPerDay: number;
  maxPerDay: number;
};

export function checkBlock(
  ctx: ConstraintContext,
  cohortId: string,
  values: BlockValues,
  code = 'class.educationBlock',
  weeks: readonly WeekMask[] = WEEK_TOKENS
): ViolationDraft[] {
  const cohort = ctx.model.cohorts.get(cohortId);
  if (!cohort) {
    return [];
  }
  const cards = ctx.cardsByCohort.get(cohortId) ?? [];
  const allowedGaps = maxGapsAllowed(ctx, cohortId);
  const out: ViolationDraft[] = [];

  for (const week of weeks) {
    const weekCards = cardsInWeek(ctx, cards, week);
    for (const day of ctx.model.days) {
      const dayCards = weekCards.filter(
        (card) => card.dayDefinitionId === day.id
      );
      const periods = periodNumbersOf(ctx, dayCards);
      const count = dayCards.length;

      if (count === 0) {
        if (values.minPerDay > 0) {
          out.push(
            draft(
              code,
              { cohortName: cohort.name, day: day.name, reason: 'too-few' },
              []
            )
          );
        }
        continue;
      }

      const first = periods[0];
      const last = periods.at(-1);
      if (first === undefined || last === undefined) {
        continue;
      }
      if (first < values.earliest || last > values.latest) {
        out.push(
          draft(
            code,
            {
              cohortName: cohort.name,
              day: day.name,
              reason: 'outside',
              firstPeriod: first,
              lastPeriod: last,
            },
            dayCards.map((card) => card.id)
          )
        );
      }
      if (count < values.minPerDay) {
        out.push(
          draft(
            code,
            { cohortName: cohort.name, day: day.name, reason: 'too-few' },
            dayCards.map((card) => card.id)
          )
        );
      } else if (count > values.maxPerDay) {
        out.push(
          draft(
            code,
            { cohortName: cohort.name, day: day.name, reason: 'too-many' },
            dayCards.map((card) => card.id)
          )
        );
      }

      const holes = holesOf(periods, ctx);
      if (allowedGaps === null || holes.length > allowedGaps) {
        for (const period of holes) {
          out.push(
            draft(
              code,
              {
                cohortName: cohort.name,
                day: day.name,
                reason: 'gap',
                period,
              },
              dayCards.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
}

export const validate: Validator = (ctx, row) => {
  const values: BlockValues = {
    earliest: Number(row.params.earliest),
    latest: Number(row.params.latest),
    minPerDay: Number(row.params.minPerDay),
    maxPerDay: Number(row.params.maxPerDay),
  };
  return row.scopeIds.flatMap((cohortId) =>
    checkBlock(
      ctx,
      cohortId,
      values,
      'class.educationBlock',
      weekTokensFor(ctx, row)
    )
  );
};
