import { cardsInWeek, draft, teacherName, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const max = Number(row.params.max);
  for (const teacherId of row.scopeIds) {
    const teacher = ctx.model.teachers.get(teacherId);
    if (!teacher) {
      continue;
    }
    const name = teacherName(teacher);
    const cards = ctx.cardsByTeacher.get(teacherId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      for (const day of ctx.model.days) {
        const dayCards = weekCards.filter(
          (card) => card.dayDefinitionId === day.id
        );
        if (dayCards.length > max) {
          out.push(
            draft(
              row.kind,
              { teacherName: name, day: day.name, count: dayCards.length, max },
              dayCards.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
};
