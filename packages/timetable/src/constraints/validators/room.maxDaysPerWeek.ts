import { cardsInWeek, draft, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const max = Number(row.params.max);
  for (const classroomId of row.scopeIds) {
    const classroom = ctx.model.classrooms.get(classroomId);
    if (!classroom) {
      continue;
    }
    const cards = ctx.cardsByRoom.get(classroomId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      const days = new Set(weekCards.map((card) => card.dayDefinitionId));
      if (days.size > max) {
        out.push(
          draft(
            row.kind,
            { classroomName: classroom.name, days: days.size, max },
            weekCards.map((card) => card.id)
          )
        );
      }
    }
  }
  return out;
};
