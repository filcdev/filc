import {
  cardsInWeek,
  draft,
  periodNumbersOf,
  teacherName,
  weekTokensFor,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const max = Number(row.params.period);
  for (const teacherId of row.scopeIds) {
    const teacher = ctx.model.teachers.get(teacherId);
    if (!teacher) {
      continue;
    }
    const cards = ctx.cardsByTeacher.get(teacherId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      for (const day of ctx.model.days) {
        const dayCards = weekCards.filter(
          (card) => card.dayDefinitionId === day.id
        );
        if (dayCards.length === 0) {
          continue;
        }
        const lastPeriod = periodNumbersOf(ctx, dayCards).at(-1);
        if (lastPeriod === undefined) {
          continue;
        }
        if (lastPeriod > max) {
          out.push(
            draft(
              row.kind,
              {
                teacherName: teacherName(teacher),
                day: day.name,
                lastPeriod,
                max,
              },
              dayCards.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
};
