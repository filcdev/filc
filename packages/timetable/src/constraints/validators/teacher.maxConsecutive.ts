import {
  cardsInWeek,
  draft,
  periodNumbersOf,
  runsOf,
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
        const periods = periodNumbersOf(ctx, dayCards);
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
                dayCards
                  .filter((card) =>
                    run.includes(ctx.periodNumberOf(card.periodId))
                  )
                  .map((card) => card.id)
              )
            );
          }
        }
      }
    }
  }
  return out;
};
