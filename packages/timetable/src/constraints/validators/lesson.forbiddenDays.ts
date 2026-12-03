import { draft, subjectNameOf } from '../helpers';
import type { Validator, ViolationDraft } from '../types';

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const dayIds = new Set(
    (Array.isArray(row.params.dayIds) ? row.params.dayIds : []).filter(
      (id): id is string => typeof id === 'string'
    )
  );
  for (const requirementId of row.scopeIds) {
    const requirement = ctx.model.requirements.get(requirementId);
    if (!requirement) {
      continue;
    }
    const name = subjectNameOf(ctx, requirement.subjectId);
    for (const card of ctx.cardsByRequirement.get(requirementId) ?? []) {
      if (!dayIds.has(card.dayDefinitionId)) {
        continue;
      }
      out.push(
        draft(
          row.kind,
          { subjectName: name, day: ctx.dayNameOf(card.dayDefinitionId) },
          [card.id],
          requirementId
        )
      );
    }
  }
  return out;
};
