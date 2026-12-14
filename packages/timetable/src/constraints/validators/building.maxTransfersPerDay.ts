import { cardsInWeek, draft, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

function buildingOf(
  ctx: { model: { classrooms: Map<string, { building_id: string }> } },
  classroomIds: readonly string[]
): string | null {
  for (const classroomId of classroomIds) {
    const classroom = ctx.model.classrooms.get(classroomId);
    if (classroom) {
      return classroom.building_id;
    }
  }
  return null;
}

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const max = Number(row.params.max);
  const isTeacher = row.scopeType === 'teacher';
  for (const scopeId of row.scopeIds) {
    const name = isTeacher
      ? (() => {
          const teacher = ctx.model.teachers.get(scopeId);
          return teacher ? `${teacher.firstName} ${teacher.lastName}` : scopeId;
        })()
      : (ctx.model.cohorts.get(scopeId)?.name ?? scopeId);
    const cards = isTeacher
      ? (ctx.cardsByTeacher.get(scopeId) ?? [])
      : (ctx.cardsByCohort.get(scopeId) ?? []);
    for (const week of weekTokensFor(ctx, row)) {
      const weekCards = cardsInWeek(ctx, cards, week);
      for (const day of ctx.model.days) {
        const dayCards = weekCards
          .filter((card) => card.dayDefinitionId === day.id)
          .sort(
            (a, b) =>
              ctx.periodNumberOf(a.periodId) - ctx.periodNumberOf(b.periodId)
          );
        let previous: string | null = null;
        let transfers = 0;
        for (const card of dayCards) {
          const building = buildingOf(ctx, card.classroomIds);
          if (building === null) {
            previous = null;
            continue;
          }
          if (previous !== null && previous !== building) {
            transfers += 1;
          }
          previous = building;
        }
        if (transfers > max) {
          out.push(
            draft(
              row.kind,
              { name, day: day.name, transfers, max },
              dayCards.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
};
