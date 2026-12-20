import type { ChronosContext } from '@filcdev/kernel/context';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { role } from '@filcdev/kernel/database/schema/authorization';
import { db } from '@filcdev/kernel/db';
import { env } from '@filcdev/kernel/env';
import { formatDateInTimeZone } from '@filcdev/kernel/time-zone';
import { cohort } from '@filcdev/module-school/public';
import {
  getActiveTimetableId,
  movedLesson,
  substitution,
} from '@filcdev/module-timetable/public';
import { implement } from '@orpc/server';
import { and, count, desc, gte, isNotNull, lte } from 'drizzle-orm';

import { dashboardContract } from './contract';

const base = implement(dashboardContract).$context<ChronosContext>();

export const getDashboardStats = base.stats.handler(async ({ input }) => {
  const { days } = input;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const fromDate = new Date(today);
  fromDate.setDate(fromDate.getDate() - days + 1);

  const [[usersRow], [cohortsRow], [rolesRow], relevantSubs, timetableId] =
    await Promise.all([
      db.select({ count: count() }).from(user),
      db.select({ count: count() }).from(cohort),
      db.select({ count: count() }).from(role),
      db
        .select({ date: substitution.date })
        .from(substitution)
        .where(
          and(
            gte(substitution.date, fromDate),
            lte(substitution.date, today),
            isNotNull(substitution.substituter)
          )
        )
        .orderBy(desc(substitution.date)),
      getActiveTimetableId(),
    ]);

  // Live counts: today + upcoming only, not affected by the days filter
  const [[liveSubsRow], [liveMovedRow]] = await Promise.all([
    db
      .select({ count: count() })
      .from(substitution)
      .where(
        and(gte(substitution.date, today), isNotNull(substitution.substituter))
      ),
    timetableId
      ? db
          .select({ count: count() })
          .from(movedLesson)
          .where(gte(movedLesson.date, today))
      : Promise.resolve([{ count: 0 }]),
  ]);

  let movedLessonDates: { date: Date }[] = [];
  if (timetableId) {
    movedLessonDates = await db
      .select({ date: movedLesson.date })
      .from(movedLesson)
      .where(
        and(gte(movedLesson.date, fromDate), lte(movedLesson.date, today))
      );
  }

  const dateMap = new Map<
    string,
    { movedLessons: number; substitutions: number }
  >();

  for (const sub of relevantSubs) {
    const d = formatDateInTimeZone(sub.date, env.timeZone);
    const entry = dateMap.get(d) ?? { movedLessons: 0, substitutions: 0 };
    entry.substitutions += 1;
    dateMap.set(d, entry);
  }

  for (const m of movedLessonDates) {
    const d = formatDateInTimeZone(m.date, env.timeZone);
    const entry = dateMap.get(d) ?? { movedLessons: 0, substitutions: 0 };
    entry.movedLessons += 1;
    dateMap.set(d, entry);
  }

  const chartData = [...dateMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, counts]) => ({ date, ...counts }));

  return {
    stats: {
      chartData,
      chartTotalMovedLessons: movedLessonDates.length,
      chartTotalSubstitutions: relevantSubs.length,
      totalCohorts: cohortsRow?.count ?? 0,
      totalMovedLessons: liveMovedRow?.count ?? 0,
      totalRoles: rolesRow?.count ?? 0,
      totalSubstitutions: liveSubsRow?.count ?? 0,
      totalUsers: usersRow?.count ?? 0,
    },
  };
});

export const dashboardRouter = { stats: getDashboardStats };
