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
  const max = Number(row.params.max);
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
        const periods = periodNumbersOf(ctx, dayCards);
        const first = periods[0];
        const last = periods.at(-1);
        if (first === undefined || last === undefined) {
          continue;
        }
        const windows = last - first + 1 - periods.length;
        if (windows > max) {
          out.push(
            draft(
              row.kind,
              {
                teacherName: teacherName(teacher),
                day: day.name,
                windows,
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
