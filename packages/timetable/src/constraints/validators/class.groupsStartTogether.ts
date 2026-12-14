import {
  cardsInWeek,
  cardsOfGroup,
  draft,
  periodNumbersOf,
  weekTokensFor,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  for (const cohortId of row.scopeIds) {
    const cohort = ctx.model.cohorts.get(cohortId);
    if (!cohort) {
      continue;
    }
    const divisions = [...ctx.model.divisions.values()].filter(
      (division) => division.cohortId === cohortId
    );
    for (const week of weekTokensFor(ctx, row)) {
      for (const day of ctx.model.days) {
        for (const division of divisions) {
          const groups = [...ctx.model.groups.values()].filter(
            (group) => group.divisionId === division.id
          );
          const firsts = new Set<number>();
          const firstCards: string[] = [];
          for (const group of groups) {
            const cards = cardsInWeek(
              ctx,
              cardsOfGroup(ctx, cohortId, group.id),
              week
            ).filter((card) => card.dayDefinitionId === day.id);
            const periods = periodNumbersOf(ctx, cards);
            const first = periods[0];
            if (first !== undefined) {
              firsts.add(first);
              firstCards.push(
                ...cards
                  .filter((card) => ctx.periodNumberOf(card.periodId) === first)
                  .map((card) => card.id)
              );
            }
          }
          if (firsts.size > 1) {
            out.push(
              draft(
                row.kind,
                {
                  cohortName: cohort.name,
                  divisionName: division.name,
                  day: day.name,
                },
                firstCards
              )
            );
          }
        }
      }
    }
  }
  return out;
};
