import { masksOverlap } from '../../weeks';
import { draft, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const min = Number(row.params.min);
  const teacherCount = ctx.model.teachers.size;
  for (const week of weekTokensFor(ctx, row)) {
    const weekCards = ctx.cards.filter((card) =>
      masksOverlap(ctx.weekOf(card), week)
    );
    for (const day of ctx.model.days) {
      for (const period of ctx.model.periods) {
        const busy = new Set<string>();
        for (const card of weekCards) {
          if (card.dayDefinitionId === day.id && card.periodId === period.id) {
            for (const teacherId of card.teacherIds) {
              busy.add(teacherId);
            }
          }
        }
        const free = teacherCount - busy.size;
        if (free < min) {
          out.push(
            draft(
              row.kind,
              {
                day: day.name,
                period: period.period,
                free,
                min,
              },
              []
            )
          );
        }
      }
    }
  }
  return out;
};
