import { cardsInWeek, draft, subjectNameOf, weekTokensFor } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  for (const requirementId of row.scopeIds) {
    const requirement = ctx.model.requirements.get(requirementId);
    if (!requirement) {
      continue;
    }
    const name = subjectNameOf(ctx, requirement.subjectId);
    const cards = ctx.cardsByRequirement.get(requirementId) ?? [];
    for (const week of weekTokensFor(ctx, row)) {
      const roomNames = new Map<string, string>();
      const ids: string[] = [];
      for (const card of cardsInWeek(ctx, cards, week)) {
        for (const classroomId of card.classroomIds) {
          roomNames.set(
            classroomId,
            ctx.model.classrooms.get(classroomId)?.name ?? classroomId
          );
          ids.push(card.id);
        }
      }
      if (roomNames.size > 1) {
        out.push(
          draft(
            row.kind,
            {
              subjectName: name,
              rooms: [...roomNames.values()].sort().join(', '),
            },
            ids,
            requirementId
          )
        );
      }
    }
  }
  return out;
};
