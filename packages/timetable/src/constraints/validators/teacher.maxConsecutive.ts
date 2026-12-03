import {
  cardsInWeek,
  draft,
  periodNumbersOf,
  runsOf,
  teacherName,
  WEEK_TOKENS,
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
    for (const week of WEEK_TOKENS) {
      const weekCards = cardsInWeek(ctx, cards, week);
      for (const day of ctx.model.days) {
        const periods = periodNumbersOf(
          ctx,
          weekCards.filter((card) => card.dayDefinitionId === day.id)
        );
        for (const run of runsOf(periods)) {
          if (run.length > max) {
            out.push(
              draft(
                row.kind,
                {
                  teacherName: teacherName(teacher),
                  day: day.name,
                  length: run.length,
                  max,
                  firstPeriod: run[0] ?? 0,
                },
                []
              )
            );
          }
        }
      }
    }
  }
  return out;
};
