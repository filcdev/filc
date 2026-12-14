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
  const dayIds = new Set(
    (Array.isArray(row.params.dayIds) ? row.params.dayIds : []).filter(
      (id): id is string => typeof id === 'string'
    )
  );
  const first = Number(row.params.first);
  const last = Number(row.params.last);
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
        const matching = cardsInWeek(ctx, cohortCards, week).filter((card) => {
          if (dayIds.size > 0 && !dayIds.has(card.dayDefinitionId)) {
            return false;
          }
          const period = ctx.periodNumberOf(card.periodId);
          return period >= first && period <= last;
        });
        if (matching.length > max) {
          out.push(
            draft(
              row.kind,
              {
                cohortName: cohort.name,
                subjectName: name,
                count: matching.length,
                max,
              },
              matching.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
};
