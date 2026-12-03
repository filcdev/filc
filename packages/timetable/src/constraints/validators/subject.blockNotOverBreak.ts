import {
  cardsInCohort,
  cardsInWeek,
  draft,
  periodNumbersOf,
  runsOf,
  subjectNameOf,
  WEEK_TOKENS,
} from '../helpers';
import type { Validator, ViolationDraft } from '../types';

// shortcut: the setting lives outside the pure model, so the schema default is used; read settings.longBreakMinutes when evaluate gains settings.
const LONG_BREAK_MINUTES = 15;

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export const validate: Validator = (ctx, row) => {
  const out: ViolationDraft[] = [];
  const periodsByNumber = new Map(
    ctx.model.periods.map((period) => [period.period, period])
  );
  for (const subjectId of row.scopeIds) {
    const name = subjectNameOf(ctx, subjectId);
    const cards = ctx.cardsBySubject.get(subjectId) ?? [];
    for (const cohortId of ctx.model.cohorts.keys()) {
      const cohortCards = cardsInCohort(ctx, cards, cohortId);
      for (const week of WEEK_TOKENS) {
        const weekCards = cardsInWeek(ctx, cohortCards, week);
        for (const day of ctx.model.days) {
          const periods = periodNumbersOf(
            ctx,
            weekCards.filter((card) => card.dayDefinitionId === day.id)
          );
          for (const run of runsOf(periods)) {
            for (let i = 1; i < run.length; i += 1) {
              const previousNumber = run[i - 1];
              const currentNumber = run[i];
              if (previousNumber === undefined || currentNumber === undefined) {
                continue;
              }
              const current = periodsByNumber.get(previousNumber);
              const next = periodsByNumber.get(currentNumber);
              if (!current || !next) {
                continue;
              }
              const breakMinutes =
                minutesOf(next.startTime) - minutesOf(current.endTime);
              if (breakMinutes >= LONG_BREAK_MINUTES) {
                out.push(
                  draft(
                    row.kind,
                    {
                      subjectName: name,
                      day: day.name,
                      firstPeriod: run[0] ?? 0,
                      breakAfterPeriod: current.period,
                      breakMinutes,
                    },
                    []
                  )
                );
                break;
              }
            }
          }
        }
      }
    }
  }
  return out;
};
