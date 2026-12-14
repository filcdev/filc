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
  const first = Number(row.params.first);
  const last = Number(row.params.last);
  const cohortIds = cohortIdsForParams(ctx, row.params);
  for (const subjectId of row.scopeIds) {
    const name = subjectNameOf(ctx, subjectId);
    const rowMask = row.weekDefinitionId
      ? ctx.model.weekMask.get(row.weekDefinitionId)
      : undefined;
    const cards = (ctx.cardsBySubject.get(subjectId) ?? []).filter(
      (card) => !rowMask || masksOverlap(ctx.weekOf(card), rowMask)
    );
    const targets = cohortIds ?? [...ctx.model.cohorts.keys()];
    for (const cohortId of targets) {
      const cohort = ctx.model.cohorts.get(cohortId);
      if (!cohort) {
        continue;
      }
      for (const card of cardsInCohort(ctx, cards, cohortId)) {
        const period = ctx.periodNumberOf(card.periodId);
        if (period < first || period > last) {
          out.push(
            draft(
              row.kind,
              {
                cohortName: cohort.name,
                subjectName: name,
                day: ctx.dayNameOf(card.dayDefinitionId),
                period,
                first,
                last,
              },
              [card.id]
            )
          );
        }
      }
    }
  }
  return out;
};
