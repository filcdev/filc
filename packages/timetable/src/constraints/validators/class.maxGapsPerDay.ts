import {
  cardsInWeek,
  draft,
  holesOf,
  periodNumbersOf,
  weekTokensFor,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const max = Number(row.params.max);
  for (const cohortId of row.scopeIds) {
    const cohort = ctx.model.cohorts.get(cohortId);
    if (!cohort) {
      continue;
    }
    const cards = ctx.cardsByCohort.get(cohortId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      for (const day of ctx.model.days) {
        const dayCards = weekCards.filter(
          (card) => card.dayDefinitionId === day.id
        );
        const holes = holesOf(periodNumbersOf(ctx, dayCards), ctx);
        if (holes.length > max) {
          out.push(
            draft(
              row.kind,
              {
                cohortName: cohort.name,
                day: day.name,
                gaps: holes.length,
                max,
              },
              dayCards.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
};
