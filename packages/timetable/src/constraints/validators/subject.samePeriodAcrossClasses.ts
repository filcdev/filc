import type { Placement } from '../../types';
import { cardsInCohort, cardsInWeek, draft, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

function periodsByCohort(
  ctx: { periodNumberOf: (id: string) => number },
  cards: readonly Placement[]
): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const card of cards) {
    const period = ctx.periodNumberOf(card.periodId);
    map.set(period, [...(map.get(period) ?? []), card.id]);
  }
  return map;
}

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const cohortIds = (
    Array.isArray(row.params.cohortIds) ? row.params.cohortIds : []
  ).filter((id): id is string => typeof id === 'string');
  for (const subjectId of row.scopeIds) {
    const cards = ctx.cardsBySubject.get(subjectId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      for (const day of ctx.model.days) {
        const byCohort = new Map<Id, Map<number, string[]>>();
        for (const cohortId of cohortIds) {
          const cohort = ctx.model.cohorts.get(cohortId);
          if (!cohort) {
            continue;
          }
          const dayCards = cardsInCohort(ctx, weekCards, cohortId).filter(
            (card) => card.dayDefinitionId === day.id
          );
          byCohort.set(cohortId, periodsByCohort(ctx, dayCards));
        }
        let referenceId: string | null = null;
        let referenceSize = -1;
        for (const [cohortId, periods] of [...byCohort].sort(([a], [b]) =>
          a.localeCompare(b)
        )) {
          const size = periods.size;
          if (size > referenceSize) {
            referenceSize = size;
            referenceId = cohortId;
          }
        }
        if (!referenceId) {
          continue;
        }
        const reference = byCohort.get(referenceId);
        if (!reference) {
          continue;
        }
        const referenceName =
          ctx.model.cohorts.get(referenceId)?.name ?? referenceId;
        for (const [cohortId, periods] of byCohort) {
          if (cohortId === referenceId) {
            continue;
          }
          const cohortName = ctx.model.cohorts.get(cohortId)?.name ?? cohortId;
          const allPeriods = new Set([...reference.keys(), ...periods.keys()]);
          for (const period of allPeriods) {
            const here = periods.get(period) ?? [];
            const there = reference.get(period) ?? [];
            if (here.length > 0 === there.length > 0) {
              continue;
            }
            out.push(
              draft(
                row.kind,
                {
                  day: day.name,
                  period,
                  cohortName,
                  referenceCohortName: referenceName,
                },
                [...here, ...there]
              )
            );
          }
        }
      }
    }
  }
  return out;
};

type Id = string;
