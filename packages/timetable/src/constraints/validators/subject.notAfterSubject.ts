import {
  cardsInCohort,
  cardsInWeek,
  draft,
  subjectNameOf,
  weekTokensFor,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const otherSubjectId = String(row.params.otherSubjectId);
  const otherName = subjectNameOf(ctx, otherSubjectId);
  const otherCards = ctx.cardsBySubject.get(otherSubjectId) ?? [];
  for (const subjectId of row.scopeIds) {
    const name = subjectNameOf(ctx, subjectId);
    const cards = ctx.cardsBySubject.get(subjectId) ?? [];
    for (const [cohortId, cohort] of ctx.model.cohorts) {
      const cohortCards = cardsInCohort(ctx, cards, cohortId);
      const cohortOther = cardsInCohort(ctx, otherCards, cohortId);
      for (const week of weekTokensFor(ctx, row)) {
        const weekCards = cardsInWeek(ctx, cohortCards, week);
        const weekOther = cardsInWeek(ctx, cohortOther, week);
        for (const day of ctx.model.days) {
          const byPeriod = new Map<number, string[]>();
          for (const card of weekCards.filter(
            (item) => item.dayDefinitionId === day.id
          )) {
            const period = ctx.periodNumberOf(card.periodId);
            byPeriod.set(period, [...(byPeriod.get(period) ?? []), card.id]);
          }
          const otherPeriods = new Map<number, string[]>();
          for (const card of weekOther.filter(
            (item) => item.dayDefinitionId === day.id
          )) {
            const period = ctx.periodNumberOf(card.periodId);
            otherPeriods.set(period, [
              ...(otherPeriods.get(period) ?? []),
              card.id,
            ]);
          }
          for (const [period, ids] of byPeriod) {
            const previous = otherPeriods.get(period - 1);
            if (!previous) {
              continue;
            }
            out.push(
              draft(
                row.kind,
                {
                  cohortName: cohort.name,
                  subjectName: name,
                  otherSubjectName: otherName,
                  day: day.name,
                  period,
                },
                [...ids, ...previous]
              )
            );
          }
        }
      }
    }
  }
  return out;
};
