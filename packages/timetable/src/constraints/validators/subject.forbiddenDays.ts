import { masksOverlap } from '../../weeks';
import {
  cardsInCohort,
  cohortIdsForParams,
  draft,
  subjectNameOf,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const dayIds = new Set(
    (Array.isArray(row.params.dayIds) ? row.params.dayIds : []).filter(
      (id): id is string => typeof id === 'string'
    )
  );
  const cohortIds = cohortIdsForParams(ctx, row.params);
  for (const subjectId of row.scopeIds) {
    const name = subjectNameOf(ctx, subjectId);
    const rowMask = row.weekDefinitionId
      ? ctx.model.weekMask.get(row.weekDefinitionId)
      : undefined;
    const cards = (ctx.cardsBySubject.get(subjectId) ?? []).filter(
      (card) =>
        dayIds.has(card.dayDefinitionId) &&
        (!rowMask || masksOverlap(ctx.weekOf(card), rowMask))
    );
    const targets = cohortIds ?? [...ctx.model.cohorts.keys()];
    for (const cohortId of targets) {
      const cohort = ctx.model.cohorts.get(cohortId);
      if (!cohort) {
        continue;
      }
      for (const card of cardsInCohort(ctx, cards, cohortId)) {
        out.push(
          draft(
            row.kind,
            {
              cohortName: cohort.name,
              subjectName: name,
              day: ctx.dayNameOf(card.dayDefinitionId),
            },
            [card.id]
          )
        );
      }
    }
  }
  return out;
};
