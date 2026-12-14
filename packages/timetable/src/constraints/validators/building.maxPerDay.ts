import type { Placement } from '../../types';
import { cardsInWeek, draft, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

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
        const dayCards = weekCards.filter(
          (card) => card.dayDefinitionId === day.id
        );
        const withRoom = dayCards.filter(
          (card: Placement) => card.classroomIds.length > 0
        );
        const buildings = new Set<string>();
        for (const card of withRoom) {
          for (const classroomId of card.classroomIds) {
            const classroom = ctx.model.classrooms.get(classroomId);
            if (classroom) {
              buildings.add(classroom.building_id);
            }
          }
        }
        if (buildings.size > max) {
          out.push(
            draft(
              row.kind,
              { name, day: day.name, buildings: buildings.size, max },
              withRoom.map((card) => card.id)
            )
          );
        }
      }
    }
  }
  return out;
};
