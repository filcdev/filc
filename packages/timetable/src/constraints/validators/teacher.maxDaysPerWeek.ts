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
    const cards = ctx.cardsByTeacher.get(teacherId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      const days = new Set(weekCards.map((card) => card.dayDefinitionId));
      if (days.size > max) {
        out.push(
          draft(
            row.kind,
            { teacherName: teacherName(teacher), days: days.size, max },
            weekCards.map((card) => card.id)
          )
        );
      }
    }
  }
  return out;
};
