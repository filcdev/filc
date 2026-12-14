import type { Constraint } from '../../types';
import {
  cardsInCohort,
  cardsInWeek,
  cohortIdsForParams,
  draft,
  subjectNameOf,
  weekTokensFor,
} from '../helpers';
import type { ConstraintContext, Validator, ViolationDraft } from '../types';

export function validateSpread(
  ctx: ConstraintContext,
  row: Constraint,
  minDayGap: number
): ViolationDraft[] {
  const out: ViolationDraft[] = [];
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
        const used = new Map<number, string[]>();
        for (const card of cardsInWeek(ctx, cohortCards, week)) {
          const index = ctx.dayIndexOf(card.dayDefinitionId);
          const ids = used.get(index);
          if (ids) {
            ids.push(card.id);
          } else {
            used.set(index, [card.id]);
          }
        }
        const indexes = [...used.keys()].sort((a, b) => a - b);
        for (let i = 1; i < indexes.length; i += 1) {
          const earlier = indexes[i - 1];
          const later = indexes[i];
          if (earlier === undefined || later === undefined) {
            continue;
          }
          if (later - earlier < minDayGap) {
            out.push(
              draft(
                row.kind,
                {
                  cohortName: cohort.name,
                  subjectName: name,
                  day1: ctx.model.days[earlier]?.name ?? '',
                  day2: ctx.model.days[later]?.name ?? '',
                  minDayGap,
                },
                [...(used.get(earlier) ?? []), ...(used.get(later) ?? [])]
              )
            );
          }
        }
      }
    }
  }
  return out;
}

export const validate: Validator = (ctx, row) =>
  validateSpread(ctx, row, Number(row.params.minDayGap));
