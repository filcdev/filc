import {
  cardsInCohort,
  cardsInWeek,
  cohortIdsForParams,
  draft,
  subjectNameOf,
  weekTokensFor,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const max = Number(row.params.max);
  const cohortIds = cohortIdsForParams(ctx, row.params);
  for (const subjectId of row.scopeIds) {
    const name = subjectNameOf(ctx, subjectId);
    const cards = ctx.cardsBySubject.get(subjectId) ?? [];
    const targets = cohortIds ?? [...ctx.model.cohorts.keys()];
    for (const cohortId of targets) {
      const cohort = ctx.model.cohorts.get(cohortId);
      if (!cohort) {
        continue;
      }
      const cohortCards = cardsInCohort(ctx, cards, cohortId);
      for (const week of weekTokensFor(ctx, row)) {
        const weekCards = cardsInWeek(ctx, cohortCards, week);
        for (const day of ctx.model.days) {
          const dayCards = weekCards.filter(
            (card) => card.dayDefinitionId === day.id
          );
          if (dayCards.length > max) {
            out.push(
              draft(
                row.kind,
                {
                  cohortName: cohort.name,
                  subjectName: name,
                  day: day.name,
                  count: dayCards.length,
                  max,
                },
                dayCards.map((card) => card.id)
              )
            );
          }
        }
      }
    }
  }
  return out;
};
