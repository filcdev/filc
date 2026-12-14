import { masksOverlap } from '../../weeks';
import { draft } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const capacity = Number(row.params.capacity);
  for (const classroomId of row.scopeIds) {
    const classroom = ctx.model.classrooms.get(classroomId);
    if (!classroom) {
      continue;
    }
    const rowMask = row.weekDefinitionId
      ? ctx.model.weekMask.get(row.weekDefinitionId)
      : undefined;
    for (const card of ctx.cardsByRoom.get(classroomId) ?? []) {
      if (rowMask && !masksOverlap(ctx.weekOf(card), rowMask)) {
        continue;
      }
      const requirement = card.requirementId
        ? ctx.model.requirements.get(card.requirementId)
        : null;
      if (!requirement) {
        continue;
      }
      let students = 0;
      for (const groupId of requirement.groupIds) {
        students += ctx.model.groups.get(groupId)?.studentCount ?? 0;
      }
      if (students === 0 || students <= capacity) {
        continue;
      }
      out.push(
        draft(
          row.kind,
          { classroomName: classroom.name, capacity, students },
          [card.id],
          requirement.id
        )
      );
    }
  }
  return out;
};
