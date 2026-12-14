import type { Placement } from '../../types';
import { cardsInCohort, cardsInWeek, draft, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

function slotsByCell(
  ctx: { periodNumberOf: (id: string) => number },
  cards: readonly Placement[]
): Map<string, Placement[]> {
  const map = new Map<string, Placement[]>();
  for (const card of cards) {
    const key = `${card.dayDefinitionId}|${ctx.periodNumberOf(card.periodId)}`;
    const list = map.get(key);
    if (list) {
      list.push(card);
    } else {
      map.set(key, [card]);
    }
  }
  return map;
}

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const otherSubjectId = String(row.params.otherSubjectId);
  const otherCards = ctx.cardsBySubject.get(otherSubjectId) ?? [];
  for (const subjectId of row.scopeIds) {
    const cards = ctx.cardsBySubject.get(subjectId) ?? [];
    for (const [cohortId, cohort] of ctx.model.cohorts) {
      const cohortCards = cardsInCohort(ctx, cards, cohortId);
      const cohortOther = cardsInCohort(ctx, otherCards, cohortId);
      for (const week of weekTokensFor(ctx, row)) {
        const mine = slotsByCell(ctx, cardsInWeek(ctx, cohortCards, week));
        const theirs = slotsByCell(ctx, cardsInWeek(ctx, cohortOther, week));
        const keys = new Set([...mine.keys(), ...theirs.keys()]);
        for (const key of keys) {
          const inMine = mine.has(key);
          const inTheirs = theirs.has(key);
          if (inMine && inTheirs) {
            continue;
          }
          const [dayDefinitionId, periodText] = key.split('|');
          if (dayDefinitionId === undefined) {
            continue;
          }
          out.push(
            draft(
              row.kind,
              {
                cohortName: cohort.name,
                day: ctx.dayNameOf(dayDefinitionId),
                period: Number(periodText),
                missing: inMine ? 'other' : 'this',
              },
              (inMine ? mine.get(key) : theirs.get(key))?.map(
                (card) => card.id
              ) ?? []
            )
          );
        }
      }
    }
  }
  return out;
};
